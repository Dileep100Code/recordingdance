import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Crosshair,
  ExternalLink,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  RefreshCw,
  Square,
  SwitchCamera,
  Timer,
  Upload,
  Video,
  X,
} from "lucide-react";
import { api, getGoogleMapsUrl, resolveMediaUrl } from "../lib/api";
import { formatBilingualVillage } from "../lib/telugu";

const MAX_VIDEO_SECONDS = 20;

function pickSupportedRecorderMime() {
  if (typeof window === "undefined" || typeof window.MediaRecorder !== "function") {
    return "";
  }
  const candidates = [
    "video/webm;codecs=vp8",
    "video/webm",
    "video/mp4;codecs=avc1",
    "video/mp4",
  ];
  for (const m of candidates) {
    if (window.MediaRecorder.isTypeSupported?.(m)) return m;
  }
  return "";
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read recorded video."));
    reader.readAsDataURL(blob);
  });
}

export default function TrafficAlertView({
  alerts,
  loading,
  onAlertCreated,
  onNotify,
}) {
  const [showForm, setShowForm] = useState(false);

  // Near-me 300m check state
  const [checkingNearMe, setCheckingNearMe] = useState(false);
  const [nearMeResult, setNearMeResult] = useState(null);

  // Traffic form state
  const [locationLabel, setLocationLabel] = useState("");
  const [severity, setSeverity] = useState("HEAVY");
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState("");
  const [currentLocation, setCurrentLocation] = useState(null);

  // Full-screen 20s video camera recorder state
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const elapsedRef = useRef(0);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [streamVersion, setStreamVersion] = useState(0);
  const [facingMode, setFacingMode] = useState("environment");
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Pending video preview inside modal (before Wrong X / Right Check)
  const [pendingBlob, setPendingBlob] = useState(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState("");
  const [pendingDuration, setPendingDuration] = useState(0);
  const [pendingMime, setPendingMime] = useState("video/webm");

  // Confirmed video attached to submit form
  const [confirmedBlob, setConfirmedBlob] = useState(null);
  const [confirmedPreviewUrl, setConfirmedPreviewUrl] = useState("");
  const [confirmedDuration, setConfirmedDuration] = useState(0);
  const [confirmedMime, setConfirmedMime] = useState("video/webm");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const bilingualPreview = formatBilingualVillage(locationLabel);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopCameraStream = useCallback(() => {
    stopTimer();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsRecording(false);
  }, [stopTimer]);

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
      if (confirmedPreviewUrl) URL.revokeObjectURL(confirmedPreviewUrl);
    };
  }, [stopCameraStream]);

  // Bind MediaStream to <video> reliably
  useEffect(() => {
    if (!cameraModalOpen || pendingPreviewUrl) return;
    const el = videoRef.current;
    const stream = streamRef.current;
    if (!el || !stream) return;

    el.muted = true;
    el.playsInline = true;
    el.setAttribute("playsinline", "true");
    el.setAttribute("webkit-playsinline", "true");
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.play().catch(() => {});
  }, [cameraModalOpen, pendingPreviewUrl, streamVersion]);

  async function openVideoCamera(requestedFacing = facingMode) {
    setCameraError("");
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingPreviewUrl("");
    setPendingBlob(null);
    setElapsedSeconds(0);
    elapsedRef.current = 0;
    setCameraLoading(true);
    stopCameraStream();

    if (
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof window.MediaRecorder !== "function"
    ) {
      setCameraLoading(false);
      setCameraError(
        "Live camera video recording requires HTTPS on a modern mobile browser. Gallery upload is disabled."
      );
      return;
    }

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 640 },
            height: { ideal: 360 },
            frameRate: { ideal: 24 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      streamRef.current = stream;
      setCameraModalOpen(true);
      setStreamVersion((v) => v + 1);
    } catch (err) {
      setCameraModalOpen(false);
      setCameraError(
        err?.name === "NotAllowedError"
          ? "కెమెరా అనుమతి ఇవ్వండి (Camera permission denied)."
          : `కెమెరా ప్రారంభం కాలేదు: ${err?.message || "Camera unavailable"}`
      );
    } finally {
      setCameraLoading(false);
    }
  }

  function startRecording20s() {
    const stream = streamRef.current;
    if (!stream || isRecording) return;

    chunksRef.current = [];
    elapsedRef.current = 0;
    setElapsedSeconds(0);

    const mimeType = pickSupportedRecorderMime();
    const options = { videoBitsPerSecond: 600_000 };
    if (mimeType) options.mimeType = mimeType;

    let recorder;
    try {
      recorder = new window.MediaRecorder(stream, options);
    } catch {
      recorder = new window.MediaRecorder(stream);
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      stopTimer();
      setIsRecording(false);
      const finalMime = (recorder.mimeType || mimeType || "video/webm").split(";")[0];
      const blob = new Blob(chunksRef.current, { type: finalMime });
      const url = URL.createObjectURL(blob);
      const dur = Math.max(1, Math.min(MAX_VIDEO_SECONDS, elapsedRef.current || 1));

      setPendingBlob(blob);
      setPendingPreviewUrl(url);
      setPendingDuration(dur);
      setPendingMime(finalMime);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    recorderRef.current = recorder;
    recorder.start(500);
    setIsRecording(true);

    timerRef.current = setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSeconds(elapsedRef.current);
      if (elapsedRef.current >= MAX_VIDEO_SECONDS) {
        // Hard automatic stop at exactly 20 seconds!
        stopTimer();
        if (recorderRef.current && recorderRef.current.state !== "inactive") {
          recorderRef.current.stop();
        }
      }
    }, 1000);
  }

  function stopRecordingEarly() {
    stopTimer();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  }

  function closeCameraModal() {
    stopCameraStream();
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingPreviewUrl("");
    setPendingBlob(null);
    setCameraModalOpen(false);
  }

  function handleRetakeVideo() {
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingPreviewUrl("");
    setPendingBlob(null);
    openVideoCamera(facingMode);
  }

  function handleConfirmVideo() {
    if (confirmedPreviewUrl) URL.revokeObjectURL(confirmedPreviewUrl);
    setConfirmedBlob(pendingBlob);
    setConfirmedPreviewUrl(pendingPreviewUrl);
    setConfirmedDuration(pendingDuration);
    setConfirmedMime(pendingMime);
    setPendingBlob(null);
    setPendingPreviewUrl("");
    setCameraModalOpen(false);
  }

  function fetchExactLocation() {
    setLocError("");
    if (!navigator.geolocation) {
      setLocError("GPS location is not supported on this browser.");
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const acc = Math.round(pos.coords.accuracy || 0);
        setCurrentLocation({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracy: acc,
        });
        setLocLoading(false);
        if (acc > 250) {
          setLocError(
            `GPS accuracy is weak (±${acc}m). Step outdoors and tap "Refresh GPS".`
          );
        }
      },
      (err) => {
        setLocLoading(false);
        setLocError(
          err.code === 1
            ? "దయచేసి Location Permission అనుమతించండి."
            : "ఖచ్చితమైన లొకేషన్ పొందలేకపోయాము. మళ్ళీ ప్రయత్నించండి."
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  }

  function handleCheckTrafficNearMe() {
    if (!navigator.geolocation) {
      onNotify("GPS not supported on this browser.", "error");
      return;
    }
    setCheckingNearMe(true);
    setNearMeResult(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await api.checkTrafficNear(
            pos.coords.latitude,
            pos.coords.longitude,
            7000
          );
          setNearMeResult(res);
          if (!res.has_traffic_alert) {
            onNotify("✅ 7 km లోపల ట్రాఫిక్ అలర్ట్ లేదు (Road clear within 7 km!)", "success");
          }
        } catch (err) {
          onNotify(err.message || "Could not check traffic.", "error");
        } finally {
          setCheckingNearMe(false);
        }
      },
      () => {
        setCheckingNearMe(false);
        onNotify("Please allow GPS permission to check traffic within 7 km.", "error");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function handleSubmitAlert(e) {
    e.preventDefault();
    setSubmitError("");

    if (!locationLabel.trim() || locationLabel.trim().length < 2) {
      setSubmitError("రోడ్డు / గ్రామం పేరు వ్రాయండి (Enter road or village name).");
      return;
    }
    if (!confirmedBlob) {
      setSubmitError("ముందుగా కెమెరాతో 20 సెకన్ల లోపల ట్రాఫిక్ వీడియో తీయండి.");
      return;
    }
    if (!currentLocation) {
      setSubmitError("ఖచ్చితమైన ప్రస్తుత లొకేషన్ తీసుకోండి (Get exact GPS first).");
      return;
    }
    if (currentLocation.accuracy > 250) {
      setSubmitError(`GPS accuracy (±${currentLocation.accuracy}m) is weak. Refresh outdoors.`);
      return;
    }

    setSubmitting(true);
    try {
      const videoBase64 = await blobToBase64(confirmedBlob);
      const created = await api.createTrafficAlert({
        location_label: bilingualPreview || locationLabel.trim(),
        severity,
        duration_seconds: Math.min(MAX_VIDEO_SECONDS, Math.max(1, confirmedDuration)),
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        gps_accuracy_meters: currentLocation.accuracy,
        video_base64: videoBase64,
        video_mime: confirmedMime,
      });

      setLocationLabel("");
      setConfirmedBlob(null);
      if (confirmedPreviewUrl) URL.revokeObjectURL(confirmedPreviewUrl);
      setConfirmedPreviewUrl("");
      setCurrentLocation(null);
      setShowForm(false);
      onAlertCreated(created);
    } catch (err) {
      setSubmitError(err.message || "Failed to upload traffic alert.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* Header Action Bar */}
        <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-sm space-y-3">
          <div className="flex items-start gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-telugu font-extrabold text-base text-slate-900">
                లైవ్ ట్రాఫిక్ అలర్ట్స్ (20s Video)
              </h2>
              <p className="text-[11px] text-slate-500">
                Record max 20s live road video + GPS. Visitors get alerted within 7 km with exact km distance &amp; video!
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => setShowForm((s) => !s)}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow"
            >
              <Video className="w-4 h-4" />
              <span className="font-telugu">
                {showForm
                  ? "ఫారమ్ మూసివేయండి (Close Form)"
                  : "ట్రాఫిక్ వీడియో రిపోర్ట్ చేయండి (20s Max)"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCheckTrafficNearMe}
              disabled={checkingNearMe}
              className="btn-green w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2"
            >
              {checkingNearMe ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Crosshair className="w-4 h-4" />
              )}
              <span className="font-telugu">
                నా దగ్గర 7 km లో ట్రాఫిక్ చెక్ చేయండి (Check 7 km)
              </span>
            </button>
          </div>

          {nearMeResult && (
            <div
              className={`rounded-2xl p-3 text-xs font-semibold border space-y-2.5 ${
                nearMeResult.has_traffic_alert
                  ? "bg-rose-50 border-rose-300 text-rose-900"
                  : "bg-emerald-50 border-emerald-200 text-emerald-800"
              }`}
            >
              {nearMeResult.has_traffic_alert ? (
                <>
                  <p className="font-telugu font-bold">
                    ⚠️ మీ దగ్గర 7 km పరిధిలో {nearMeResult.alerts.length} ట్రాఫిక్ అలర్ట్ ఉంది!
                  </p>
                  {nearMeResult.alerts.map((al) => {
                    const kmVal =
                      al.distance_km != null
                        ? al.distance_km.toFixed(1)
                        : ((al.distance_meters || 0) / 1000).toFixed(1);
                    return (
                      <div
                        key={al.id}
                        className="rounded-xl bg-white border border-rose-200 overflow-hidden shadow-sm"
                      >
                        <div className="px-3 py-2 bg-rose-100/70 flex items-center justify-between gap-2">
                          <span className="font-telugu font-extrabold text-rose-800 text-[11px] truncate">
                            🎥 Traffic Video • {al.location_label}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold shrink-0">
                            {kmVal} km away
                          </span>
                        </div>
                        <div className="bg-black">
                          <video
                            src={resolveMediaUrl(al.video_url)}
                            controls
                            playsInline
                            preload="metadata"
                            className="w-full max-h-[200px] object-contain"
                          />
                        </div>
                        <p className="px-3 py-2 text-[11px] text-slate-600 font-telugu">
                          మీ ప్రస్తుత ప్రదేశం నుండి <strong>{kmVal} కి.మీ దూరంలో</strong> (
                          {al.duration_seconds}s live video)
                        </p>
                      </div>
                    );
                  })}
                </>
              ) : (
                <p className="font-telugu">
                  ✅ మీ దగ్గర 7 km లోపల ఎటువంటి ట్రాఫిక్ అలర్ట్ లేదు (Road Clear within 7 km!).
                </p>
              )}
            </div>
          )}
        </div>

        {/* Report Traffic Form */}
        {showForm && (
          <form
            onSubmit={handleSubmitAlert}
            className="bg-white rounded-2xl border-2 border-rose-200 p-4 space-y-3.5 shadow-sm"
          >
            <h3 className="font-telugu font-extrabold text-sm text-rose-800">
              కొత్త ట్రాఫిక్ అలర్ట్ (గరిష్టంగా 20 సెకన్ల వీడియో)
            </h3>

            {/* 1. Location / Road Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 font-telugu">
                1. రోడ్డు / గ్రామం పేరు (Road / Village Name) *
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="e.g. Bhimavaram Bridge, Amalapuram Road..."
                className="w-full rounded-xl bg-[#F4F8F3] border border-[#CFE0CC] px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:outline-none focus:bg-white focus:border-rose-500 font-telugu"
              />
              {bilingualPreview && (
                <p className="text-[11px] font-telugu font-bold text-[#1F6E3C]">
                  Display: {bilingualPreview}
                </p>
              )}
            </div>

            {/* 2. Severity */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 font-telugu">
                2. ట్రాఫిక్ స్థాయి (Traffic Level)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSeverity("HEAVY")}
                  className={`py-2 rounded-xl text-xs font-extrabold border ${
                    severity === "HEAVY"
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  Heavy Jam • భారీ జామ్
                </button>
                <button
                  type="button"
                  onClick={() => setSeverity("MODERATE")}
                  className={`py-2 rounded-xl text-xs font-extrabold border ${
                    severity === "MODERATE"
                      ? "bg-amber-500 text-white border-amber-500"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  Slow Moving • నెమ్మది
                </button>
              </div>
            </div>

            {/* 3. Live 20s Camera Video */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 font-telugu">
                  3. లైవ్ వీడియో (Max 20 Seconds • Camera Only) *
                </label>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200">
                  Max 20s
                </span>
              </div>

              {confirmedPreviewUrl ? (
                <div className="relative rounded-xl overflow-hidden bg-black border border-emerald-300">
                  <video
                    src={confirmedPreviewUrl}
                    controls
                    playsInline
                    className="w-full max-h-[210px] object-contain"
                  />
                  <div className="flex items-center justify-between px-3 py-2 bg-slate-900 text-white text-xs">
                    <span className="text-emerald-300 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {confirmedDuration}s Video Ready
                    </span>
                    <button
                      type="button"
                      onClick={() => openVideoCamera()}
                      className="text-amber-300 font-bold flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retake
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openVideoCamera()}
                  disabled={cameraLoading}
                  className="w-full py-5 rounded-xl bg-rose-50/70 border border-dashed border-rose-300 text-rose-700 text-xs font-extrabold flex flex-col items-center gap-2"
                >
                  {cameraLoading ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <Video className="w-6 h-6" />
                  )}
                  <span className="font-telugu">
                    కెమెరా ఓపెన్ చేసి ట్రాఫిక్ వీడియో తీయండి (20s Limit)
                  </span>
                </button>
              )}

              {cameraError && (
                <p className="text-xs text-rose-600 flex items-start gap-1.5 font-telugu">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{cameraError}</span>
                </p>
              )}
            </div>

            {/* 4. Exact Location Fetch */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700 font-telugu">
                  4. ప్రస్తుత లొకేషన్ (Exact GPS Location) *
                </label>
                <button
                  type="button"
                  onClick={fetchExactLocation}
                  disabled={locLoading}
                  className="btn-green px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
                >
                  {locLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Crosshair className="w-3.5 h-3.5" />
                  )}
                  <span>{currentLocation ? "Refresh GPS" : "Get Location"}</span>
                </button>
              </div>

              {currentLocation ? (
                <div className="rounded-xl bg-[#EDF7EC] border border-[#C6E3C3] px-3 py-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1F6E3C] flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    GPS Locked (±{currentLocation.accuracy}m)
                  </span>
                  <span className="font-mono text-[11px] text-slate-700">
                    {currentLocation.latitude}, {currentLocation.longitude}
                  </span>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-2.5 text-center font-telugu">
                  “Get Location” నొక్కి ట్రాఫిక్ ఉన్న ఖచ్చితమైన GPS లొకేషన్ తీసుకోండి.
                </p>
              )}

              {locError && (
                <p className="text-xs text-rose-600 flex items-start gap-1.5 font-telugu">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{locError}</span>
                </p>
              )}
            </div>

            {submitError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-medium flex items-start gap-2 font-telugu">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-sankranti w-full py-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span className="font-telugu">ట్రాఫిక్ అలర్ట్ పోస్ట్ చేయండి (Auto-Removes 2 hrs)</span>
            </button>
          </form>
        )}

        {/* Active Traffic Alerts Feed */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-slate-900">
              Active Traffic Alerts ({alerts.length})
            </h3>
            <span className="text-[11px] text-slate-500 font-telugu">
              2 గంటల్లో ఆటో-రిమూవ్
            </span>
          </div>

          {loading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-rose-500" />
            </div>
          ) : alerts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#DCE8DA] p-6 text-center space-y-1.5">
              <p className="font-telugu font-bold text-sm text-[#1F6E3C]">
                ✅ ప్రస్తుతం ఎక్కడా ట్రాఫిక్ అలర్ట్స్ లేవు
              </p>
              <p className="text-xs text-slate-500">
                Roads are clear! If you see a jam near a recording dance, tap above to post a 20s video alert.
              </p>
            </div>
          ) : (
            alerts.map((al) => (
              <article
                key={al.id}
                className="bg-white rounded-2xl border border-rose-200 shadow-sm overflow-hidden"
              >
                <div className="bg-black">
                  <video
                    src={resolveMediaUrl(al.video_url)}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-[240px] object-contain"
                  />
                </div>
                <div className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          al.severity === "HEAVY"
                            ? "bg-rose-600 text-white"
                            : "bg-amber-400 text-slate-900"
                        }`}
                      >
                        {al.severity === "HEAVY" ? "Heavy Jam" : "Slow Traffic"}
                      </span>
                      <span className="text-[10px] text-slate-500 flex items-center gap-0.5">
                        <Timer className="w-3 h-3" />
                        {al.duration_seconds}s video
                      </span>
                    </div>
                    <h4 className="font-telugu font-extrabold text-sm text-slate-900 truncate">
                      {al.location_label}
                    </h4>
                    <p className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-rose-500 shrink-0" />
                      <span>
                        {al.latitude.toFixed(4)}, {al.longitude.toFixed(4)}
                      </span>
                    </p>
                  </div>

                  <a
                    href={getGoogleMapsUrl(al.latitude, al.longitude)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1 shrink-0"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Map</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </article>
            ))
          )}
        </div>
      </div>

      {/* FULL-SCREEN 20-SECOND LIVE CAMERA VIDEO RECORDER MODAL */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between h-[100dvh] w-screen select-none">
          {/* Top Bar */}
          <div className="relative z-20 flex items-center justify-between px-4 pt-4 pb-3 bg-gradient-to-b from-black/85 to-transparent">
            <button
              type="button"
              onClick={closeCameraModal}
              className="w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
              aria-label="Close video recorder"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex flex-col items-center">
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 ${
                  isRecording
                    ? "bg-rose-600 text-white"
                    : "bg-amber-500 text-black"
                }`}
              >
                {isRecording && (
                  <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                )}
                {pendingPreviewUrl
                  ? `Confirm ${pendingDuration}s Video`
                  : `00:${String(elapsedSeconds).padStart(2, "0")} / 00:${MAX_VIDEO_SECONDS}`}
              </span>
            </div>

            {!pendingPreviewUrl && !isRecording ? (
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === "environment" ? "user" : "environment";
                  setFacingMode(next);
                  openVideoCamera(next);
                }}
                className="w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center"
                aria-label="Switch camera"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-10 h-10" />
            )}
          </div>

          {/* Center Live Preview or Recorded Video Playback */}
          <div className="absolute inset-0 flex items-center justify-center bg-black">
            {pendingPreviewUrl ? (
              <video
                src={pendingPreviewUrl}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={(e) => e.currentTarget.play().catch(() => {})}
                className="w-full h-full object-cover"
              />
            )}
          </div>

          {/* Bottom Controls */}
          <div className="relative z-20 px-6 pb-8 pt-4 bg-gradient-to-t from-black/90 via-black/60 to-transparent space-y-4">
            {pendingPreviewUrl ? (
              <div className="flex items-center justify-around max-w-xs mx-auto">
                <button
                  type="button"
                  onClick={handleRetakeVideo}
                  className="flex flex-col items-center gap-1.5"
                >
                  <div className="w-16 h-16 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xl border-2 border-white">
                    <X className="w-8 h-8 stroke-[2.8]" />
                  </div>
                  <span className="text-xs font-bold text-white font-telugu">మళ్ళీ తీయండి</span>
                </button>

                <button
                  type="button"
                  onClick={handleConfirmVideo}
                  className="flex flex-col items-center gap-1.5"
                >
                  <div className="w-16 h-16 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xl border-2 border-white">
                    <Check className="w-8 h-8 stroke-[2.8]" />
                  </div>
                  <span className="text-xs font-bold text-white font-telugu">సరే (Use Video)</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* 20-second progress bar */}
                <div className="w-full max-w-xs mx-auto h-1.5 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full bg-rose-500 transition-all duration-300"
                    style={{ width: `${(elapsedSeconds / MAX_VIDEO_SECONDS) * 100}%` }}
                  />
                </div>

                <div className="flex flex-col items-center gap-2">
                  {isRecording ? (
                    <button
                      type="button"
                      onClick={stopRecordingEarly}
                      className="w-20 h-20 rounded-full border-4 border-white flex items-center justify-center bg-rose-600/30 active:scale-95 transition"
                      aria-label="Stop recording"
                    >
                      <Square className="w-8 h-8 fill-rose-500 text-rose-500" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startRecording20s}
                      className="w-20 h-20 rounded-full border-4 border-white p-1.5 flex items-center justify-center active:scale-95 transition"
                      aria-label="Start 20-second traffic recording"
                    >
                      <div className="w-full h-full rounded-full bg-rose-600" />
                    </button>
                  )}

                  <span className="text-xs font-semibold text-white/90 font-telugu">
                    {isRecording
                      ? `రికార్డ్ అవుతోంది... (${MAX_VIDEO_SECONDS - elapsedSeconds}s మిగిలింది)`
                      : "రికార్డింగ్ ప్రారంభించడానికి నొక్కండి (Max 20 sec)"}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
