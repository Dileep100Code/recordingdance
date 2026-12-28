import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellRing, Camera, CheckCircle2, MapPin, XCircle } from "lucide-react";
import VisitView from "./components/VisitView";
import UploadView from "./components/UploadView";
import NotificationPromptBanner from "./components/NotificationPromptBanner";
import { api } from "./lib/api";
import {
  enableMobileNotifications,
  getSavedNotificationChoice,
  isNotificationGranted,
  setSavedNotificationChoice,
  showSystemDisplayNotification,
  syncExistingPushSubscription,
} from "./lib/notifications";

export default function App() {
  const [tab, setTab] = useState("visit"); // visit | upload
  const [spots, setSpots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const [notifEnabled, setNotifEnabled] = useState(() => isNotificationGranted());
  const [showNotifPrompt, setShowNotifPrompt] = useState(false);
  const seenUploadIdsRef = useRef(new Set());
  const initialLoadedRef = useRef(false);

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Show cookie-style notification consent popup after 1s if not yet accepted/dismissed
  useEffect(() => {
    if (isNotificationGranted()) {
      setNotifEnabled(true);
      syncExistingPushSubscription();
      return;
    }
    const saved = getSavedNotificationChoice();
    if (!saved) {
      const timer = setTimeout(() => setShowNotifPrompt(true), 1000);
      return () => clearTimeout(timer);
    }
  }, []);

  const loadSpots = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const data = await api.getSpots();
        setSpots(data);

        // Detect newly uploaded spots for active opted-in visitors (foreground fallback alongside Web Push)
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

  useEffect(() => {
    loadSpots();
  }, [loadSpots]);

  // Poll every 25s when opted-in so open browsers also trigger instant display alerts
  useEffect(() => {
    if (!notifEnabled) return;
    const interval = setInterval(() => {
      loadSpots({ silent: true });
    }, 25000);
    return () => clearInterval(interval);
  }, [notifEnabled, loadSpots]);

  async function handleAcceptNotifications() {
    const res = await enableMobileNotifications();
    if (res.ok) {
      setNotifEnabled(true);
      setShowNotifPrompt(false);
      notify(
        "నోటిఫికేషన్స్ ఆన్ అయ్యాయి! కొత్త అప్‌లోడ్ రాగానే మీ మొబైల్‌లో అలర్ట్ వస్తుంది.",
        "success"
      );
    } else {
      setShowNotifPrompt(false);
      notify(res.reason || "Could not enable notifications.", "error");
    }
  }

  function handleDismissPrompt() {
    setSavedNotificationChoice("dismissed");
    setShowNotifPrompt(false);
  }

  async function handleBellClick() {
    if (notifEnabled) {
      await showSystemDisplayNotification(
        "🔔 Sankranti 2027 Notifications ON",
        "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయిన వెంటనే మీకు నోటిఫికేషన్ వస్తుంది!",
        "sankranti-test"
      );
      notify("Notifications are active! New uploads will alert your phone.", "success");
    } else {
      setShowNotifPrompt(true);
    }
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
                  Visit &amp; Upload Village Spots
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Notification Bell Toggle */}
              <button
                type="button"
                onClick={handleBellClick}
                className={`relative w-9 h-9 rounded-full flex items-center justify-center border transition ${
                  notifEnabled
                    ? "bg-emerald-500/25 border-emerald-300 text-emerald-100"
                    : "bg-white/15 border-amber-300/60 text-amber-200"
                }`}
                aria-label="Mobile notifications"
                title={notifEnabled ? "Notifications ON" : "Enable Notifications"}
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
                {spots.length} Spots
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
            onOpenUpload={() => setTab("upload")}
          />
        ) : (
          <UploadView
            onUploadSuccess={handleUploadSuccess}
            onBack={() => setTab("visit")}
          />
        )}
      </main>

      {/* Cookie-Style Mobile Notification Consent Banner */}
      <NotificationPromptBanner
        visible={showNotifPrompt}
        onAccept={handleAcceptNotifications}
        onDismiss={handleDismissPrompt}
      />

      {/* Simple Mobile 2-Tab Bottom Bar */}
      <nav className="sticky bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#DCE8DA] px-3.5 pt-2 pb-safe">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setTab("visit")}
            className={`py-2.5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 transition ${
              tab === "visit"
                ? "btn-green"
                : "bg-[#F2F7F1] text-[#1F6E3C] border border-[#D5E6D3]"
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>Visit</span>
            <span className="font-telugu font-semibold opacity-90">చూడండి</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("upload")}
            className={`py-2.5 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2 transition ${
              tab === "upload"
                ? "btn-sankranti"
                : "bg-orange-50 text-orange-600 border border-orange-200"
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>Upload</span>
            <span className="font-telugu font-semibold opacity-90">అప్‌లోడ్</span>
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
