import React from "react";
import { Bell, CalendarClock, Lock, Sparkles } from "lucide-react";

function splitCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return {
    days: String(days).padStart(2, "0"),
    hours: String(hours).padStart(2, "0"),
    minutes: String(minutes).padStart(2, "0"),
    seconds: String(seconds).padStart(2, "0"),
  };
}

export default function UploadCountdownCard({
  remainingSeconds,
  compact = false,
  notifEnabled = false,
  onEnableNotifications,
}) {
  const { days, hours, minutes, seconds } = splitCountdown(remainingSeconds);

  const tiles = [
    { val: days, label: "Days", te: "రోజులు" },
    { val: hours, label: "Hrs", te: "గంటలు" },
    { val: minutes, label: "Min", te: "నిమి" },
    { val: seconds, label: "Sec", te: "సెక" },
  ];

  if (compact) {
    return (
      <div className="rounded-2xl bg-gradient-to-br from-[#164A23] via-[#1F6E3C] to-[#143D1D] text-white p-3.5 shadow-md border border-emerald-400/25 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-amber-300 text-[11px] font-extrabold uppercase tracking-wide">
            <CalendarClock className="w-4 h-4 shrink-0" />
            <span>Uploads Open Automatically</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#143D1D] text-[10px] font-extrabold">
            Jan 14 • 11:00 AM
          </span>
        </div>

        <p className="font-telugu text-[11px] text-emerald-100 leading-snug">
          జనవరి 14, 2027 ఉదయం 11:00 గంటలకు అప్‌లోడ్స్ ఆటోమేటిక్‌గా ఓపెన్ అవుతాయి
        </p>

        <div className="grid grid-cols-4 gap-2">
          {tiles.map((t) => (
            <div
              key={t.label}
              className="rounded-xl bg-black/25 border border-white/15 py-2 text-center"
            >
              <p className="font-mono font-extrabold text-lg text-amber-300 leading-none">
                {t.val}
              </p>
              <p className="text-[9px] font-bold text-emerald-100/90 mt-1 uppercase">
                {t.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-4 flex flex-col justify-center">
      <div className="bg-white rounded-3xl border-2 border-[#CFE4CC] shadow-md overflow-hidden">
        <div className="bg-gradient-to-br from-[#164A23] via-[#1F6E3C] to-[#143D1D] text-white p-6 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center">
            <Lock className="w-7 h-7 text-amber-300" />
          </div>

          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400 text-[#143D1D] text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Bhogi • Jan 14, 2027 • 11:00 AM IST</span>
            </span>
            <h2 className="font-telugu font-extrabold text-lg text-white pt-1">
              అప్‌లోడ్స్ త్వరలో ప్రారంభమవుతాయి!
            </h2>
            <p className="text-xs text-emerald-100/90">
              Uploads will unlock automatically at 11:00 AM IST on Jan 14, 2027
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-2">
            {tiles.map((t) => (
              <div
                key={t.label}
                className="rounded-2xl bg-black/30 border border-white/15 py-3 text-center"
              >
                <p className="font-mono font-extrabold text-2xl text-amber-300 leading-none">
                  {t.val}
                </p>
                <p className="text-[10px] font-bold text-white/85 mt-1">{t.label}</p>
                <p className="font-telugu text-[9px] text-emerald-200/80">{t.te}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5 space-y-3.5 text-center">
          <p className="font-telugu text-xs text-slate-700 leading-relaxed">
            నకిలీ సమాచారం లేకుండా అసలైన 2027 సంక్రాంతి రికార్డింగ్ డాన్స్ లొకేషన్ల కోసం{" "}
            <strong className="text-[#1F6E3C]">జనవరి 14 ఉదయం 11:00 గంటలకు</strong> ఈ టైమర్
            పూర్తయిన వెంటనే అప్‌లోడ్ ఆప్షన్ ఆటోమేటిక్‌గా ఓపెన్ అవుతుంది.
          </p>

          {!notifEnabled && onEnableNotifications && (
            <button
              type="button"
              onClick={onEnableNotifications}
              className="btn-sankranti w-full py-3 rounded-2xl text-xs font-extrabold flex items-center justify-center gap-2"
            >
              <Bell className="w-4 h-4" />
              <span className="font-telugu">
                అప్‌లోడ్ రాగానే నోటిఫికేషన్ పొందండి (Notify Me)
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
