package com.sankranti2027.app;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

public class AlertPollWorker extends Worker {
    private static final String PREFS = "sankranti_2027_worker_prefs";
    private static final String KEY_SPOTS_INIT = "spots_initialized";
    private static final String KEY_TRAFFIC_INIT = "traffic_initialized";
    private static final String KEY_SEEN_SPOTS = "seen_spot_ids";
    private static final String KEY_SEEN_TRAFFIC = "seen_traffic_ids";

    private static final String SPOTS_URL = BuildConfig.APP_BASE_URL + "/api/spots?limit=12";
    private static final String TRAFFIC_URL = BuildConfig.APP_BASE_URL + "/api/traffic-alerts?limit=12";

    public AlertPollWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        if (!NotificationHelper.hasPermission(ctx)) {
            return Result.success();
        }

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        checkSpots(ctx, prefs);
        checkTraffic(ctx, prefs);
        return Result.success();
    }

    private void checkSpots(Context ctx, SharedPreferences prefs) {
        try {
            String raw = fetchJson(SPOTS_URL);
            if (raw == null || raw.isEmpty()) return;
            JSONArray arr = new JSONArray(raw);

            boolean initialized = prefs.getBoolean(KEY_SPOTS_INIT, false);
            Set<String> seen = new HashSet<>(prefs.getStringSet(KEY_SEEN_SPOTS, new HashSet<>()));

            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "");
                if (id.isEmpty()) continue;

                if (initialized && !seen.contains(id)) {
                    String village = item.optString("village_name", "New Location");
                    String startTime = item.optString("start_time", "");
                    String title = "🔥 " + village;
                    String body = "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయ్యింది"
                            + (startTime.isEmpty() ? "" : " • " + startTime)
                            + " — Tap to visit!";
                    NotificationHelper.showNotification(ctx, title, body, ("spot_" + id).hashCode());
                }
                seen.add(id);
            }

            prefs.edit()
                    .putBoolean(KEY_SPOTS_INIT, true)
                    .putStringSet(KEY_SEEN_SPOTS, trimSet(seen))
                    .apply();
        } catch (Exception ignored) {
        }
    }

    private void checkTraffic(Context ctx, SharedPreferences prefs) {
        try {
            String raw = fetchJson(TRAFFIC_URL);
            if (raw == null || raw.isEmpty()) return;
            JSONArray arr = new JSONArray(raw);

            boolean initialized = prefs.getBoolean(KEY_TRAFFIC_INIT, false);
            Set<String> seen = new HashSet<>(prefs.getStringSet(KEY_SEEN_TRAFFIC, new HashSet<>()));

            for (int i = 0; i < arr.length(); i++) {
                JSONObject item = arr.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "");
                if (id.isEmpty()) continue;

                if (initialized && !seen.contains(id)) {
                    String village = item.optString("location_label", "");
                    if (village.isEmpty()) {
                        village = item.optString("village_name", "Nearby Road");
                    }
                    String title = "🚨 Traffic Alert: " + village;
                    String body = "ట్రాఫిక్ అలర్ట్ వీడియో అప్‌లోడ్ అయ్యింది • Tap to watch video!";
                    NotificationHelper.showNotification(ctx, title, body, ("traffic_" + id).hashCode());
                }
                seen.add(id);
            }

            prefs.edit()
                    .putBoolean(KEY_TRAFFIC_INIT, true)
                    .putStringSet(KEY_SEEN_TRAFFIC, trimSet(seen))
                    .apply();
        } catch (Exception ignored) {
        }
    }

    private Set<String> trimSet(Set<String> set) {
        if (set.size() <= 100) return set;
        Set<String> trimmed = new HashSet<>();
        int count = 0;
        for (String s : set) {
            trimmed.add(s);
            count++;
            if (count >= 100) break;
        }
        return trimmed;
    }

    private String fetchJson(String urlString) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlString).openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(10000);
        conn.setReadTimeout(10000);
        conn.setRequestProperty("Accept", "application/json");
        try {
            if (conn.getResponseCode() != 200) return null;
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
            );
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            reader.close();
            return sb.toString();
        } finally {
            conn.disconnect();
        }
    }
}
