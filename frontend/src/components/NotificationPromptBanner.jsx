import React, { useState } from "react";
import { Bell, Loader2, X } from "lucide-react";

/**
 * Cookie-consent-style mobile notification prompt banner.
 * Calls onAccept synchronously on tap so the native mobile OS permission popup fires directly.
 */
export default function NotificationPromptBanner({ visible, onAccept, onDismiss }) {
  const [busy, setBusy] = useState(false);

  if (!visible) return null;

  function handleAllowClick() {
    // Call onAccept synchronously BEFORE any async pause so mobile preserves user gesture!
    const promise = onAccept();
    setBusy(true);
    Promise.resolve(promise).finally(() => setBusy(false));
  }

  return (
    <div className="fixed bottom-[76px] left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-[404px]">
      <div className="bg-white rounded-2xl border-2 border-[#1F6E3C]/25 shadow-[0_18px_45px_-10px_rgba(16,42,24,0.32)] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white flex items-center justify-center shrink-0 shadow">
              <Bell className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <h3 className="font-extrabold text-sm text-slate-900 leading-snug">
                Allow Mobile Notifications?
              </h3>
              <p className="font-telugu text-[11px] font-semibold text-[#1F6E3C] leading-relaxed">
                కొత్త రికార్డింగ్ డాన్స్ లొకేషన్ అప్‌లోడ్ అయిన వెంటనే మీ మొబైల్ డిస్‌ప్లేలో YouTube
                లాగా నోటిఫికేషన్ వస్తుంది!
              </p>
              <p className="text-[10px] text-slate-500">
                Tap Allow to open mobile notification permission directly.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="w-7 h-7 rounded-lg bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center shrink-0"
            aria-label="Dismiss notification prompt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onDismiss}
            disabled={busy}
            className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition font-telugu"
          >
            తర్వాత (Later)
          </button>

          <button
            type="button"
            onClick={handleAllowClick}
            disabled={busy}
            className="btn-sankranti py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5"
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Bell className="w-3.5 h-3.5" />
            )}
            <span className="font-telugu">అనుమతించండి (Allow)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
