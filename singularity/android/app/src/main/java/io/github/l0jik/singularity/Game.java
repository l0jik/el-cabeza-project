package io.github.l0jik.singularity;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * The game's own page, full screen, with every file served from inside the app. The page finds window.CabezaApp
 * (src/app/shell.ts) for the two things a page cannot do here by itself: keep the screen on and save a file.
 */
public class Game extends Activity {
    private static final String TAG = "Cabeza", HOST = "game.invalid", HOME = "https://" + HOST + "/index.html";
    private static final int SAVE = 1, OPEN = 2;
    private WebView web;
    private String saving;
    private ValueCallback<Uri[]> choosing;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams at = getWindow().getAttributes();
            at.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(at);
        }
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.ground));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true); // a saved game somebody picked arrives as content://
        s.setTextZoom(100);
        web.addJavascriptInterface(new Shell(), "CabezaApp");
        web.setWebViewClient(new Files());
        web.setWebChromeClient(new Chrome());
        setContentView(web);
        hideBars();
        web.loadUrl(HOME);
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) hideBars(); }

    @SuppressWarnings("deprecation") // the one way that works alike from Android 7 to today
    private void hideBars() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    /** Back closes what is open, as Escape does; with nothing open the app steps aside, the game kept as it stands. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("!(document.activeElement||document.body).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}))",
            used -> { if (!"true".equals(used)) moveTaskToBack(true); });
    }

    @Override
    protected void onActivityResult(int what, int result, Intent data) {
        super.onActivityResult(what, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (what == OPEN && choosing != null) {
            choosing.onReceiveValue(uri == null ? null : new Uri[] { uri });
            choosing = null;
        }
        if (what == SAVE) {
            if (uri != null && saving != null) try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                out.write(saving.getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) { Log.w(TAG, "not saved", e); }
            saving = null;
        }
    }

    /** What the page may ask of the app. Only the game's own files are ever loaded, so only they can. */
    private class Shell {
        @JavascriptInterface
        public void keepScreenOn(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void save(String name, String text) {
            runOnUiThread(() -> {
                saving = text;
                ask(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name), SAVE);
            });
        }
    }

    @SuppressWarnings("deprecation")
    private boolean ask(Intent i, int what) {
        try { startActivityForResult(i, what); return true; } catch (Exception e) { Log.w(TAG, "nothing to do it with", e); return false; }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> to, FileChooserParams p) {
            if (choosing != null) choosing.onReceiveValue(null);
            choosing = to;
            // Many file managers do not know .json, and would show the saves greyed out.
            if (!ask(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN)) { choosing = null; return false; }
            return true;
        }

        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) Log.e(TAG, m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
            return true;
        }
    }

    /** Answers every request from the app's assets, parts of a recording included, and nothing from anywhere else. */
    private class Files extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
            Uri u = q.getUrl();
            if ("data".equals(u.getScheme()) || "blob".equals(u.getScheme())) return null;
            String path = u.getPath(), range = null;
            if (!HOST.equals(u.getHost()) || path == null) return reply(404, "text/plain", new byte[0], null);
            for (Map.Entry<String, String> h : q.getRequestHeaders().entrySet()) if ("range".equalsIgnoreCase(h.getKey())) range = h.getValue();
            try (InputStream in = getAssets().open("game" + ("/".equals(path) ? "/index.html" : path))) {
                ByteArrayOutputStream all = new ByteArrayOutputStream(Math.max(1024, in.available()));
                byte[] some = new byte[65536];
                for (int n; (n = in.read(some)) > 0;) all.write(some, 0, n);
                return reply(200, kind(path), all.toByteArray(), range);
            } catch (IOException e) {
                Log.w(TAG, "no such file: " + path);
                return reply(404, "text/plain", new byte[0], null);
            }
        }

        private WebResourceResponse reply(int code, String kind, byte[] all, String range) {
            Map<String, String> head = new HashMap<>();
            head.put("Accept-Ranges", "bytes");
            head.put("Cache-Control", "no-cache");
            int from = 0, to = all.length - 1;
            if (range != null && range.matches("bytes=\\d+-\\d*")) {
                String[] ends = range.substring(6).split("-");
                try {
                    from = Integer.parseInt(ends[0]);
                    if (ends.length > 1) to = Math.min(to, Integer.parseInt(ends[1]));
                } catch (NumberFormatException e) { from = all.length; }
                if (from > to) {
                    head.put("Content-Range", "bytes */" + all.length);
                    return new WebResourceResponse(kind, null, 416, "Range Not Satisfiable", head, new ByteArrayInputStream(new byte[0]));
                }
                head.put("Content-Range", "bytes " + from + "-" + to + "/" + all.length);
                code = 206;
            }
            head.put("Content-Length", String.valueOf(to - from + 1));
            return new WebResourceResponse(kind, kind.startsWith("text/") ? "utf-8" : null, code, code == 200 ? "OK" : code == 206 ? "Partial Content" : "Not Found", head, new ByteArrayInputStream(all, from, to - from + 1));
        }

        private String kind(String path) {
            switch (path.substring(path.lastIndexOf('.') + 1)) {
                case "html": case "": return "text/html";
                case "js": return "text/javascript";
                case "css": return "text/css";
                case "mp3": return "audio/mpeg";
                case "webp": return "image/webp";
                case "jpg": return "image/jpeg";
                case "png": return "image/png";
                case "svg": return "image/svg+xml";
                default: return "application/octet-stream";
            }
        }

        /** A credit's link goes to the browser; the app shows the game only. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
            if (HOST.equals(q.getUrl().getHost())) return false;
            if ("https".equals(q.getUrl().getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, q.getUrl())); } catch (Exception e) { Log.w(TAG, "no browser", e); }
            return true;
        }

        /** The system may stop the page to save memory: start it again, where the game was kept. */
        @Override
        public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { recreate(); return true; }
    }
}
