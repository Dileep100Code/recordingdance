import React from "react";
import { AlertTriangle, ExternalLink, MapPin, Navigation, Timer, Video, X } from "lucide-react";
import { getGoogleMapsUrl, resolveMediaUrl } from "../lib/api";

function formatKmDistance(alert) {
  if (alert.distance_km != null) return `${alert.distance_km.toFixed(1)} km`;
  if (alert.distance_meters != null) return `${(alert.distance_meters / 1000).toFixed(1)} km`;
  return "Nearby";
}

export default function VisitTrafficCheckModal({ spot, alerts, radiusKm = 7, onClose }) {
  if (!spot || !alerts || alerts.length === 0) return null;

  const mapsUrl = getGoogleMapsUrl(spot.latitude, spot.longitude);
  const nearestKm = formatKmDistance(alerts[0]);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
      <div className="bg-white rounded-3xl w-full max-w-[410px] max-h-[88dvh] overflow-y-auto shadow-2xl border-2 border-rose-300">
        {/* Urgent Warning Header */}
        <div className="bg-gradient-to-r from-rose-600 to-orange-600 text-white p-4 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-200" />
            </div>
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                Traffic Alert at {nearestKm} (Within {radiusKm} km)
              </p>
              <h3 className="font-telugu font-extrabold text-base leading-snug">
                {nearestKm} దూరంలో ట్రాఫిక్ అలర్ట్ ఉంది!
              </h3>
              <p className="text-[11px] text-rose-100 mt-0.5 truncate">
                Near: {spot.village_name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 text-white flex items-center justify-center shrink-0"
            aria-label="Close traffic alert"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Playable 20-Second Traffic Alert Videos with Exact KM Report */}
        <div className="p-4 space-y-3">
          <p className="font-telugu text-xs text-slate-700 leading-relaxed">
            మీరు వెళ్ళాలనుకుంటున్న లొకేషన్‌కు <strong>{nearestKm} దూరంలో</strong> ({radiusKm} km
            పరిధిలో) ట్రాఫిక్ జామ్ ఉంది. క్రింద ఉన్న <strong>ట్రాఫిక్ అలర్ట్ వీడియో</strong> చూసి
            నిర్ణయించుకోండి:
          </p>

          {alerts.map((al) => {
            const kmText = formatKmDistance(al);
            return (
              <div
                key={al.id}
                className="rounded-2xl border border-rose-200 bg-rose-50/50 overflow-hidden"
              >
                <div className="px-3 py-2 bg-rose-100/80 border-b border-rose-200 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold text-rose-800 flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5" />
                    <span>Traffic Alert Video • ట్రాఫిక్ వీడియో</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {kmText} away
                  </span>
                </div>

                <div className="bg-black">
                  <video
                    src={resolveMediaUrl(al.video_url)}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-[220px] object-contain"
                  />
                </div>

                <div className="p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        al.severity === "HEAVY"
                          ? "bg-rose-600 text-white"
                          : "bg-amber-400 text-slate-900"
                      }`}
                    >
                      {al.severity === "HEAVY" ? "Heavy Traffic • భారీ జామ్" : "Slow Traffic"}
                    </span>
                    <span className="text-[11px] font-bold text-slate-700 font-telugu">
                      {kmText} దూరంలో ఉంది
                    </span>
                  </div>

                  <p className="font-telugu font-bold text-xs text-slate-900">
                    {al.location_label}
                  </p>
                  <p className="text-[10px] text-slate-500 flex items-center gap-1">
                    <Timer className="w-3 h-3" />
                    <span>
                      {al.duration_seconds}s live traffic video • Auto-removes in 2 hrs
                    </span>
                  </p>
                </div>
              </div>
            );
          })}

          {/* Decision Buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold font-telugu"
            >
              వెనక్కి (Cancel)
            </button>

            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="btn-sankranti py-3 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span className="font-telugu">అయినా వెళ్ళండి</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
