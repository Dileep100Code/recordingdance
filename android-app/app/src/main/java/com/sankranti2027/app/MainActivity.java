package com.sankranti2027.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

public class MainActivity extends AppCompatActivity {
    private static final String APP_URL = BuildConfig.APP_BASE_URL + "/?app=android";
    private String allowedHost;

    private static final String PREFS_NAME = "sankranti_app_prefs";
    private static final String KEY_ASKED_NOTIF = "asked_notif_permission";

    private static final int REQ_NOTIFICATIONS = 1001;
    private static final int REQ_MEDIA = 1002;
    private static final int REQ_LOCATION = 1003;

    private WebView webView;
    private PermissionRequest pendingMediaRequest;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        allowedHost = Uri.parse(BuildConfig.APP_BASE_URL).getHost();

        NotificationHelper.ensureChannel(this);
        scheduleBackgroundAlertWorker();

        FrameLayout container = new FrameLayout(this);
        container.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        webView = new WebView(this);
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        container.addView(webView);
        setContentView(container);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new AndroidBridge(), "SankrantiAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String scheme = uri.getScheme();
                String host = uri.getHost();
                if (("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme))
                        && allowedHost != null
                        && (allowedHost.equalsIgnoreCase(host)
                            || ("www." + allowedHost).equalsIgnoreCase(host))) {
                    return false;
                }
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                    startActivity(intent);
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pushPermissionStateToWeb(computePermissionState());
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> handleMediaPermissionRequest(request));
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(
                    String origin,
                    GeolocationPermissions.Callback callback
            ) {
                runOnUiThread(() -> handleLocationPermissionRequest(origin, callback));
            }

            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams
            ) {
                // Strictly camera-only: never open Android gallery/file picker
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                return true;
            }
        });

        webView.loadUrl(APP_URL);

        // Immediately prompt native Android notification permission on first open!
        maybePromptNotificationPermissionOnFirstLaunch();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            pushPermissionStateToWeb(computePermissionState());
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private void scheduleBackgroundAlertWorker() {
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();

        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
                AlertPollWorker.class,
                15,
                TimeUnit.MINUTES
        ).setConstraints(constraints).build();

        WorkManager.getInstance(this).enqueueUniquePeriodicWork(
                "sankranti_2027_live_alerts_poll",
                ExistingPeriodicWorkPolicy.KEEP,
                request
        );
    }

    private void maybePromptNotificationPermissionOnFirstLaunch() {
        if (NotificationHelper.hasPermission(this)) {
            return;
        }
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        boolean alreadyAsked = prefs.getBoolean(KEY_ASKED_NOTIF, false);
        if (!alreadyAsked && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            prefs.edit().putBoolean(KEY_ASKED_NOTIF, true).apply();
            ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_NOTIFICATIONS
            );
        }
    }

    private String computePermissionState() {
        if (NotificationHelper.hasPermission(this)) {
            return "granted";
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            boolean asked = prefs.getBoolean(KEY_ASKED_NOTIF, false);
            if (!asked || ActivityCompat.shouldShowRequestPermissionRationale(
                    this, Manifest.permission.POST_NOTIFICATIONS)) {
                return "default";
            }
            return "denied";
        }
        return "denied";
    }

    private void triggerNativeNotificationRequest() {
        if (NotificationHelper.hasPermission(this)) {
            NotificationHelper.showNotification(
                    this,
                    "🔔 Sankranti 2027 Notifications Active!",
                    "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయిన వెంటనే మీ మొబైల్‌లో అలర్ట్ వస్తుంది!",
                    9001
            );
            scheduleBackgroundAlertWorker();
            pushPermissionStateToWeb("granted");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            boolean asked = prefs.getBoolean(KEY_ASKED_NOTIF, false);
            if (!asked || ActivityCompat.shouldShowRequestPermissionRationale(
                    this, Manifest.permission.POST_NOTIFICATIONS)) {
                prefs.edit().putBoolean(KEY_ASKED_NOTIF, true).apply();
                ActivityCompat.requestPermissions(
                        this,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        REQ_NOTIFICATIONS
                );
                return;
            }
        }

        // If user denied permanently in Android, open the app's direct Notification Settings screen
        openAppNotificationSettings();
    }

    private void openAppNotificationSettings() {
        try {
            Intent intent = new Intent();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
            } else {
                intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", getPackageName(), null));
            }
            startActivity(intent);
        } catch (Exception ignored) {
        }
    }

    private void handleMediaPermissionRequest(PermissionRequest request) {
        List<String> needed = new ArrayList<>();
        for (String res : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)
                    && ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.CAMERA);
            }
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)
                    && ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.RECORD_AUDIO);
            }
        }

        if (needed.isEmpty()) {
            request.grant(request.getResources());
        } else {
            pendingMediaRequest = request;
            ActivityCompat.requestPermissions(
                    this,
                    needed.toArray(new String[0]),
                    REQ_MEDIA
            );
        }
    }

    private void handleLocationPermissionRequest(
            String origin,
            GeolocationPermissions.Callback callback
    ) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED) {
            callback.invoke(origin, true, false);
        } else {
            pendingGeoOrigin = origin;
            pendingGeoCallback = callback;
            ActivityCompat.requestPermissions(
                    this,
                    new String[]{
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                    },
                    REQ_LOCATION
            );
        }
    }

    @Override
    public void onRequestPermissionsResult(
            int requestCode,
            @NonNull String[] permissions,
            @NonNull int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);

        if (requestCode == REQ_NOTIFICATIONS) {
            String state = computePermissionState();
            if ("granted".equals(state)) {
                NotificationHelper.showNotification(
                        this,
                        "🔔 Sankranti 2027 Notifications Active!",
                        "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయిన వెంటనే మీ మొబైల్‌లో అలర్ట్ వస్తుంది!",
                        9001
                );
                scheduleBackgroundAlertWorker();
            }
            pushPermissionStateToWeb(state);
            return;
        }

        if (requestCode == REQ_MEDIA && pendingMediaRequest != null) {
            PermissionRequest req = pendingMediaRequest;
            pendingMediaRequest = null;
            boolean cameraOk = ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED;
            if (cameraOk) {
                req.grant(req.getResources());
            } else {
                req.deny();
            }
            return;
        }

        if (requestCode == REQ_LOCATION && pendingGeoCallback != null) {
            GeolocationPermissions.Callback cb = pendingGeoCallback;
            String origin = pendingGeoOrigin;
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
            boolean locOk = ContextCompat.checkSelfPermission(
                    this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    || ContextCompat.checkSelfPermission(
                    this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            cb.invoke(origin, locOk, false);
        }
    }

    private void pushPermissionStateToWeb(String state) {
        if (webView == null) return;
        final String js = "if (window.__onSankrantiNativePermission) { window.__onSankrantiNativePermission('"
                + state + "'); }";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    private class AndroidBridge {
        @JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        @JavascriptInterface
        public String getNotificationPermission() {
            return computePermissionState();
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(() -> triggerNativeNotificationRequest());
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(() -> openAppNotificationSettings());
        }

        @JavascriptInterface
        public boolean showNotification(String title, String body, String tag) {
            int id = (tag != null && !tag.isEmpty()) ? tag.hashCode() : (int) System.currentTimeMillis();
            return NotificationHelper.showNotification(MainActivity.this, title, body, id);
        }
    }
}
