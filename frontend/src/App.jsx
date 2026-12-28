import React, { useCallback, useEffect, useState } from "react";
import { Camera, CheckCircle2, MapPin, XCircle } from "lucide-react";
import VisitView from "./components/VisitView";
import UploadView from "./components/UploadView";
import { api } from "./lib/api";

export default function App() {
  const [tab, setTab] = useState("visit"); // visit | upload
  const [spots, setSpots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, type = "success") => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  const loadSpots = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getSpots();
      setSpots(data);
    } catch (err) {
      notify(err.message || "Could not load locations.", "error");
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadSpots();
  }, [loadSpots]);

  async function handleUploadSuccess(createdSpot) {
    await loadSpots();
    setTab("visit");
    notify(
      `${createdSpot.village_name} అప్‌లోడ్ అయింది! (Uploaded successfully)`,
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

          <div className="absolute inset-0 px-3.5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setTab("visit")}
              className="flex items-center gap-3 text-left min-w-0"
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

            <span className="px-2.5 py-1 rounded-full bg-amber-400 text-[#143D1D] text-[11px] font-extrabold shrink-0 shadow">
              {spots.length} Villages
            </span>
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
