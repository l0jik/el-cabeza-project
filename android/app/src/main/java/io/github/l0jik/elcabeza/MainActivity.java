package io.github.l0jik.elcabeza;

import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.core.content.pm.PackageInfoCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsAnimationCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.List;

/* The game as an app on a phone (user: "create the app version to have on this phone."): the game's own pages,
   bundled (tools/app_www.mjs), in Capacitor's WebView.

   - Full screen from its first frame (user, of the splash: "Need the splash screen to automatically go full
     screen. That should be the first thing it does."): the status and navigation bars hidden, a swipe from an
     edge showing them a moment; drawn round a camera's notch too. Capacitor's own system bars keep them hidden
     (capacitor.config.json, SystemBars hidden).
   - The back gesture goes to the game, as a browser's Back does: the game keeps a step of its history while one's
     being played, so a Back asks before leaving it; with nothing left to go back to, the app goes to the
     background as any app does.
   - The screen kept on while the game asks it to (its Screen Wake Lock, which Android's WebView doesn't offer):
     window.ElCabezaApp.keepScreenOn(true / false), from chassis/in-app.js.
   - The on-screen keyboard over the page, not the page squeezed above it (the board made small again under a
     name being typed, a phone's layout turned to its side's), and the page told how much it covers
     ("el-cabeza:keyboard"): what's being typed in slides up clear of it (user: "the text box should slide up to
     where you can see what you're typing"; chassis/keyboard-room.js). Before Android 11, which doesn't say
     where its keyboard is unless the page makes room, the page is made shorter as before.
   - For the title screen's update note (user: "yes, add the update available note"; apps/title-screen.js):
     window.ElCabezaApp.versionCode(), this app's own version (CI's run number), to set beside the newest one on
     the site, and window.ElCabezaApp.openInBrowser(url), the newer APK's download in the phone's browser. */
public class MainActivity extends BridgeActivity {

    private static final String TAG = "ElCabeza";
    private int keyboardCovers = 0; // in the screen's pixels, as the page was last told

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // (In the log, for checking the app on an emulator: made afresh or again, and its configuration.)
        Log.i(TAG, "created " + (savedInstanceState == null ? "afresh" : "again, from saved state") + ": " + getResources().getConfiguration());
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        hideBars();
        WebView web = getBridge() != null ? getBridge().getWebView() : null;
        if (web != null) web.addJavascriptInterface(new AppScreen(), "ElCabezaApp");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) watchKeyboard();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView w = getBridge() != null ? getBridge().getWebView() : null;
                if (w != null && w.canGoBack()) {
                    w.goBack();
                    return;
                }
                // (Nothing left in the game to go back to: the usual Back, the app to the background.)
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        Log.i(TAG, "configuration changed: " + newConfig);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    private void watchKeyboard() {
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING);
        View decor = getWindow().getDecorView();
        // (Its start says where it will stand, so the two slide up together; its end, that it's there. And at any
        // layout, for a keyboard that comes or goes, or changes its height, with no animation.)
        ViewCompat.setWindowInsetsAnimationCallback(decor, new WindowInsetsAnimationCompat.Callback(WindowInsetsAnimationCompat.Callback.DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
            @NonNull
            @Override
            public WindowInsetsAnimationCompat.BoundsCompat onStart(@NonNull WindowInsetsAnimationCompat animation, @NonNull WindowInsetsAnimationCompat.BoundsCompat bounds) {
                tellKeyboard();
                return bounds;
            }

            @NonNull
            @Override
            public WindowInsetsCompat onProgress(@NonNull WindowInsetsCompat insets, @NonNull List<WindowInsetsAnimationCompat> running) {
                return insets;
            }

            @Override
            public void onEnd(@NonNull WindowInsetsAnimationCompat animation) {
                tellKeyboard();
            }
        });
        decor.getViewTreeObserver().addOnGlobalLayoutListener(this::tellKeyboard);
    }

    // The page told how much of it the keyboard covers, from the page's own foot up (which may stand a little above
    // the screen's, the navigation bar there with the keyboard), 0 when it's away; when that's changed.
    private void tellKeyboard() {
        View decor = getWindow().getDecorView();
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(decor);
        WebView web = getBridge() != null ? getBridge().getWebView() : null;
        if (insets == null || web == null) return;
        int covers = 0;
        if (insets.isVisible(WindowInsetsCompat.Type.ime())) {
            int[] at = new int[2];
            web.getLocationInWindow(at);
            covers = Math.max(0, at[1] + web.getHeight() - (decor.getHeight() - insets.getInsets(WindowInsetsCompat.Type.ime()).bottom));
        }
        if (covers == keyboardCovers) return;
        keyboardCovers = covers;
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('el-cabeza:keyboard', { detail: { height: " + covers + " / (window.devicePixelRatio || 1) } }))", null);
    }

    private void hideBars() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    /* What the game's pages can ask of the app (only the game's own pages are ever loaded in it). */
    private class AppScreen {
        @JavascriptInterface
        public void keepScreenOn(final boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        // This app's version code (the build's: CI's run number), 0 if it can't be read.
        @JavascriptInterface
        public long versionCode() {
            try {
                return PackageInfoCompat.getLongVersionCode(getPackageManager().getPackageInfo(getPackageName(), 0));
            } catch (Exception e) {
                return 0;
            }
        }

        // An address out of the app, opened in the phone's browser (https only).
        @JavascriptInterface
        public void openInBrowser(final String url) {
            if (url == null || !url.startsWith("https://")) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception e) {
                    Log.w(TAG, "nothing to open " + url + " with", e);
                }
            });
        }
    }
}
