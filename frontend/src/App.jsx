import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Bell, BellRing, Camera, CheckCircle2, Lock, MapPin, XCircle } from "lucide-react";
import VisitView from "./components/VisitView";
import UploadView from "./components/UploadView";
import TrafficAlertView from "./components/TrafficAlertView";
import NotificationPromptBanner from "./components/NotificationPromptBanner";
import { api } from "./lib/api";
import {
  getNotificationPermissionState,
  getSavedNotificationChoice,
  isNotificationGranted,
  registerPushServiceWorker,
  requestMobileNotificationPermissionDirect,
  setSavedNotificationChoice,
  showSystemDisplayNotification,
  syncExistingPushSubscription,
} from "./lib/notifications";

// Exact automatic upload release time: Jan 14, 2027 at 11:00:00 AM IST
const DEFAULT_UNLOCK_EPOCH_MS = Date.parse("2027-01-14T11:00:00+05:30");

export default function App() {
  const [tab, setTab] = useState("visit"); // visit | traffic | upload
  const [spots, setSpots] = useState([]);
  const [trafficAlerts, setTrafficAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [trafficLoading, setTrafficLoading] = useState(false);
  const [toast, setToast] = useState(null);

  // Authoritative server-synced upload unlock timer state
  const [unlockEpochMs, setUnlockEpochMs] = useState(DEFAULT_UNLOCK_EPOCH_MS);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    Math.max(0, Math.ceil((DEFAULT_UNLOCK_EPOCH_MS - Date.now()) / 1000))
  );
  const [uploadOpen, setUploadOpen] = useState(
    () => Date.now() >= DEFAULT_UNLOCK_EPOCH_MS
  );
  const announcedUnlockRef = useRef(Date.now() >= DEFAULT_UNLOCK_EPOCH_MS);

  const [permState, setPermState] = useState(() => getNotificationPermissionState());
  const [showNotifPrompt, setShowNotifPrompt] = useState(false);
  const seenUploadIdsRef = useRef(new Set());
  const initialLoadedRef = useRef(false);

  const notifEnabled = permState === "granted";

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  // Fetch authoritative server upload-unlock schedule & clock offset
  const syncUploadWindow = useCallback(async () => {
    try {
      const status = await api.getUploadStatus();
      const targetMs = Date.parse(status.unlock_at_iso);
      const serverNowMs = Date.parse(status.server_now_iso);
      if (!Number.isNaN(targetMs) && !Number.isNaN(serverNowMs)) {
        setUnlockEpochMs(targetMs);
        setServerOffsetMs(serverNowMs - Date.now());
        setRemainingSeconds(status.seconds_remaining);
        setUploadOpen(Boolean(status.upload_open));
        if (status.upload_open) {
          announcedUnlockRef.current = true;
        }
      }
    } catch {
      // Fall back to client clock against DEFAULT_UNLOCK_EPOCH_MS
    }
  }, []);

  useEffect(() => {
    syncUploadWindow();
  }, [syncUploadWindow]);

  // Live 1-second timer that AUTOMATICALLY releases uploads at exact Jan 14, 2027 11:00:00 AM IST
  useEffect(() => {
    if (uploadOpen) return;

    const tick = () => {
      const adjustedNow = Date.now() + serverOffsetMs;
      const diffMs = unlockEpochMs - adjustedNow;
      if (diffMs <= 0) {
        setRemainingSeconds(0);
        setUploadOpen(true);
        syncUploadWindow();
        if (!announcedUnlockRef.current) {
          announcedUnlockRef.current = true;
          notify(
            "🎉 అప్‌లోడ్స్ ఓపెన్ అయ్యాయి! ఇప్పుడు లొకేషన్ అప్‌లోడ్ చేయవచ్చు (Uploads are now LIVE!)",
            "success"
          );
        }
      } else {
        setRemainingSeconds(Math.ceil(diffMs / 1000));
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [uploadOpen, unlockEpochMs, serverOffsetMs, syncUploadWindow, notify]);

  // Pre-register Service Worker & live-sync mobile notification permissions
  useEffect(() => {
    registerPushServiceWorker();

    function syncPermissionState() {
      const current = getNotificationPermissionState();
      setPermState(current);
      if (current === "granted") {
        setShowNotifPrompt(false);
        setSavedNotificationChoice("accepted");
        syncExistingPushSubscription();
      }
    }

    syncPermissionState();
    window.addEventListener("focus", syncPermissionState);
    document.addEventListener("visibilitychange", syncPermissionState);

    let permStatusObj = null;
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "notifications" })
        .then((status) => {
          permStatusObj = status;
          status.onchange = syncPermissionState;
        })
        .catch(() => {});
    }

    let bannerTimer = null;
    if (getNotificationPermissionState() === "default" && !getSavedNotificationChoice()) {
      bannerTimer = setTimeout(() => {
        if (getNotificationPermissionState() === "default") {
          setShowNotifPrompt(true);
        }
      }, 900);
    }

    return () => {
      window.removeEventListener("focus", syncPermissionState);
      document.removeEventListener("visibilitychange", syncPermissionState);
      if (permStatusObj) permStatusObj.onchange = null;
      if (bannerTimer) clearTimeout(bannerTimer);
    };
  }, []);

  const loadSpots = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const data = await api.getSpots();
        setSpots(data);

        const currentUploads = data.filter((s) => s.source_type === "user_upload");
        if (!initialLoadedRef.current) {
          currentUploads.forEach((u) => seenUploadIdsRef.current.add(u.id));
          initialLoadedRef.current = true;
        } else {
          for (const u of currentUploads) {
            if (!seenUploadIdsRef.current.has(u.id)) {
              seenUploadIdsRef.current.add(u.id);
              if (isNotificationGranted()) {
                showSystemDisplayNotification(
                  `🔥 New Recording Dance: ${u.village_name}`,
                  `Start: ${u.start_time || "Tonight"} • Tap to visit location!`,
                  `spot-${u.id}`
                );
              }
            }
          }
        }
      } catch (err) {
        if (!silent) notify(err.message || "Could not load locations.", "error");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [notify]
  );

  const loadTrafficAlerts = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setTrafficLoading(true);
    try {
      const data = await api.getTrafficAlerts();
      setTrafficAlerts(data);
    } catch {
      // non-fatal
    } finally {
      if (!silent) setTrafficLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSpots();
    loadTrafficAlerts();
  }, [loadSpots, loadTrafficAlerts]);

  async function handleTrafficAlertCreated(created) {
    await loadTrafficAlerts();
    notify(
      `⚠️ ${created.location_label} ట్రాఫిక్ అలర్ట్ పోస్ట్ అయింది! 7 km లోపల సందర్శకులకు వీడియోతో అలర్ట్ కనిపిస్తుంది.`,
      "success"
    );
  }

  useEffect(() => {
    if (!notifEnabled) return;
    const interval = setInterval(() => {
      loadSpots({ silent: true });
    }, 25000);
    return () => clearInterval(interval);
  }, [notifEnabled, loadSpots]);

  function handleAcceptNotifications() {
    return requestMobileNotificationPermissionDirect().then((res) => {
      setPermState(getNotificationPermissionState());
      setShowNotifPrompt(false);

      if (res.ok) {
        notify(
          "నోటిఫికేషన్స్ ఆన్ అయ్యాయి! కొత్త అప్‌లోడ్ రాగానే మీ మొబైల్‌లో అలర్ట్ వస్తుంది.",
          "success"
        );
      } else {
        notify(res.reason || "Could not enable notifications.", "error");
      }
    });
  }

  function handleDismissPrompt() {
    setSavedNotificationChoice("dismissed");
    setShowNotifPrompt(false);
  }

  function handleBellClick() {
    const current = getNotificationPermissionState();
    setPermState(current);

    if (current === "granted") {
      syncExistingPushSubscription();
      showSystemDisplayNotification(
        "🔔 Sankranti 2027 Notifications ON",
        "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయిన వెంటనే మీకు నోటిఫికేషన్ వస్తుంది!",
        "sankranti-test"
      );
      notify("Notifications are ON! You will get alerts on new uploads.", "success");
      return;
    }

    handleAcceptNotifications();
  }

  async function handleUploadSuccess(createdSpot) {
    seenUploadIdsRef.current.add(createdSpot.id);
    await loadSpots();
    setTab("visit");
    notify(
      `${createdSpot.village_name} అప్‌లోడ్ అయింది! నోటిఫికేషన్స్ అందరికీ పంపబడ్డాయి.`,
      "success"
    );
  }

  return (
    <div className="mobile-shell">
      {/* Top Navbar with User's Sankranti Image as Logo & Title Banner */}
      <header className="sticky top-0 z-30 bg-[#1F5E2E] text-white shadow-md">
        <div className="relative overflow-hidden">
          <img
            src="/images/sankranti-logo.jpg"
            alt="Sankranti Banner"
            className="w-full h-24 object-cover object-center opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#164A23]/95 via-[#1F5E2E]/85 to-[#164A23]/65" />

          <div className="absolute inset-0 px-3.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setTab("visit")}
              className="flex items-center gap-2.5 text-left min-w-0"
            >
              <img
                src="/images/sankranti-logo.jpg"
                alt="Sankranti Logo"
                className="w-14 h-14 rounded-2xl object-cover border-2 border-amber-300 shadow-lg shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <h1 className="font-extrabold text-base text-white tracking-tight truncate">
                  Sankranti 2027
                </h1>
                <p className="font-telugu text-xs font-bold text-amber-200 truncate mt-0.5">
                  రికార్డింగ్ డాన్స్ లొకేషన్స్
                </p>
                <p className="text-[10px] text-emerald-100/90 mt-0.5">
                  100% Real Camera Uploads Only
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleBellClick}
                className={`relative w-9 h-9 rounded-full flex items-center justify-center border transition ${
                  notifEnabled
                    ? "bg-emerald-500/25 border-emerald-300 text-emerald-100"
                    : "bg-white/15 border-amber-300/60 text-amber-200"
                }`}
                aria-label="Mobile notifications"
                title={notifEnabled ? "Notifications ON" : "Tap to Allow Notifications"}
              >
                {notifEnabled ? (
                  <BellRing className="w-4 h-4" />
                ) : (
                  <>
                    <Bell className="w-4 h-4" />
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-400 animate-ping" />
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-400" />
                  </>
                )}
              </button>

              <span className="px-2.5 py-1 rounded-full bg-amber-400 text-[#143D1D] text-[11px] font-extrabold shadow">
                {spots.length} Live
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col pb-[66px]">
        {tab === "visit" ? (
          <VisitView
            spots={spots}
            loading={loading}
            uploadOpen={uploadOpen}
            remainingSeconds={remainingSeconds}
            notifEnabled={notifEnabled}
            onEnableNotifications={handleAcceptNotifications}
            onOpenUpload={() => setTab("upload")}
            onNotify={notify}
          />
        ) : tab === "traffic" ? (
          <TrafficAlertView
            alerts={trafficAlerts}
            loading={trafficLoading}
            onAlertCreated={handleTrafficAlertCreated}
            onNotify={notify}
          />
        ) : (
          <UploadView
            uploadOpen={uploadOpen}
            remainingSeconds={remainingSeconds}
            notifEnabled={notifEnabled}
            onEnableNotifications={handleAcceptNotifications}
            onUploadSuccess={handleUploadSuccess}
            onBack={() => setTab("visit")}
          />
        )}
      </main>

      {/* Cookie-Style Mobile Notification Consent Banner */}
      <NotificationPromptBanner
        visible={showNotifPrompt && permState === "default"}
        onAccept={handleAcceptNotifications}
        onDismiss={handleDismissPrompt}
      />

      {/* Mobile 3-Tab Bottom Bar: Visit | Traffic | Upload */}
      <nav className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#DCE8DA] px-3 pt-2 pb-safe">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setTab("visit")}
            className={`py-2.5 rounded-2xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition ${
              tab === "visit"
                ? "btn-green"
                : "bg-[#F2F7F1] text-[#1F6E3C] border border-[#D5E6D3]"
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>Visit</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("traffic")}
            className={`relative py-2.5 rounded-2xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition ${
              tab === "traffic"
                ? "bg-rose-600 text-white shadow"
                : "bg-rose-50 text-rose-700 border border-rose-200"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Traffic</span>
            {trafficAlerts.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-amber-300 text-slate-900">
                {trafficAlerts.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab("upload")}
            className={`py-2.5 rounded-2xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition ${
              tab === "upload"
                ? "btn-sankranti"
                : "bg-orange-50 text-orange-600 border border-orange-200"
            }`}
          >
            {uploadOpen ? (
              <Camera className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Upload</span>
          </button>
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-[390px] bg-[#143D1D] text-white rounded-2xl px-4 py-3 shadow-xl flex items-center gap-2.5 text-xs font-semibold border border-amber-300/40">
          {toast.type === "error" ? (
            <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
          )}
          <span className="font-telugu">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
