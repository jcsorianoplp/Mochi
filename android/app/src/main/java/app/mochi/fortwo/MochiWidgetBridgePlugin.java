package app.mochi.fortwo;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MochiWidgetBridge")
public class MochiWidgetBridgePlugin extends Plugin {
    public static final String PREFS_NAME = "mochi_widget_prefs";
    public static final String KEY_SERVER_URL = "server_url";
    public static final String KEY_TOKEN = "widget_token";
    public static final String KEY_SIZE = "widget_size";
    public static final String KEY_THEME = "widget_theme";
    public static final String KEY_SHOW = "widget_show";
    public static final String DEFAULT_SERVER_URL = "https://mochi-six-kohl.vercel.app";

    @PluginMethod
    public void saveWidgetConfig(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit();

        String serverUrl = call.getString("serverUrl");
        if (serverUrl != null && !serverUrl.trim().isEmpty()) {
            editor.putString(KEY_SERVER_URL, serverUrl.trim().replaceAll("/+$", ""));
        }

        String token = call.getString("token");
        if (token != null && !token.trim().isEmpty()) {
            editor.putString(KEY_TOKEN, token.trim());
        }

        String size = call.getString("size");
        if (size != null && !size.trim().isEmpty()) {
            editor.putString(KEY_SIZE, size.trim());
        }

        String theme = call.getString("theme");
        if (theme != null && !theme.trim().isEmpty()) {
            editor.putString(KEY_THEME, theme.trim());
        }

        String show = call.getString("show");
        if (show != null && !show.trim().isEmpty()) {
            editor.putString(KEY_SHOW, show.trim());
        }

        editor.apply();
        MochiWidgetProvider.requestUpdateAll(context);

        JSObject ret = new JSObject();
        ret.put("saved", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getWidgetConfig(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String token = prefs.getString(KEY_TOKEN, "");

        JSObject ret = new JSObject();
        ret.put("hasToken", token != null && !token.isEmpty());
        ret.put("serverUrl", prefs.getString(KEY_SERVER_URL, DEFAULT_SERVER_URL));
        ret.put("size", prefs.getString(KEY_SIZE, "medium"));
        ret.put("theme", prefs.getString(KEY_THEME, "classic"));
        ret.put("show", prefs.getString(KEY_SHOW, "combo"));
        call.resolve(ret);
    }

    @PluginMethod
    public void clearWidgetConfig(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove(KEY_TOKEN).apply();

        MochiWidgetProvider.requestUpdateAll(context);

        JSObject ret = new JSObject();
        ret.put("cleared", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void refreshWidgets(PluginCall call) {
        MochiWidgetProvider.requestUpdateAll(getContext());

        JSObject ret = new JSObject();
        ret.put("refreshed", true);
        call.resolve(ret);
    }
}