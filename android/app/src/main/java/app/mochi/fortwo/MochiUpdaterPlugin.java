package app.mochi.fortwo;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import java.security.MessageDigest;

import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "MochiUpdater")
public class MochiUpdaterPlugin extends Plugin {
    private static final ExecutorService DOWNLOAD_EXECUTOR = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            Context context = getContext();
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            long versionCode = PackageInfoCompat.getLongVersionCode(info);
            String versionName = info.versionName != null ? info.versionName : "1.0.0";
            boolean canInstall = Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || context.getPackageManager().canRequestPackageInstalls();

            JSObject ret = new JSObject();
            ret.put("versionCode", versionCode);
            ret.put("versionName", versionName);
            ret.put("canInstallPackages", canInstall);
            ret.put("signingCertSha256", readSigningCertSha256(context));
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not read app version: " + e.getMessage());
        }
    }

    private String readSigningCertSha256(Context context) {
        try {
            PackageManager pm = context.getPackageManager();
            String pkg = context.getPackageName();
            Signature[] signatures;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                if (info.signingInfo == null) return "";
                signatures = info.signingInfo.hasMultipleSigners()
                    ? info.signingInfo.getApkContentsSigners()
                    : info.signingInfo.getSigningCertificateHistory();
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                signatures = info.signatures;
            }
            if (signatures == null || signatures.length == 0) return "";
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(signatures[0].toByteArray());
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception ignored) {
            return "";
        }
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + context.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            ret.put("opened", true);
        } else {
            ret.put("opened", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String downloadUrl = call.getString("downloadUrl");
        if (downloadUrl == null || downloadUrl.trim().isEmpty()) {
            JSObject err = new JSObject();
            err.put("status", "error");
            err.put("message", "Missing download URL.");
            call.resolve(err);
            return;
        }

        final Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !context.getPackageManager().canRequestPackageInstalls()) {
            Intent settingsIntent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + context.getPackageName())
            );
            settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(settingsIntent);

            JSObject res = new JSObject();
            res.put("status", "needs_permission");
            res.put("message", "Please allow Mochi to install updates, then retry.");
            call.resolve(res);
            return;
        }

        final String cleanUrl = downloadUrl.trim();
        DOWNLOAD_EXECUTOR.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String currentUrl = cleanUrl;
                for (int redirects = 0; redirects < 4; redirects++) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(true);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(60000);
                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                        String nextLocation = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (nextLocation == null || nextLocation.isEmpty()) {
                            throw new IllegalStateException("Redirect without location");
                        }
                        currentUrl = nextLocation;
                    } else {
                        break;
                    }
                }

                if (conn == null || conn.getResponseCode() != HttpURLConnection.HTTP_OK) {
                    int code = conn != null ? conn.getResponseCode() : 0;
                    JSObject err = new JSObject();
                    err.put("status", "error");
                    err.put("message", "Download failed (HTTP " + code + ").");
                    call.resolve(err);
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                File updatesDir = new File(context.getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IllegalStateException("Could not create updates cache folder");
                }
                File apkFile = new File(updatesDir, "Mochi-update.apk");
                if (apkFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }

                long downloadedBytes = 0;
                int lastReportedPercent = -1;
                long lastReportedBytes = 0;
                byte[] buffer = new byte[16384];

                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(apkFile)) {
                    int bytesRead;
                    while ((bytesRead = in.read(buffer)) != -1) {
                        out.write(buffer, 0, bytesRead);
                        downloadedBytes += bytesRead;

                        if (totalBytes > 0) {
                            int percent = (int) Math.min(100, (downloadedBytes * 100L) / totalBytes);
                            if (percent != lastReportedPercent && (percent % 2 == 0 || percent == 100)) {
                                lastReportedPercent = percent;
                                JSObject progress = new JSObject();
                                progress.put("percent", percent);
                                progress.put("downloadedBytes", downloadedBytes);
                                progress.put("totalBytes", totalBytes);
                                notifyListeners("updateDownloadProgress", progress);
                            }
                        } else if (downloadedBytes - lastReportedBytes >= 131072) {
                            lastReportedBytes = downloadedBytes;
                            JSObject progress = new JSObject();
                            progress.put("percent", -1);
                            progress.put("downloadedBytes", downloadedBytes);
                            progress.put("totalBytes", -1);
                            notifyListeners("updateDownloadProgress", progress);
                        }
                    }
                    out.flush();
                }

                if (apkFile.length() < 1024) {
                    throw new IllegalStateException("Downloaded APK file was unexpectedly small");
                }

                Uri apkUri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    apkFile
                );

                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(installIntent);

                JSObject ok = new JSObject();
                ok.put("status", "installer_opened");
                call.resolve(ok);
            } catch (Exception e) {
                JSObject err = new JSObject();
                err.put("status", "error");
                err.put("message", "Update download failed: " + e.getMessage());
                call.resolve(err);
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }
}