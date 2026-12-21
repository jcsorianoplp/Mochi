package app.mochi.fortwo;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MochiWidgetBridgePlugin.class);
        registerPlugin(MochiUpdaterPlugin.class);
        registerPlugin(MochiNotificationsPlugin.class);
        super.onCreate(savedInstanceState);
        handleMochiActionIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleMochiActionIntent(intent);
    }

    private void handleMochiActionIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getStringExtra("mochi_action");
        if (action == null || action.trim().isEmpty()) return;

        SharedPreferences prefs = getSharedPreferences(
            MochiWidgetBridgePlugin.PREFS_NAME,
            Context.MODE_PRIVATE
        );
        String baseUrl = prefs.getString(
            MochiWidgetBridgePlugin.KEY_SERVER_URL,
            MochiWidgetBridgePlugin.DEFAULT_SERVER_URL
        );

        final String targetUrl =
            baseUrl.replaceAll("/+$", "") + "/?action=" + Uri.encode(action.trim());

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().post(() -> getBridge().getWebView().loadUrl(targetUrl));
        }
    }
}