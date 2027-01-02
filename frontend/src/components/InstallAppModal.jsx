import React from "react";
import { Bell, Download, MoreVertical, Share, Smartphone, X } from "lucide-react";

export default function InstallAppModal({
  open,
  canNativeInstall,
  onNativeInstall,
  onClose,
}) {
  if (!open) return null;

  const isIOS =
    typeof navigator !== "undefined" &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !window.MSStream;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="bg-white rounded-3xl w-full max-w-[404px] overflow-hidden shadow-2xl border border-[#CFE4CC]">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#164A23] to-[#1F6E3C] text-white p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/images/icon-192.png"
              alt="Sankranti 2027 App Icon"
              className="w-12 h-12 rounded-2xl border-2 border-amber-300 shadow shrink-0"
            />
            <div>
              <h3 className="font-extrabold text-base leading-tight">
                Download Sankranti 2027 App
              </h3>
              <p className="font-telugu text-[11px] text-amber-200 mt-0.5">
                యాప్ ఇన్‌స్టాల్ చేసి నోటిఫికేషన్స్ పొందండి
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center shrink-0"
            aria-label="Close download modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-amber-900">
            <Bell className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
            <p className="font-telugu leading-relaxed">
              బ్రౌజర్ నోటిఫికేషన్స్ బ్లాక్ చేస్తున్నందున, <strong>యాప్ ఇన్‌స్టాల్</strong> చేసుకుంటే
              నేరుగా యాప్‌లోనే లైవ్ అప్‌లోడ్ &amp; ట్రాఫిక్ అలర్ట్స్ వస్తాయి!
            </p>
          </div>

          {canNativeInstall && (
            <button
              type="button"
              onClick={onNativeInstall}
              className="btn-sankranti w-full py-3.5 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" />
              <span>Install App Now • ఇప్పుడే ఇన్‌స్టాల్ చేయండి</span>
            </button>
          )}

          {isIOS ? (
            <div className="rounded-2xl bg-[#F4F8F3] border border-[#D5E6D3] p-3.5 space-y-2 text-xs text-slate-700">
              <p className="font-extrabold text-[#1F6E3C] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>iPhone (Safari) Install Steps:</span>
              </p>
              <ol className="list-decimal list-inside space-y-1.5 text-[11px] leading-relaxed">
                <li>
                  Tap the <strong>Share</strong> icon (<Share className="w-3.5 h-3.5 inline text-blue-600" />) at the bottom of Safari.
                </li>
                <li>
                  Scroll down and tap <strong>“Add to Home Screen”</strong>.
                </li>
                <li>
                  Open the <strong>Sankranti 2027</strong> icon from your Home Screen and tap the Bell icon!
                </li>
              </ol>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#F4F8F3] border border-[#D5E6D3] p-3.5 space-y-2 text-xs text-slate-700">
              <p className="font-extrabold text-[#1F6E3C] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>Android Chrome Install Steps:</span>
              </p>
              <ol className="list-decimal list-inside space-y-1.5 text-[11px] leading-relaxed">
                <li>
                  Tap the <strong>3-dot menu</strong> (<MoreVertical className="w-3.5 h-3.5 inline text-slate-700" />) at the top-right corner of Chrome.
                </li>
                <li>
                  Tap <strong>“Install app”</strong> or <strong>“Add to Home screen”</strong>.
                </li>
                <li>
                  Open the installed <strong>Sankranti 2027</strong> app to receive live in-app &amp; push notifications!
                </li>
              </ol>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
