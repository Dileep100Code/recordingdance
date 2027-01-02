import React from "react";
import {
  AlertTriangle,
  Bell,
  BellRing,
  Camera,
  CheckCircle2,
  Download,
  MapPin,
  Settings,
  X,
} from "lucide-react";
import { openNativeNotificationSettings } from "../lib/notifications";

export default function InAppNotificationDrawer({
  open,
  notifications,
  permState,
  isNativeApp,
  onAllowPush,
  onOpenDownload,
  onSelectNotification,
  onClearAll,
  onClose,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="bg-white rounded-3xl w-full max-w-[404px] max-h-[84dvh] flex flex-col overflow-hidden shadow-2xl border border-[#CFE4CC]">
        {/* Header */}
        <div className="bg-[#1F5E2E] text-white px-4 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BellRing className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-extrabold text-sm leading-tight">
                {isNativeApp ? "Sankranti 2027 Notifications" : "In-App Notifications"}
              </h3>
              <p className="font-telugu text-[10px] text-emerald-100">
                లైవ్ అప్‌లోడ్ &amp; ట్రాఫిక్ అలర్ట్స్
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-[11px] font-bold text-amber-200 hover:underline"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status / Action Strip */}
        <div className="p-3 bg-[#F4F8F3] border-b border-[#DCE8DA] space-y-2">
          {permState === "granted" ? (
            <div className="flex items-center gap-2 text-xs font-bold text-[#1F6E3C]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Mobile &amp; In-App Notifications are ON</span>
            </div>
          ) : isNativeApp ? (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-700 font-telugu leading-snug">
                {permState === "denied"
                  ? "ఆండ్రాయిడ్ సెట్టింగ్స్‌లో నోటిఫికేషన్ ఆన్ చేస్తే కొత్త అప్‌లోడ్స్ వెంటనే మొబైల్‌కు వస్తాయి:"
                  : "కొత్త రికార్డింగ్ డాన్స్ & ట్రాఫిక్ అలర్ట్స్ కోసం నోటిఫికేషన్ పర్మిషన్ Allow చేయండి:"}
              </p>
              <div className="flex gap-2">
                {permState === "denied" ? (
                  <button
                    type="button"
                    onClick={() => openNativeNotificationSettings()}
                    className="btn-sankranti flex-1 py-2.5 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Open App Notification Settings</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onAllowPush}
                    className="btn-sankranti flex-1 py-2.5 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Allow Mobile Notifications</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-700 font-telugu leading-snug">
                {permState === "denied"
                  ? "Chrome నోటిఫికేషన్ బ్లాక్ చేసింది — డైరెక్ట్ మొబైల్ నోటిఫికేషన్స్ కోసం Android App (.apk) డౌన్‌లోడ్ చేసుకోండి!"
                  : "కొత్త అప్‌లోడ్స్ & ట్రాఫిక్ అలర్ట్స్ కోసం నోటిఫికేషన్స్ ఆన్ చేయండి లేదా Android App డౌన్‌లోడ్ చేయండి:"}
              </p>
              <div className="flex gap-2">
                {permState !== "denied" && (
                  <button
                    type="button"
                    onClick={onAllowPush}
                    className="btn-sankranti flex-1 py-2 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Allow Alerts</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDownload();
                  }}
                  className="btn-green flex-1 py-2 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download App (.apk)</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {notifications.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <Bell className="w-8 h-8 mx-auto text-slate-300" />
              <p className="font-telugu font-bold text-xs text-slate-700">
                ఇంకా కొత్త నోటిఫికేషన్స్ లేవు
              </p>
              <p className="text-[11px] text-slate-500">
                New recording dance uploads &amp; 7 km traffic alerts will show up right here
                automatically!
              </p>
            </div>
          ) : (
            notifications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNotification(item);
                  onClose();
                }}
                className="w-full text-left rounded-2xl bg-white hover:bg-[#F7FBF6] border border-[#DCE8DA] p-3 flex items-start gap-3 transition shadow-sm"
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    item.kind === "traffic"
                      ? "bg-rose-100 text-rose-600"
                      : "bg-orange-100 text-orange-600"
                  }`}
                >
                  {item.kind === "traffic" ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-telugu font-extrabold text-xs text-slate-900 truncate">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-slate-600 font-telugu line-clamp-2">
                    {item.body}
                  </p>
                  <p className="text-[10px] text-slate-400 flex items-center gap-1 pt-0.5">
                    <MapPin className="w-3 h-3" />
                    <span>Tap to open • {item.timeLabel}</span>
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
