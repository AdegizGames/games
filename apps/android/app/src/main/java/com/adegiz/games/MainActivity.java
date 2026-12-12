package com.adegiz.games;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;

public class MainActivity extends Activity {

    private static final String HOTE = "games.adegiz.com";
    private static final String ORIGINE = "https://" + HOTE;
    private static final long DELAI_RETOUR_MS = 5000;

    private final Handler minuterie = new Handler(Looper.getMainLooper());
    private FrameLayout cadre;
    private WebView vue;
    private TextView horsLigne;
    private String derniereAdresse = ORIGINE + BuildConfig.CHEMIN_DEPART;

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);

        vue = new WebView(this);
        vue.setBackgroundColor(getColor(R.color.fond));
        WebSettings reglages = vue.getSettings();
        reglages.setJavaScriptEnabled(true);
        reglages.setDomStorageEnabled(true);
        reglages.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptCookie(true);
        vue.setWebViewClient(new Client());

        horsLigne = new TextView(this);
        horsLigne.setText(R.string.hors_ligne);
        horsLigne.setTextColor(getColor(R.color.encre));
        horsLigne.setTextSize(BuildConfig.TELE ? 28 : 18);
        horsLigne.setGravity(Gravity.CENTER);
        horsLigne.setPadding(48, 48, 48, 48);
        horsLigne.setBackgroundColor(getColor(R.color.fond));
        horsLigne.setVisibility(View.GONE);

        cadre = new FrameLayout(this);
        cadre.setFitsSystemWindows(true);
        cadre.setBackgroundColor(getColor(R.color.fond));
        cadre.addView(vue);
        cadre.addView(horsLigne);
        setContentView(cadre);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher()
                    .registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::reculer);
        }

        if (BuildConfig.TELE) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }

        if (etat != null && vue.restoreState(etat) != null) {
            return;
        }
        String demandee = adresseDe(getIntent());
        vue.loadUrl(demandee != null ? demandee : derniereAdresse);
    }

    @Override
    public void onWindowFocusChanged(boolean aLeFocus) {
        super.onWindowFocusChanged(aLeFocus);
        if (aLeFocus && !BuildConfig.TELE) {
            masquerLesBarres();
        }
    }

    @SuppressWarnings("deprecation")
    private void masquerLesBarres() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController barres = getWindow().getInsetsController();
            if (barres != null) {
                barres.hide(WindowInsets.Type.systemBars());
                barres.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
            return;
        }
        getWindow()
                .getDecorView()
                .setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override
    protected void onNewIntent(Intent intention) {
        super.onNewIntent(intention);
        String demandee = adresseDe(intention);
        if (demandee != null) {
            minuterie.removeCallbacksAndMessages(null);
            horsLigne.setVisibility(View.GONE);
            vue.loadUrl(demandee);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle etat) {
        super.onSaveInstanceState(etat);
        vue.saveState(etat);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onStop() {
        super.onStop();
        vue.onPause();
    }

    @Override
    protected void onStart() {
        super.onStart();
        vue.onResume();
    }

    @Override
    protected void onDestroy() {
        minuterie.removeCallbacksAndMessages(null);
        cadre.removeAllViews();
        vue.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        reculer();
    }

    private void reculer() {
        if (vue.canGoBack()) {
            vue.goBack();
        } else {
            finish();
        }
    }

    private static String adresseDe(Intent intention) {
        Uri adresse = intention == null ? null : intention.getData();
        if (adresse == null || !"https".equals(adresse.getScheme()) || !HOTE.equals(adresse.getHost())) {
            return null;
        }
        return adresse.toString();
    }

    private final class Client extends WebViewClient {

        @Override
        public boolean shouldOverrideUrlLoading(WebView cible, WebResourceRequest requete) {
            Uri adresse = requete.getUrl();
            return !"https".equals(adresse.getScheme()) || !HOTE.equals(adresse.getHost());
        }

        @Override
        public void onPageFinished(WebView cible, String adresse) {
            if (adresse != null && adresse.startsWith(ORIGINE)) {
                derniereAdresse = adresse;
            }
        }

        @Override
        public void onReceivedError(WebView cible, WebResourceRequest requete, WebResourceError erreur) {
            if (!requete.isForMainFrame()) {
                return;
            }
            horsLigne.setVisibility(View.VISIBLE);
            minuterie.removeCallbacksAndMessages(null);
            minuterie.postDelayed(() -> {
                horsLigne.setVisibility(View.GONE);
                vue.loadUrl(derniereAdresse);
            }, DELAI_RETOUR_MS);
        }
    }
}
