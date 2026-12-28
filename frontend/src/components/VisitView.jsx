import React, { useState } from "react";
import {
  Camera,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { api, getGoogleMapsUrl, resolveMediaUrl } from "../lib/api";

const QUICK_VILLAGES = [
  "Bhimavaram",
  "Amalapuram",
  "Kothapeta",
  "Palakollu",
  "Razole",
  "Tanuku",
];

function SpotCard({ spot, badgeDistanceLabel }) {
  const isUpload = spot.source_type === "user_upload";

  return (
    <article className="bg-white rounded-2xl border border-[#DCE8DA] shadow-sm overflow-hidden">
      <div className="relative h-40 bg-[#EBF3E9]">
        <img
          src={resolveMediaUrl(spot.photo_url)}
          alt={spot.village_name}
          loading="lazy"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/15" />

        {/* Top Badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold backdrop-blur-md ${
              isUpload
                ? "bg-orange-500/95 text-white"
                : "bg-[#1F6E3C]/90 text-white"
            }`}
          >
            {isUpload ? (
              <>
                <Camera className="w-3 h-3" />
                <span>Camera Upload</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3" />
                <span>2027 Sankranti Vibes</span>
              </>
            )}
          </span>

          {spot.distance_km != null && (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white/95 text-[#1F6E3C] shadow-sm">
              {spot.distance_km} km {badgeDistanceLabel || "away"}
            </span>
          )}
        </div>

        {/* Bottom Overlay Village Name */}
        <div className="absolute bottom-2.5 left-3 right-3">
          <h3 className="font-telugu font-extrabold text-base text-white drop-shadow">
            {spot.village_name}
          </h3>
        </div>
      </div>

      <div className="p-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-semibold text-slate-700 truncate">
            {spot.district || spot.source_note}
          </p>
          <p className="text-[11px] text-slate-500 flex items-center gap-1 font-mono">
            <MapPin className="w-3 h-3 text-[#1F6E3C] shrink-0" />
            <span>
              {spot.latitude.toFixed(4)}, {spot.longitude.toFixed(4)}
            </span>
          </p>
        </div>

        <a
          href={getGoogleMapsUrl(spot.latitude, spot.longitude)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-green px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0"
        >
          <Navigation className="w-3.5 h-3.5" />
          <span className="font-telugu">Visit</span>
          <ExternalLink className="w-3 h-3 opacity-80" />
        </a>
      </div>
    </article>
  );
}

export default function VisitView({ spots, loading, onOpenUpload }) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState(null);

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

  function handleQuickVillage(name) {
    setQuery(name);
    runVillageSearch(name);
  }

  function clearSearch() {
    setQuery("");
    setSearchResult(null);
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* Directly Below Navbar: Clear Upload Location Action + Village Search */}
      <div className="px-3.5 pt-3.5 pb-3 bg-white border-b border-[#DCE8DA] space-y-3">
        {/* Big Clear Upload Location Button */}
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

        {/* Below Upload Location Button: Village Search Input + Search Button */}
        <form onSubmit={handleFormSubmit} className="space-y-2">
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
                placeholder="Search by village (e.g. Bhimavaram)..."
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

          {/* Quick Village Chips for Instant Mobile Tap */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_VILLAGES.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => handleQuickVillage(v)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition ${
                  searchResult?.query?.toLowerCase() === v.toLowerCase()
                    ? "bg-[#1F6E3C] text-white border-[#1F6E3C]"
                    : "bg-[#F4F8F3] text-[#1F6E3C] border-[#D5E6D3] hover:bg-[#E7F2E5]"
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </form>
      </div>

      {/* Results Area (NO Big Map — Clean Easy-to-Read Mobile List) */}
      <div className="flex-1 p-3.5 space-y-4">
        {loading ? (
          <div className="py-16 flex flex-col items-center gap-2 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#1F6E3C]" />
            <span className="text-xs font-semibold">Loading 2027 recording dances...</span>
          </div>
        ) : searchResult ? (
          /* SEARCH ACTIVE: Matched Village + Nearby Villages */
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
                Show All ({spots.length})
              </button>
            </div>

            {searchResult.matched.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#DCE8DA] p-6 text-center space-y-3">
                <p className="font-telugu font-bold text-sm text-slate-800">
                  “{searchResult.query}” గ్రామం ఇంకా అప్‌లోడ్ కాలేదు
                </p>
                <p className="text-xs text-slate-500">
                  No spot found for this village yet. Be the first to upload it!
                </p>
                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="btn-sankranti px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Camera className="w-4 h-4" />
                  <span>Upload This Village</span>
                </button>
              </div>
            ) : (
              <>
                {/* 1. Matched Village(s) */}
                <div className="space-y-2.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#1F6E3C] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Matched Village ({searchResult.matched.length})</span>
                  </h2>
                  {searchResult.matched.map((spot) => (
                    <SpotCard key={spot.id} spot={spot} badgeDistanceLabel="match" />
                  ))}
                </div>

                {/* 2. Nearby Villages */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-orange-600 flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5" />
                      <span>
                        Nearby Villages ({searchResult.nearby.length})
                      </span>
                    </h2>
                    <span className="text-[11px] font-telugu text-slate-500">
                      దగ్గరలోని గ్రామాలు
                    </span>
                  </div>

                  {searchResult.nearby.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-white rounded-xl border border-[#DCE8DA] p-4">
                      No other villages listed within 65 km.
                    </p>
                  ) : (
                    searchResult.nearby.map((spot) => (
                      <SpotCard
                        key={spot.id}
                        spot={spot}
                        badgeDistanceLabel="nearby"
                      />
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          /* DEFAULT: Total Recording Dances List */
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-extrabold text-sm text-slate-900">
                  Total Recording Dances ({spots.length})
                </h2>
                <p className="font-telugu text-[11px] text-slate-500">
                  అన్ని 2027 సంక్రాంతి రికార్డింగ్ డాన్స్ గ్రామాలు
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#E9F4E7] text-[#1F6E3C] border border-[#CFE4CC]">
                2027 List
              </span>
            </div>

            {spots.map((spot) => (
              <SpotCard key={spot.id} spot={spot} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
