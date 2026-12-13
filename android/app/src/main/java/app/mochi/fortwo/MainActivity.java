package app.mochi.fortwo;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MochiWidgetBridgePlugin.class);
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

        final String targetUrl =
            MochiWidgetBridgePlugin.DEFAULT_SERVER_URL + "/?action=" + Uri.encode(action.trim());

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().post(() -> getBridge().getWebView().loadUrl(targetUrl));
        }
    }
}