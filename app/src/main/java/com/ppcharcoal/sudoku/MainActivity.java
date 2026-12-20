package com.ppcharcoal.sudoku;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;

/** Hosts the game, which lives in assets/, and gives it storage, haptics and the photo picker. */
public class MainActivity extends Activity {
    private static final int PICK_PHOTO = 1;
    private static final int LIGHT = 0xFFF3F3F3, DARK = 0xFF121212;

    private WebView web;
    private ValueCallback<Uri[]> photoCallback;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(LIGHT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setTextZoom(100);               // the board is sized to the screen, so text must match it
        s.setSupportZoom(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);   // volume keys change the game, not the ringer
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (photoCallback != null) photoCallback.onReceiveValue(null);
                photoCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("image/*");
                try {
                    startActivityForResult(i, PICK_PHOTO);
                } catch (ActivityNotFoundException e) {
                    photoCallback = null;
                    return false;
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != PICK_PHOTO || photoCallback == null) return;
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        photoCallback.onReceiveValue(uri == null ? null : new Uri[] { uri });
        photoCallback = null;
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.onBack ? onBack() : false", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onPause() {
        web.evaluateJavascript("window.onSleep && onSleep()", null);
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.evaluateJavascript("window.onWake && onWake()", null);
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        web.evaluateJavascript("window.onWake && onWake()", null);
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    /** Called from app.js. These methods run on a background thread. */
    private class Bridge {
        private final SharedPreferences prefs = getSharedPreferences("sudoku", Context.MODE_PRIVATE);

        @JavascriptInterface
        public String load(String key) {
            return prefs.getString(key, null);
        }

        @JavascriptInterface
        public void save(String key, String value) {
            prefs.edit().putString(key, value).commit();   // on disk before the app can be closed
        }

        @JavascriptInterface
        public boolean systemDark() {
            return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                    == Configuration.UI_MODE_NIGHT_YES;
        }

        @JavascriptInterface
        public void haptic(final String kind) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    int c = "tick".equals(kind) ? HapticFeedbackConstants.CLOCK_TICK
                            : "wrong".equals(kind) || "win".equals(kind) ? HapticFeedbackConstants.LONG_PRESS
                            : HapticFeedbackConstants.VIRTUAL_KEY;
                    web.performHapticFeedback(c);
                }
            });
        }

        @JavascriptInterface
        public void bars(final boolean dark) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    int color = dark ? DARK : LIGHT;
                    Window w = getWindow();
                    web.setBackgroundColor(color);
                    w.setStatusBarColor(color);
                    int flags = dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (Build.VERSION.SDK_INT >= 26) {
                        w.setNavigationBarColor(color);
                        if (!dark) flags |= 0x10;          // SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                    }
                    w.getDecorView().setSystemUiVisibility(flags);
                }
            });
        }
    }
}
