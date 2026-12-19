package app.mochi.fortwo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MochiWidgetProvider extends AppWidgetProvider {
    public static final String ACTION_REFRESH = "app.mochi.fortwo.ACTION_REFRESH_WIDGET";
    private static final ExecutorService EXECUTOR = Executors.newFixedThreadPool(2);

    public static void requestUpdateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName provider = new ComponentName(context, MochiWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(provider);
        if (ids == null || ids.length == 0) {
            return;
        }
        Intent intent = new Intent(context, MochiWidgetProvider.class);
        intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
        context.sendBroadcast(intent);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_REFRESH.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            ComponentName provider = new ComponentName(context, MochiWidgetProvider.class);
            int[] ids = manager.getAppWidgetIds(provider);
            if (ids != null && ids.length > 0) {
                onUpdate(context, manager, ids);
            }
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        final PendingResult pendingResult = goAsync();
        final Context appContext = context.getApplicationContext();

        EXECUTOR.execute(() -> {
            try {
                for (int appWidgetId : appWidgetIds) {
                    updateSingleWidget(appContext, appWidgetManager, appWidgetId);
                }
            } finally {
                pendingResult.finish();
            }
        });
    }

    @Override
    public void onAppWidgetOptionsChanged(
        Context context,
        AppWidgetManager appWidgetManager,
        int appWidgetId,
        Bundle newOptions
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        final PendingResult pendingResult = goAsync();
        final Context appContext = context.getApplicationContext();

        EXECUTOR.execute(() -> {
            try {
                updateSingleWidget(appContext, appWidgetManager, appWidgetId);
            } finally {
                pendingResult.finish();
            }
        });
    }

    private void updateSingleWidget(
        Context context,
        AppWidgetManager manager,
        int appWidgetId
    ) {
        SharedPreferences prefs = context.getSharedPreferences(
            MochiWidgetBridgePlugin.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        String serverUrl = prefs.getString(
            MochiWidgetBridgePlugin.KEY_SERVER_URL,
            MochiWidgetBridgePlugin.DEFAULT_SERVER_URL
        );
        String token = prefs.getString(MochiWidgetBridgePlugin.KEY_TOKEN, "");
        String savedSize = prefs.getString(MochiWidgetBridgePlugin.KEY_SIZE, "medium");
        String theme = prefs.getString(MochiWidgetBridgePlugin.KEY_THEME, "classic");
        String show = prefs.getString(MochiWidgetBridgePlugin.KEY_SHOW, "combo");

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_mochi);

        // Wire refresh corner button
        Intent refreshIntent = new Intent(context, MochiWidgetProvider.class);
        refreshIntent.setAction(ACTION_REFRESH);
        PendingIntent refreshPending = PendingIntent.getBroadcast(
            context,
            appWidgetId + 10000,
            refreshIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_refresh_btn, refreshPending);

        if (token == null || token.trim().isEmpty()) {
            Intent openIntent = new Intent(context, MainActivity.class);
            openIntent.putExtra("mochi_action", "widgets");
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent openPending = PendingIntent.getActivity(
                context,
                appWidgetId,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            views.setOnClickPendingIntent(R.id.widget_root, openPending);
            views.setViewVisibility(R.id.widget_card_image, View.GONE);
            views.setViewVisibility(R.id.widget_placeholder, View.VISIBLE);
            views.setTextViewText(R.id.widget_status_text, "Tap to link your live Mochi widget");
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        // Adapt card size automatically from launcher bounds
        String effectiveSize = savedSize;
        Bundle options = manager.getAppWidgetOptions(appWidgetId);
        if (options != null) {
            int minWidthDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
            if (minWidthDp > 0) {
                effectiveSize = minWidthDp < 210 ? "small" : "medium";
            }
        }

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
            context,
            appWidgetId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, openPending);

        Bitmap bitmap = fetchCardBitmap(serverUrl, token, effectiveSize, theme, show);
        if (bitmap != null) {
            views.setImageViewBitmap(R.id.widget_card_image, bitmap);
            views.setViewVisibility(R.id.widget_card_image, View.VISIBLE);
            views.setViewVisibility(R.id.widget_placeholder, View.GONE);
        } else {
            views.setViewVisibility(R.id.widget_card_image, View.GONE);
            views.setViewVisibility(R.id.widget_placeholder, View.VISIBLE);
            views.setTextViewText(
                R.id.widget_status_text,
                "Could not refresh right now. Tap to open Mochi."
            );
        }

        manager.updateAppWidget(appWidgetId, views);
    }

    private Bitmap fetchCardBitmap(
        String serverUrl,
        String token,
        String size,
        String theme,
        String show
    ) {
        HttpURLConnection conn = null;
        try {
            String base = serverUrl.replaceAll("/+$", "");
            String queryUrl = base
                + "/api/widget/card?token=" + URLEncoder.encode(token, "UTF-8")
                + "&size=" + URLEncoder.encode(size, "UTF-8")
                + "&theme=" + URLEncoder.encode(theme, "UTF-8")
                + "&show=" + URLEncoder.encode(show, "UTF-8")
                + "&_t=" + System.currentTimeMillis();

            URL url = new URL(queryUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            conn.setRequestMethod("GET");
            conn.setUseCaches(false);
            conn.setRequestProperty("Cache-Control", "no-cache");
            conn.setRequestProperty("Pragma", "no-cache");

            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) {
                return null;
            }

            try (InputStream stream = conn.getInputStream()) {
                BitmapFactory.Options opts = new BitmapFactory.Options();
                // RGB_565 halves Binder transaction size so RemoteViews never overflows 1MB limit
                opts.inPreferredConfig = Bitmap.Config.RGB_565;
                Bitmap decoded = BitmapFactory.decodeStream(stream, null, opts);
                if (decoded == null) return null;

                int maxDim = 640;
                int w = decoded.getWidth();
                int h = decoded.getHeight();
                if (w > maxDim || h > maxDim) {
                    float scale = Math.min((float) maxDim / w, (float) maxDim / h);
                    int targetW = Math.max(1, Math.round(w * scale));
                    int targetH = Math.max(1, Math.round(h * scale));
                    Bitmap scaled = Bitmap.createScaledBitmap(decoded, targetW, targetH, true);
                    decoded.recycle();
                    return scaled;
                }
                return decoded;
            }
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }
}