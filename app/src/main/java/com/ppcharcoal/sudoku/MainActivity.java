package com.ppcharcoal.sudoku;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.security.PublicKey;
import java.security.cert.CertificateFactory;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Hosts the game, which is a web page, and gives it storage, haptics, the photo picker and updates.
 * The page comes from assets/, or from a newer version that Updater downloaded and checked.
 */
public class MainActivity extends Activity {
    private static final int PICK_PHOTO = 1;
    /** What this app offers the page. Raise it when the page needs something new from here: such a version needs a new APK. */
    private static final int SHELL = 1;
    private static final String UPDATES = "https://raw.githubusercontent.com/ppcharcoal/sudoku/main/updates/";
    private static final String APK_PAGE = "https://github.com/ppcharcoal/sudoku";
    private static final int LIGHT = 0xFFF3F3F3, DARK = 0xFF121212;

    private WebView web;
    private ValueCallback<Uri[]> photoCallback;
    private SharedPreferences prefs;
    private Updater updater;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler handler = new Handler();
    private volatile boolean started;
    private int builtIn, running;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("sudoku", Context.MODE_PRIVATE);
        setUpUpdates();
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
        loadGame();
    }

    private File gameFile() {
        return new File(getFilesDir(), "game.html");
    }

    private void setUpUpdates() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), PackageManager.GET_SIGNATURES);
            builtIn = info.versionCode;
            PublicKey key = CertificateFactory.getInstance("X.509")
                    .generateCertificate(new ByteArrayInputStream(info.signatures[0].toByteArray())).getPublicKey();
            updater = new Updater(UPDATES, key, gameFile());
        } catch (Exception e) {
            updater = null;                 // the game still works, it just cannot update itself
        }
    }

    /** Opens the newest version on this phone. A downloaded one that fails to start is thrown away. */
    private void loadGame() {
        int code = prefs.getInt("game.code", 0);
        int tries = prefs.getInt("game.tries", 0);       // starts in a row that never got as far as a running page
        started = false;
        if (updater != null && code > builtIn && tries < 2) {
            try {
                String page = new String(Updater.read(gameFile()), "UTF-8");
                prefs.edit().putInt("game.tries", tries + 1).commit();
                running = code;
                web.loadDataWithBaseURL("file:///android_asset/index.html", page, "text/html", "UTF-8", null);
                handler.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        if (!started && running != builtIn) {
                            dropUpdate();
                            loadGame();
                        }
                    }
                }, 15000);
                return;
            } catch (IOException e) {
                // fall through to the version inside the app
            }
        }
        if (code != 0) dropUpdate();
        running = builtIn;
        web.loadUrl("file:///android_asset/index.html");
    }

    private void dropUpdate() {
        prefs.edit().remove("game.code").remove("game.tries").commit();
        gameFile().delete();
    }

    /** Calls window.onUpdate(step, text) in the page. */
    private void tell(final String step, final byte[] text) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                web.evaluateJavascript("window.onUpdate && onUpdate('" + step + "','" + Base64.encodeToString(text, Base64.NO_WRAP) + "')", null);
            }
        });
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
        handler.removeCallbacksAndMessages(null);
        worker.shutdown();
        web.destroy();
        super.onDestroy();
    }

    /** Called from app.js. These methods run on a background thread. */
    private class Bridge {
        @JavascriptInterface
        public String load(String key) {
            return prefs.getString(key, null);
        }

        @JavascriptInterface
        public void save(String key, String value) {
            prefs.edit().putString(key, value).commit();   // on disk before the app can be closed
        }

        /** The page is up and running, so this version is good. */
        @JavascriptInterface
        public void started() {
            started = true;
            prefs.edit().putInt("game.tries", 0).commit();
        }

        @JavascriptInterface
        public int shell() {
            return SHELL;
        }

        @JavascriptInterface
        public void checkUpdate(final String channel) {
            worker.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (updater == null) throw new IOException("off");
                        tell("found", updater.check(channel));
                    } catch (Exception e) {
                        tell("failed", String.valueOf(e.getMessage()).getBytes());
                    }
                }
            });
        }

        @JavascriptInterface
        public void installUpdate(final int code, final int shell, final String sha256, final String signature) {
            worker.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (updater == null || shell > SHELL || code <= running) throw new IOException("version");
                        updater.install(code, shell, sha256, Base64.decode(signature, Base64.DEFAULT));
                        prefs.edit().putInt("game.code", code).putInt("game.tries", 0).commit();
                        tell("ready", new byte[0]);
                    } catch (Exception e) {
                        tell("refused", String.valueOf(e.getMessage()).getBytes());
                    }
                }
            });
        }

        /** Starts the version that was just installed. */
        @JavascriptInterface
        public void restart() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    loadGame();
                }
            });
        }

        /** For the rare version that needs a new APK. */
        @JavascriptInterface
        public void openDownload() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(APK_PAGE)));
                    } catch (ActivityNotFoundException e) {
                        // no browser on this phone
                    }
                }
            });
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
