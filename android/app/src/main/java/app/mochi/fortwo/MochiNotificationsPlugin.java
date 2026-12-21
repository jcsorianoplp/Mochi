package app.mochi.fortwo;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "MochiNotifications",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class MochiNotificationsPlugin extends Plugin {
    public static final String CHANNEL_ID = "mochi_alerts";
    private static final String CHANNEL_NAME = "Mochi Pings & Alerts";
    private static final long[] MOCHI_VIBRATION_PATTERN = new long[]{0, 80, 50, 80, 50, 180};

    @Override
    public void load() {
        ensureNotificationChannel(getContext());
    }

    private void ensureNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        NotificationChannel existing = manager.getNotificationChannel(CHANNEL_ID);
        if (existing != null) return;

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            CHANNEL_NAME,
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Thinking-of-you pings, Shared Notes, task reminders, and anniversary letters.");
        channel.enableVibration(true);
        channel.setVibrationPattern(MOCHI_VIBRATION_PATTERN);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    private boolean isPermissionGranted(Context context) {
        boolean osEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled();
        if (!osEnabled) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    private JSObject buildStatusObject(Context context) {
        JSObject ret = new JSObject();
        ret.put("granted", isPermissionGranted(context));
        ret.put("notificationsEnabled", NotificationManagerCompat.from(context).areNotificationsEnabled());
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        return ret;
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        call.resolve(buildStatusObject(getContext()));
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        Context context = getContext();
        ensureNotificationChannel(context);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (isPermissionGranted(context)) {
                call.resolve(buildStatusObject(context));
                return;
            }
            if (getPermissionState("notifications") != PermissionState.GRANTED) {
                requestPermissionForAlias("notifications", call, "notificationsPermsCallback");
                return;
            }
        }

        call.resolve(buildStatusObject(context));
    }

    @PermissionCallback
    private void notificationsPermsCallback(PluginCall call) {
        call.resolve(buildStatusObject(getContext()));
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Context context = getContext();
        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
        } else {
            intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            intent.setData(Uri.parse("package:" + context.getPackageName()));
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);

        JSObject ret = new JSObject();
        ret.put("opened", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void showNotification(PluginCall call) {
        Context context = getContext();
        ensureNotificationChannel(context);

        if (!isPermissionGranted(context)) {
            JSObject res = new JSObject();
            res.put("shown", false);
            res.put("reason", "Notification permission is not granted.");
            call.resolve(res);
            return;
        }

        String title = call.getString("title", "Mochi");
        String body = call.getString("body", "You have a new update on Mochi 🍡");
        String action = call.getString("action", "");
        String tag = call.getString("tag", "mochi-ping");

        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (action != null && !action.trim().isEmpty()) {
            intent.putExtra("mochi_action", action.trim());
        }

        int notificationId = (tag != null && !tag.isEmpty())
            ? Math.abs(tag.hashCode())
            : (int) (System.currentTimeMillis() & 0x7fffffff);

        PendingIntent pendingIntent = PendingIntent.getActivity(
            context,
            notificationId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(Notification.DEFAULT_SOUND | Notification.DEFAULT_LIGHTS)
            .setVibrate(MOCHI_VIBRATION_PATTERN)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent);

        try {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build());
            JSObject res = new JSObject();
            res.put("shown", true);
            call.resolve(res);
        } catch (SecurityException e) {
            JSObject res = new JSObject();
            res.put("shown", false);
            res.put("reason", "Notification permission denied: " + e.getMessage());
            call.resolve(res);
        }
    }

    @PluginMethod
    public void openInExternalBrowser(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.trim().isEmpty()) {
            JSObject err = new JSObject();
            err.put("opened", false);
            call.resolve(err);
            return;
        }

        Context context = getContext();
        Uri uri = Uri.parse(url.trim());
        try {
            Intent chromeIntent = new Intent(Intent.ACTION_VIEW, uri);
            chromeIntent.setPackage("com.android.chrome");
            chromeIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(chromeIntent);
        } catch (Exception ignored) {
            Intent fallbackIntent = new Intent(Intent.ACTION_VIEW, uri);
            fallbackIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(fallbackIntent);
        }

        JSObject ret = new JSObject();
        ret.put("opened", true);
        call.resolve(ret);
    }
}
