import React, { useState } from "react";
import {
  AlertTriangle,
  Bell,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  ExternalLink,
  Eye,
  Loader2,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
} from "lucide-react";
import { api, getGoogleMapsUrl, resolveMediaUrl } from "../lib/api";
import UploadCountdownCard from "./UploadCountdownCard";
import VisitTrafficCheckModal from "./VisitTrafficCheckModal";

const HOME_PREVIEW_COUNT = 4;

function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(":")) return "";
  const [hStr, mStr] = hhmm.split(":");
  let h = parseInt(hStr, 10);
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

function getRemainingLabel(expiresAtIso) {
  if (!expiresAtIso) return null;
  const diffMs = new Date(expiresAtIso).getTime() - Date.now();
  if (Number.isNaN(diffMs) || diffMs <= 0) return "Ending soon";
  const mins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs > 0) return `${hrs}h ${remMins}m left`;
  return `${remMins}m left`;
}

function SpotCard({ spot, badgeDistanceLabel, checkingVisitId, onVisitClick }) {
  const remaining = getRemainingLabel(spot.expires_at);
  const isChecking = checkingVisitId === spot.id;

  return (
    <article className="bg-white rounded-2xl border border-[#DCE8DA] shadow-sm overflow-hidden">
      <div className="relative h-44 bg-[#EBF3E9]">
        <img
          src={resolveMediaUrl(spot.photo_url)}
          alt={spot.village_name}
          loading="lazy"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/20" />

        <div className="absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold backdrop-blur-md bg-orange-500/95 text-white">
            <Camera className="w-3 h-3" />
            <span>Original Camera Photo</span>
          </span>

          {spot.distance_km != null && (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white/95 text-[#1F6E3C] shadow-sm">
              {spot.distance_km} km {badgeDistanceLabel || "away"}
            </span>
          )}
        </div>

        <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
          <h3 className="font-telugu font-extrabold text-base text-white drop-shadow">
            {spot.village_name}
          </h3>
          {spot.start_time && (
            <span className="px-2 py-0.5 rounded-lg bg-black/65 backdrop-blur-sm text-amber-200 text-[10px] font-bold flex items-center gap-1 shrink-0">
              <Clock className="w-3 h-3" />
              {formatTime12h(spot.start_time)}
            </span>
          )}
        </div>
      </div>

      <div className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-semibold text-slate-700 truncate">
              {spot.source_note || "Camera Verified Upload"}
            </p>
            <p className="text-[11px] text-slate-500 flex items-center gap-1 font-mono">
              <MapPin className="w-3 h-3 text-[#1F6E3C] shrink-0" />
              <span>
                {spot.latitude.toFixed(4)}, {spot.longitude.toFixed(4)}
              </span>
              {spot.gps_accuracy_meters != null && (
                <span className="text-[10px] text-emerald-700 font-sans font-bold ml-1">
                  (±{Math.round(spot.gps_accuracy_meters)}m)
                </span>
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={isChecking}
            onClick={() => onVisitClick(spot)}
            className="btn-green px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-75"
          >
            {isChecking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Navigation className="w-3.5 h-3.5" />
            )}
            <span className="font-telugu">{isChecking ? "Checking..." : "Visit"}</span>
            {!isChecking && <ExternalLink className="w-3 h-3 opacity-80" />}
          </button>
        </div>

        {remaining && (
          <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
            <span className="flex items-center gap-1 font-telugu">
              <Timer className="w-3.5 h-3.5 text-orange-600" />
              <span>ఈవెంట్ తర్వాత ఆటో-రిమూవ్ (2 hrs)</span>
            </span>
            <span className="font-bold text-orange-700">{remaining}</span>
          </div>
        )}
      </div>
    </article>
  );
}

function GuidelinesSection() {
  return (
    <section className="pt-2 space-y-3.5">
      {/* Visitor Instructions Card */}
      <div className="bg-white rounded-2xl border border-[#CFE4CC] p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2 border-b border-[#EAF2E8] pb-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#E8F5E9] text-[#1F6E3C] flex items-center justify-center shrink-0">
            <Eye className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-telugu font-extrabold text-sm text-[#144322]">
              సందర్శకులకు ముఖ్య సూచనలు
            </h3>
            <p className="text-[11px] font-bold text-slate-500">
              Important Instructions for Visitors
            </p>
          </div>
        </div>

        <ul className="space-y-2.5 text-xs leading-relaxed">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#1F6E3C] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-telugu font-semibold text-slate-800">
                ఫోటో &amp; అడ్రస్ అసలైనదా లేక డూప్లికేట్‌దా అని సరిగ్గా గమనించండి.
              </p>
              <p className="text-[11px] text-slate-500">
                Always verify the uploaded camera image and exact village location carefully before traveling to ensure it is original and not duplicate.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-2">
            <Clock className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-telugu font-semibold text-slate-800">
                ప్రారంభ సమయం (Start Time) &amp; ఆటో-రిమూవ్ టైమర్ చూసుకుని బయలుదేరండి.
              </p>
              <p className="text-[11px] text-slate-500">
                Uploaded events automatically disappear after 2 hours so your travel time is never wasted going to a completed spot.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-2">
            <Compass className="w-4 h-4 text-[#1F6E3C] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-telugu font-semibold text-slate-800">
                మీ గ్రామం పేరుతో సెర్చ్ చేసి దగ్గరలోని గ్రామాలు &amp; దూరం (km) తెలుసుకోండి.
              </p>
              <p className="text-[11px] text-slate-500">
                Use the Village Search bar above to see nearby uploaded villages sorted by exact distance and tap “Visit” for Google Maps directions.
              </p>
            </div>
          </li>
        </ul>
      </div>

      {/* Uploader Anti-Fake Instructions Card */}
      <div className="bg-[#FFF9F2] rounded-2xl border border-orange-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center gap-2 border-b border-orange-200/70 pb-2.5">
          <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-telugu font-extrabold text-sm text-orange-900">
              అప్‌లోడ్ చేసే వారికి ముఖ్య సూచనలు
            </h3>
            <p className="text-[11px] font-bold text-orange-700/80">
              Strict Rules for Uploading Locations (No Fake Info!)
            </p>
          </div>
        </div>

        <ul className="space-y-2.5 text-xs leading-relaxed">
          <li className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-telugu font-semibold text-slate-800">
                దయచేసి నకిలీ సమాచారం లేదా పాత ఫోటోలు అప్‌లోడ్ చేయవద్దు!
              </p>
              <p className="text-[11px] text-slate-600">
                Many people travel from far places just to enjoy our Sankranti 2027 vibes. Fake details waste their time &amp; bring bad feedback to our community page.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-2">
            <MapPin className="w-4 h-4 text-[#1F6E3C] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-telugu font-semibold text-slate-800">
                రికార్డింగ్ డాన్స్ జరిగే ఖచ్చితమైన ప్రదేశంలోనే కెమెరా ఫోటో &amp; GPS తీసుకోండి.
              </p>
              <p className="text-[11px] text-slate-600">
                Always stand at the real venue so Exact GPS fetches the right pin and visitors clearly identify the place from your camera photo.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-2">
            <Timer className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-telugu font-semibold text-slate-800">
                సరైన ప్రారంభ సమయం (Start Time) ఇవ్వండి — 2 గంటల్లో ఆటోమేటిక్‌గా తొలగించబడుతుంది.
              </p>
              <p className="text-[11px] text-slate-600">
                Enter the accurate Start Time — every uploaded listing automatically removes itself after 2 hours so visitors never visit an empty ground.
              </p>
            </div>
          </li>
        </ul>
      </div>

      {/* Diginovas IT Solutions Clickable Banner Image Link */}
      <a
        href="https://diginovas.in"
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-2xl overflow-hidden shadow-md active:scale-[0.99] transition"
        aria-label="Diginovas IT Solutions — diginovas.in"
      >
        <img
          src="/images/diginovas-banner.jpg"
          alt="Diginovas — Web, Mobile Apps & IT Solutions (diginovas.in)"
          loading="lazy"
          className="w-full h-auto block"
        />
      </a>
    </section>
  );
}

export default function VisitView({
  spots,
  loading,
  uploadOpen,
  remainingSeconds,
  notifEnabled,
  onEnableNotifications,
  onOpenUpload,
  onNotify,
}) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState(null);
  const [showAll, setShowAll] = useState(false);
  const [checkingVisitId, setCheckingVisitId] = useState(null);
  const [trafficWarning, setTrafficWarning] = useState(null); // { spot, alerts, radiusMeters }

  async function handleVisitLocation(spot) {
    setCheckingVisitId(spot.id);
    try {
      const check = await api.checkTrafficNear(spot.latitude, spot.longitude, 300);
      if (check.has_traffic_alert && check.alerts.length > 0) {
        // Show 300m Traffic Alert Warning modal with playable 20s video before navigating!
        setTrafficWarning({
          spot,
          alerts: check.alerts,
          radiusMeters: check.radius_meters || 300,
        });
        return;
      }
      onNotify?.(
        "✅ 300m లోపల ట్రాఫిక్ అలర్ట్ లేదు — Road Clear! Opening Google Maps...",
        "success"
      );
      window.open(getGoogleMapsUrl(spot.latitude, spot.longitude), "_blank", "noopener,noreferrer");
    } catch {
      // Fallback safely to Google Maps if traffic check fails temporarily
      window.open(getGoogleMapsUrl(spot.latitude, spot.longitude), "_blank", "noopener,noreferrer");
    } finally {
      setCheckingVisitId(null);
    }
  }

  async function runVillageSearch(term) {
    const clean = term.trim();
    if (!clean) {
      setSearchResult(null);
      return;
    }
    setSearching(true);
    try {
      const res = await api.searchByVillage(clean);
      setSearchResult(res);
    } catch {
      setSearchResult({ query: clean, anchor_village: null, matched: [], nearby: [] });
    } finally {
      setSearching(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    runVillageSearch(query);
  }

  function clearSearch() {
    setQuery("");
    setSearchResult(null);
  }

  const visibleSpots = showAll ? spots : spots.slice(0, HOME_PREVIEW_COUNT);
  const hasMore = spots.length > HOME_PREVIEW_COUNT;

  return (
    <div className="flex-1 flex flex-col">
      {/* Directly Below Navbar: Active Upload Button (after Jan 14 11AM) OR Live Countdown Timer */}
      <div className="px-3.5 pt-3.5 pb-3 bg-white border-b border-[#DCE8DA] space-y-3">
        {uploadOpen ? (
          <button
            type="button"
            onClick={onOpenUpload}
            className="btn-sankranti w-full py-3.5 px-4 rounded-2xl flex items-center justify-center gap-2.5 text-sm font-extrabold"
          >
            <Camera className="w-5 h-5" />
            <span>Upload Location</span>
            <span className="font-telugu font-semibold text-orange-100 text-xs">
              • లొకేషన్ అప్‌లోడ్ చేయండి
            </span>
          </button>
        ) : (
          <UploadCountdownCard
            remainingSeconds={remainingSeconds}
            compact
            notifEnabled={notifEnabled}
            onEnableNotifications={onEnableNotifications}
          />
        )}

        {/* Village Search Input + Search Button */}
        <form onSubmit={handleFormSubmit}>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  const v = e.target.value;
                  setQuery(v);
                  if (!v.trim()) setSearchResult(null);
                }}
                placeholder="Search by village name..."
                className="w-full rounded-xl bg-[#F2F7F1] border border-[#CFE0CC] pl-9 pr-8 py-2.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1F6E3C] transition font-telugu"
              />
              {query && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={searching}
              className="btn-green px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shrink-0"
            >
              {searching ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              <span>Search</span>
            </button>
          </div>
        </form>
      </div>

      {/* Results Area */}
      <div className="flex-1 p-3.5 space-y-4">
        {loading ? (
          <div className="py-12 flex flex-col items-center gap-2 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#1F6E3C]" />
            <span className="text-xs font-semibold">Loading live 2027 uploads...</span>
          </div>
        ) : searchResult ? (
          /* SEARCH ACTIVE */
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-600">
                Search results for{" "}
                <span className="text-[#1F6E3C]">“{searchResult.query}”</span>
              </p>
              <button
                type="button"
                onClick={clearSearch}
                className="text-xs font-bold text-orange-600 underline"
              >
                Back to Home
              </button>
            </div>

            {searchResult.matched.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#DCE8DA] p-6 text-center space-y-3">
                <p className="font-telugu font-bold text-sm text-slate-800">
                  “{searchResult.query}” గ్రామం ఇంకా అప్‌లోడ్ కాలేదు
                </p>
                <p className="text-xs text-slate-500">
                  {uploadOpen
                    ? "No active upload found for this village yet. Be the first to upload it!"
                    : "Real uploads automatically open on Jan 14, 2027 at 11:00 AM IST."}
                </p>
                {uploadOpen && (
                  <button
                    type="button"
                    onClick={onOpenUpload}
                    className="btn-sankranti px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Upload This Village</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-2.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#1F6E3C] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Matched Village ({searchResult.matched.length})</span>
                  </h2>
                  {searchResult.matched.map((spot) => (
                    <SpotCard
                      key={spot.id}
                      spot={spot}
                      badgeDistanceLabel="match"
                      checkingVisitId={checkingVisitId}
                      onVisitClick={handleVisitLocation}
                    />
                  ))}
                </div>

                {searchResult.nearby.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-orange-600 flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5" />
                        <span>Nearby Villages ({searchResult.nearby.length})</span>
                      </h2>
                      <span className="text-[11px] font-telugu text-slate-500">
                        దగ్గరలోని గ్రామాలు
                      </span>
                    </div>
                    {searchResult.nearby.map((spot) => (
                      <SpotCard
                        key={spot.id}
                        spot={spot}
                        badgeDistanceLabel="nearby"
                        checkingVisitId={checkingVisitId}
                        onVisitClick={handleVisitLocation}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        ) : spots.length === 0 ? (
          /* ZERO FAKE DATA EMPTY STATE WITH SANKRANTI VIBES BANNER */
          <div className="bg-white rounded-2xl border border-[#DCE8DA] shadow-sm overflow-hidden">
            <div className="relative h-40">
              <img
                src="/images/vibe-stage.jpg"
                alt="Sankranti 2027 Vibes"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#12371B]/95 via-[#12371B]/45 to-transparent" />
              <div className="absolute top-2.5 left-2.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400 text-[#143D1D] text-[10px] font-extrabold">
                  <Sparkles className="w-3 h-3" />
                  <span>100% Real Data Only • No Fake Entries</span>
                </span>
              </div>
              <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
                <h2 className="font-telugu font-extrabold text-base">
                  {uploadOpen
                    ? "ఇంకా లైవ్ అప్‌లోడ్స్ రాలేదు — మొదటి లొకేషన్ మీరు అప్‌లోడ్ చేయండి!"
                    : "సంక్రాంతి 2027 లైవ్ అప్‌లోడ్స్ జనవరి 14 ఉదయం 11:00 గంటలకు ప్రారంభం!"}
                </h2>
              </div>
            </div>

            <div className="p-4 space-y-3 text-center">
              <p className="text-xs text-slate-600 leading-relaxed">
                {uploadOpen
                  ? "All fake data has been removed. Only real, camera-captured 2027 recording dance locations appear here."
                  : "All fake placeholder data has been removed. Real user camera uploads will unlock automatically at 11:00 AM IST on Jan 14, 2027."}
              </p>

              {uploadOpen ? (
                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="btn-sankranti w-full py-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  <span className="font-telugu">మొదటి లొకేషన్ అప్‌లోడ్ చేయండి (Upload Now)</span>
                </button>
              ) : (
                !notifEnabled &&
                onEnableNotifications && (
                  <button
                    type="button"
                    onClick={onEnableNotifications}
                    className="btn-sankranti w-full py-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2"
                  >
                    <Bell className="w-4 h-4" />
                    <span className="font-telugu">
                      అప్‌లోడ్ రాగానే నోటిఫికేషన్ పొందండి (Allow Notifications)
                    </span>
                  </button>
                )
              )}
            </div>
          </div>
        ) : (
          /* HOME PAGE: Show 4 Live Uploads + View All Button */
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-extrabold text-sm text-slate-900">
                  {showAll
                    ? `All Live Recording Dances (${spots.length})`
                    : `Live Recording Dances (${visibleSpots.length} of ${spots.length})`}
                </h2>
                <p className="font-telugu text-[11px] text-slate-500">
                  అసలైన 2027 సంక్రాంతి కెమెరా అప్‌లోడ్స్
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#E9F4E7] text-[#1F6E3C] border border-[#CFE4CC]">
                Live 2027
              </span>
            </div>

            {visibleSpots.map((spot) => (
              <SpotCard
                key={spot.id}
                spot={spot}
                checkingVisitId={checkingVisitId}
                onVisitClick={handleVisitLocation}
              />
            ))}

            {hasMore && (
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="w-full py-3.5 px-4 rounded-2xl bg-white hover:bg-[#F2F7F1] border-2 border-[#1F6E3C] text-[#1F6E3C] text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition"
              >
                {showAll ? (
                  <>
                    <ChevronUp className="w-4 h-4" />
                    <span>Show Less • తక్కువగా చూపించు</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    <span className="font-telugu">
                      View All ({spots.length}) • అన్నీ చూడండి
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* Telugu + English Visitor & Uploader Guidelines + Diginovas Banner */}
        <GuidelinesSection />
      </div>

      {/* 300-Meter Traffic Alert Verification Popup when tapping Visit */}
      <VisitTrafficCheckModal
        spot={trafficWarning?.spot}
        alerts={trafficWarning?.alerts}
        radiusMeters={trafficWarning?.radiusMeters}
        onClose={() => setTrafficWarning(null)}
      />
    </div>
  );
}
