import React from "react";
import {
  Bell,
  CheckCircle2,
  Download,
  Share,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { ANDROID_APK_URL } from "../lib/notifications";

export default function InstallAppModal({
  open,
  browserBlockedPush,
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
      <div className="bg-white rounded-3xl w-full max-w-[404px] max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-[#CFE4CC]">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#164A23] to-[#1F6E3C] text-white p-4 flex items-center justify-between gap-3 shrink-0">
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
                ఆండ్రాయిడ్ యాప్ డౌన్‌లోడ్ &amp; డైరెక్ట్ నోటిఫికేషన్స్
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

        <div className="p-4 space-y-3.5 overflow-y-auto">
          {browserBlockedPush ? (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2.5 text-xs text-rose-900">
              <Bell className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-extrabold text-rose-800">
                  Chrome blocked website notifications!
                </p>
                <p className="font-telugu leading-relaxed text-[11px]">
                  బ్రౌజర్ నోటిఫికేషన్స్ బ్లాక్ చేసినందున, క్రింది <strong>Android App (.apk)</strong>{" "}
                  డౌన్‌లోడ్ చేసుకోండి — యాప్ ఓపెన్ చేయగానే నేరుగా Android{" "}
                  <strong>“Allow Notifications”</strong> పాపప్ వస్తుంది!
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-amber-900">
              <Bell className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
              <p className="font-telugu leading-relaxed text-[11px]">
                <strong>Android App (.apk)</strong> ఇన్‌స్టాల్ చేసుకుంటే Chrome బ్లాక్ లేకుండానే
                నేరుగా మీ మొబైల్‌లో <strong>Allow Notification</strong> అడిగి లైవ్ అప్‌లోడ్ &amp;
                ట్రాఫిక్ అలర్ట్స్ పంపుతుంది!
              </p>
            </div>
          )}

          {!isIOS && (
            <>
              <a
                href={ANDROID_APK_URL}
                download="Sankranti2027.apk"
                className="btn-sankranti w-full py-3.5 px-4 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 shadow-lg text-center"
              >
                <Download className="w-5 h-5 shrink-0" />
                <span>Download Android App (.apk)</span>
              </a>

              <div className="rounded-2xl bg-[#F4F8F3] border border-[#D5E6D3] p-3.5 space-y-2 text-xs text-slate-700">
                <p className="font-extrabold text-[#1F6E3C] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>How to Install &amp; Get Direct Notifications:</span>
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px] leading-relaxed">
                  <li>
                    Tap <strong>Download Android App (.apk)</strong> above.
                  </li>
                  <li>
                    Open <strong>Sankranti2027.apk</strong> and tap <strong>Install</strong>{" "}
                    (if prompted, allow installing unknown apps once).
                  </li>
                  <li>
                    Open the <strong>Sankranti 2027</strong> app and tap{" "}
                    <strong>“Allow”</strong> on the native Android Notification popup!
                  </li>
                </ol>
                <div className="pt-1 flex items-center gap-1.5 text-[10px] font-bold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Works independently of Chrome • Real mobile notifications</span>
                </div>
              </div>

              {canNativeInstall && (
                <button
                  type="button"
                  onClick={onNativeInstall}
                  className="w-full py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#1F6E3C] text-xs font-extrabold flex items-center justify-center gap-1.5"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Or Add Quick Web Shortcut</span>
                </button>
              )}
            </>
          )}

          {isIOS && (
            <div className="rounded-2xl bg-[#F4F8F3] border border-[#D5E6D3] p-3.5 space-y-2.5 text-xs text-slate-700">
              <p className="font-extrabold text-[#1F6E3C] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>iPhone (iOS) App Install &amp; Push Notifications:</span>
              </p>
              <ol className="list-decimal list-inside space-y-1.5 text-[11px] leading-relaxed">
                <li>
                  Open this link in <strong>Safari</strong> on iPhone and tap the{" "}
                  <strong>Share</strong> button (
                  <Share className="w-3.5 h-3.5 inline text-blue-600" />).
                </li>
                <li>
                  Scroll down and tap <strong>“Add to Home Screen”</strong> →{" "}
                  <strong>Add</strong>.
                </li>
                <li>
                  Open the <strong>Sankranti 2027</strong> icon from your iPhone Home Screen and
                  tap <strong>Allow Notifications</strong> — iOS 16.4+ sends real lock-screen push
                  alerts directly!
                </li>
              </ol>
              <div className="pt-1 flex items-center gap-1.5 text-[10px] font-bold text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>No App Store needed • Real iOS push notifications (iOS 16.4+)</span>
              </div>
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
