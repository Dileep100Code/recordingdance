import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BellRing,
  Camera,
  CheckCircle2,
  Download,
  Lock,
  MapPin,
  X,
  XCircle,
} from "lucide-react";
import VisitView from "./components/VisitView";
import UploadView from "./components/UploadView";
import TrafficAlertView from "./components/TrafficAlertView";
import NotificationPromptBanner from "./components/NotificationPromptBanner";
import InstallAppModal from "./components/InstallAppModal";
import InAppNotificationDrawer from "./components/InAppNotificationDrawer";
import { api } from "./lib/api";
import {
  getNotificationPermissionState,
  getSavedNotificationChoice,
  isNativeAndroidApp,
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

  // Download / Native Android App state
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [isNativeApp] = useState(() => isNativeAndroidApp());
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [installReasonBlocked, setInstallReasonBlocked] = useState(false);

  // In-App Notification Center + Live YouTube-Style Alert Banner (works even if browser blocks OS push!)
  const [inAppNotifications, setInAppNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [liveBannerAlert, setLiveBannerAlert] = useState(null);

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
  const seenTrafficIdsRef = useRef(new Set());
  const initialSpotsLoadedRef = useRef(false);
  const initialTrafficLoadedRef = useRef(false);

  const notifEnabled = permState === "granted";

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type, id: Date.now() });
  }, []);

  const pushInAppNotification = useCallback((item, showBanner = true) => {
    setInAppNotifications((prev) => [item, ...prev].slice(0, 25));
    if (showBanner) {
      setUnreadCount((c) => c + 1);
      setLiveBannerAlert(item);
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!liveBannerAlert) return;
    const t = setTimeout(() => setLiveBannerAlert(null), 6000);
    return () => clearTimeout(t);
  }, [liveBannerAlert]);

  // Capture Android Chrome native beforeinstallprompt so navbar Download button installs in 1 tap
  useEffect(() => {
    function handleBeforeInstall(e) {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    }
    function handleInstalled() {
      setDeferredInstallPrompt(null);
      setInstallModalOpen(false);
      notify("🎉 Shortcut added! For guaranteed notifications, install the Android App (.apk).", "success");
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, [notify]);

  // Listen for Native Android APK permission callbacks (on launch or returning from Android Settings)
  useEffect(() => {
    if (!isNativeApp) return;
    const prev = window.__onSankrantiNativePermission;
    window.__onSankrantiNativePermission = (newState) => {
      setPermState(newState || getNotificationPermissionState());
      if (newState === "granted") {
        setShowNotifPrompt(false);
      }
      if (typeof prev === "function") {
        try {
          prev(newState);
        } catch {
          // ignore
        }
      }
    };
    return () => {
      window.__onSankrantiNativePermission = prev;
    };
  }, [isNativeApp]);

  function handleDownloadAppClick() {
    setInstallReasonBlocked(false);
    setInstallModalOpen(true);
  }

  async function handleWebShortcutInstall() {
    if (!deferredInstallPrompt) return;
    try {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice?.outcome === "accepted") {
        setDeferredInstallPrompt(null);
        setInstallModalOpen(false);
      }
    } catch {
      // ignore
    }
  }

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
      // fallback to client clock
    }
  }, []);

  useEffect(() => {
    syncUploadWindow();
  }, [syncUploadWindow]);

  // Live 1-second timer for exact Jan 14, 2027 11:00:00 AM IST automatic release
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
        if (!initialSpotsLoadedRef.current) {
          currentUploads.forEach((u) => seenUploadIdsRef.current.add(u.id));
          initialSpotsLoadedRef.current = true;
          if (currentUploads.length > 0) {
            setInAppNotifications((prev) => {
              const existingIds = new Set(prev.map((x) => x.id));
              const seedItems = currentUploads
                .filter((u) => !existingIds.has(`spot-${u.id}`))
                .map((u) => ({
                  id: `spot-${u.id}`,
                  kind: "spot",
                  title: `🔥 ${u.village_name}`,
                  body: `Start: ${u.start_time || "Live"} • Tap to visit`,
                  timeLabel: "Active now",
                }));
              return [...seedItems, ...prev].slice(0, 25);
            });
          }
        } else {
          for (const u of currentUploads) {
            if (!seenUploadIdsRef.current.has(u.id)) {
              seenUploadIdsRef.current.add(u.id);
              const alertObj = {
                id: `spot-${u.id}`,
                kind: "spot",
                title: `🔥 New Recording Dance: ${u.village_name}`,
                body: `Start: ${u.start_time || "Tonight"} • Tap to visit location!`,
                timeLabel: "Just now",
              };
              pushInAppNotification(alertObj, true);
              if (isNotificationGranted()) {
                showSystemDisplayNotification(alertObj.title, alertObj.body, alertObj.id);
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
    [notify, pushInAppNotification]
  );

  const loadTrafficAlerts = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setTrafficLoading(true);
      try {
        const data = await api.getTrafficAlerts();
        setTrafficAlerts(data);

        if (!initialTrafficLoadedRef.current) {
          data.forEach((a) => seenTrafficIdsRef.current.add(a.id));
          initialTrafficLoadedRef.current = true;
          if (data.length > 0) {
            setInAppNotifications((prev) => {
              const existingIds = new Set(prev.map((x) => x.id));
              const seedItems = data
                .filter((a) => !existingIds.has(`traffic-${a.id}`))
                .map((a) => ({
                  id: `traffic-${a.id}`,
                  kind: "traffic",
                  title: `⚠️ Traffic Alert: ${a.location_label}`,
                  body: `${a.duration_seconds}s live video • Tap to watch`,
                  timeLabel: "Active now",
                }));
              return [...prev, ...seedItems].slice(0, 25);
            });
          }
        } else {
          for (const a of data) {
            if (!seenTrafficIdsRef.current.has(a.id)) {
              seenTrafficIdsRef.current.add(a.id);
              const alertObj = {
                id: `traffic-${a.id}`,
                kind: "traffic",
                title: `⚠️ Traffic Alert: ${a.location_label}`,
                body: `${a.duration_seconds}s live road video uploaded — Tap to watch!`,
                timeLabel: "Just now",
              };
              pushInAppNotification(alertObj, true);
              if (isNotificationGranted()) {
                showSystemDisplayNotification(alertObj.title, alertObj.body, alertObj.id);
              }
            }
          }
        }
      } catch {
        // non-fatal
      } finally {
        if (!silent) setTrafficLoading(false);
      }
    },
    [pushInAppNotification]
  );

  useEffect(() => {
    loadSpots();
    loadTrafficAlerts();
  }, [loadSpots, loadTrafficAlerts]);

  // Poll every 10s + refresh immediately when returning to the app so live alerts & DB stay in sync
  useEffect(() => {
    const refreshNow = () => {
      loadSpots({ silent: true });
      loadTrafficAlerts({ silent: true });
    };
    const interval = setInterval(refreshNow, 10000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshNow();
    };
    window.addEventListener("focus", refreshNow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refreshNow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadSpots, loadTrafficAlerts]);

  function handleAcceptNotifications() {
    return requestMobileNotificationPermissionDirect().then((res) => {
      setPermState(getNotificationPermissionState());
      setShowNotifPrompt(false);

      if (res.ok) {
        notify(
          "నోటిఫికేషన్స్ ఆన్ అయ్యాయి! కొత్త అప్‌లోడ్ రాగానే మీ మొబైల్‌లో అలర్ట్ వస్తుంది.",
          "success"
        );
      } else if (res.needsApkDownload && !isNativeApp) {
        setInstallReasonBlocked(true);
        setInstallModalOpen(true);
      } else {
        notify(res.reason || "Please allow notifications to get live alerts!", "error");
      }
    });
  }

  function handleDismissPrompt() {
    setSavedNotificationChoice("dismissed");
    setShowNotifPrompt(false);
  }

  function handleBellClick() {
    setPermState(getNotificationPermissionState());
    setUnreadCount(0);
    setNotifDrawerOpen(true);
  }

  async function handleUploadSuccess(createdSpot) {
    seenUploadIdsRef.current.add(createdSpot.id);
    pushInAppNotification(
      {
        id: `spot-${createdSpot.id}`,
        kind: "spot",
        title: `🔥 New Recording Dance: ${createdSpot.village_name}`,
        body: `Start: ${createdSpot.start_time || "Live"} • Tap to visit`,
        timeLabel: "Just now",
      },
      false
    );
    await loadSpots();
    setTab("visit");
    notify(
      `${createdSpot.village_name} అప్‌లోడ్ అయింది! నోటిఫికేషన్స్ అందరికీ పంపబడ్డాయి.`,
      "success"
    );
  }

  async function handleTrafficAlertCreated(created) {
    seenTrafficIdsRef.current.add(created.id);
    pushInAppNotification(
      {
        id: `traffic-${created.id}`,
        kind: "traffic",
        title: `⚠️ Traffic Alert: ${created.location_label}`,
        body: `${created.duration_seconds}s live road video • Active for 2 hrs`,
        timeLabel: "Just now",
      },
      false
    );
    await loadTrafficAlerts();
    notify(
      `⚠️ ${created.location_label} ట్రాఫిక్ అలర్ట్ పోస్ట్ అయింది! 7 km లోపల సందర్శకులకు వీడియోతో అలర్ట్ కనిపిస్తుంది.`,
      "success"
    );
  }

  return (
    <div className="mobile-shell">
      {/* Top Navbar with Logo, Title, Download App Button & In-App Notification Bell */}
      <header className="sticky top-0 z-30 bg-[#1F5E2E] text-white shadow-md">
        <div className="relative overflow-hidden">
          <img
            src="/images/sankranti-logo.jpg"
            alt="Sankranti Banner"
            className="w-full h-24 object-cover object-center opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#164A23]/95 via-[#1F5E2E]/85 to-[#164A23]/65" />

          <div className="absolute inset-0 px-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setTab("visit")}
              className="flex items-center gap-2.5 text-left min-w-0"
            >
              <img
                src="/images/sankranti-logo.jpg"
                alt="Sankranti Logo"
                className="w-12 h-12 rounded-2xl object-cover border-2 border-amber-300 shadow-lg shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <h1 className="font-extrabold text-[15px] text-white tracking-tight truncate">
                  Sankranti 2027
                </h1>
                <p className="font-telugu text-[11px] font-bold text-amber-200 truncate mt-0.5">
                  రికార్డింగ్ డాన్స్ లొకేషన్స్
                </p>
                <p className="text-[10px] text-emerald-100/90 mt-0.5 truncate">
                  100% Real Camera Uploads
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Download Android App (.apk) Button right in Navbar */}
              {!isNativeApp && (
                <button
                  type="button"
                  onClick={handleDownloadAppClick}
                  className="px-2.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#133A1D] text-[11px] font-extrabold flex items-center gap-1 shadow active:scale-95 transition"
                  aria-label="Download Sankranti 2027 Android App"
                >
                  <Download className="w-3.5 h-3.5 stroke-[2.6]" />
                  <span>App</span>
                </button>
              )}

              {/* In-App Notification Bell */}
              <button
                type="button"
                onClick={handleBellClick}
                className={`relative w-9 h-9 rounded-xl flex items-center justify-center border transition ${
                  notifEnabled
                    ? "bg-emerald-500/25 border-emerald-300 text-emerald-100"
                    : "bg-white/15 border-amber-300/60 text-amber-200"
                }`}
                aria-label="Open notifications"
                title="Notifications"
              >
                {notifEnabled ? (
                  <BellRing className="w-4 h-4" />
                ) : (
                  <Bell className="w-4 h-4" />
                )}
                {unreadCount > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold flex items-center justify-center">
                    {unreadCount}
                  </span>
                ) : (
                  !notifEnabled && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-400" />
                  )
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Live YouTube-Style Sliding In-App Notification Alert Banner */}
      {liveBannerAlert && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[93%] max-w-[400px]">
          <div className="bg-white rounded-2xl border-2 border-[#1F6E3C] shadow-2xl p-3 flex items-center gap-3">
            <img
              src="/images/icon-192.png"
              alt="Alert"
              className="w-10 h-10 rounded-xl shrink-0"
            />
            <button
              type="button"
              onClick={() => {
                setTab(liveBannerAlert.kind === "traffic" ? "traffic" : "visit");
                setLiveBannerAlert(null);
              }}
              className="min-w-0 flex-1 text-left"
            >
              <p className="font-telugu font-extrabold text-xs text-slate-900 truncate">
                {liveBannerAlert.title}
              </p>
              <p className="text-[11px] text-slate-600 truncate font-telugu">
                {liveBannerAlert.body}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setLiveBannerAlert(null)}
              className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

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

      {/* Download Android App (.apk) / Install Modal */}
      <InstallAppModal
        open={installModalOpen}
        browserBlockedPush={installReasonBlocked}
        canNativeInstall={Boolean(deferredInstallPrompt)}
        onNativeInstall={handleWebShortcutInstall}
        onClose={() => setInstallModalOpen(false)}
      />

      {/* In-App Notification Center Drawer */}
      <InAppNotificationDrawer
        open={notifDrawerOpen}
        notifications={inAppNotifications}
        permState={permState}
        isNativeApp={isNativeApp}
        onAllowPush={handleAcceptNotifications}
        onOpenDownload={() => {
          setInstallReasonBlocked(permState === "denied");
          setInstallModalOpen(true);
        }}
        onSelectNotification={(item) =>
          setTab(item.kind === "traffic" ? "traffic" : "visit")
        }
        onClearAll={() => {
          setInAppNotifications([]);
          setUnreadCount(0);
        }}
        onClose={() => setNotifDrawerOpen(false)}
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
