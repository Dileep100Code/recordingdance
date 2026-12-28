import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Crosshair,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  SwitchCamera,
  Timer,
  Upload,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import { formatBilingualVillage } from "../lib/telugu";

/**
 * Mobile-Only Camera Upload View (No Login Required):
 * 1. Village Name (auto-formats English into "తెలుగు (English)" with live preview)
 * 2. Start Time (automatically removes after 3 hours — no duration picker needed)
 * 3. Full-Screen Live Camera ONLY (never opens gallery; after snap shows Wrong X / Right Check icons)
 * 4. Exact Current Location (high-accuracy static GPS snapshot — NOT live tracking)
 * 5. Genuine Info Pledge
 */
export default function UploadView({ onUploadSuccess, onBack }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [villageName, setVillageName] = useState("");
  const [startTime, setStartTime] = useState("20:00");
  const [pledgeChecked, setPledgeChecked] = useState(false);

  // Full-screen camera modal state
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [facingMode, setFacingMode] = useState("environment");

  // Pending preview inside full-screen camera (before Right ✓ / Wrong ✕ confirmation)
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState(null);
  const [pendingCaptureTime, setPendingCaptureTime] = useState(null);

  // Confirmed full-size photo attached to the form
  const [confirmedPhotoUrl, setConfirmedPhotoUrl] = useState(null);
  const [confirmedCaptureTime, setConfirmedCaptureTime] = useState(null);

  // Exact Static Current Location
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState("");
  const [currentLocation, setCurrentLocation] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const bilingualPreview = formatBilingualVillage(villageName);

  function stopCameraStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }

  useEffect(() => {
    return () => stopCameraStream();
  }, []);

  async function openFullScreenCamera(requestedFacing = facingMode) {
    setCameraError("");
    setPendingPreviewUrl(null);
    setPendingCaptureTime(null);
    setCameraLoading(true);
    stopCameraStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraLoading(false);
      setCameraError(
        "Live camera requires HTTPS on a phone with camera support. Gallery upload is disabled."
      );
      return;
    }

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      streamRef.current = stream;
      setCameraModalOpen(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setCameraModalOpen(false);
      setCameraError(
        err?.name === "NotAllowedError"
          ? "కెమెరా అనుమతి నిరాకరించబడింది. దయచేసి బ్రౌజర్‌లో Camera Permission ఇవ్వండి."
          : `కెమెరా ఓపెన్ కాలేదు: ${err?.message || "Camera unavailable"}`
      );
    } finally {
      setCameraLoading(false);
    }
  }

  function closeFullScreenCamera() {
    stopCameraStream();
    setPendingPreviewUrl(null);
    setPendingCaptureTime(null);
    setCameraModalOpen(false);
  }

  function flipCamera() {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    openFullScreenCamera(next);
  }

  function snapFullSizePhoto() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) {
      setCameraError("Camera is focusing — wait 1 second and tap shutter again.");
      return;
    }
    // Capture full native camera resolution
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    setPendingPreviewUrl(dataUrl);
    setPendingCaptureTime(new Date().toISOString());
    stopCameraStream();
  }

  function handleRejectPhotoRetake() {
    // Wrong (X) icon clicked -> discard and return directly to live full-screen camera
    setPendingPreviewUrl(null);
    setPendingCaptureTime(null);
    openFullScreenCamera(facingMode);
  }

  function handleConfirmPhoto() {
    // Right (Check) icon clicked -> accept full-size image for upload
    setConfirmedPhotoUrl(pendingPreviewUrl);
    setConfirmedCaptureTime(pendingCaptureTime);
    setPendingPreviewUrl(null);
    setPendingCaptureTime(null);
    setCameraModalOpen(false);
  }

  function fetchExactCurrentLocation() {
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
            `GPS accuracy is weak (±${acc}m). Step outdoors and tap "Refresh GPS" so visitors reach the exact venue.`
          );
        }
      },
      (err) => {
        setLocLoading(false);
        setLocError(
          err.code === 1
            ? "దయచేసి Location Permission అనుమతించండి (Allow GPS permission)."
            : "ఖచ్చితమైన లొకేషన్ పొందలేకపోయాము. ఆరుబయట నిలబడి మళ్ళీ ప్రయత్నించండి."
        );
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError("");

    if (!villageName.trim() || villageName.trim().length < 2) {
      setSubmitError("గ్రామం పేరు వ్రాయండి (Enter village name).");
      return;
    }
    if (!startTime) {
      setSubmitError("ప్రారంభ సమయం ఎంచుకోండి (Select event start time).");
      return;
    }
    if (!confirmedPhotoUrl || !confirmedCaptureTime) {
      setSubmitError("ముందుగా ఫుల్ కెమెరాతో ఫోటో తీసి ✓ నొక్కండి (Capture & confirm camera photo first).");
      return;
    }
    if (!currentLocation) {
      setSubmitError("ఖచ్చితమైన ప్రస్తుత లొకేషన్ తీసుకోండి (Fetch exact current location first).");
      return;
    }
    if (currentLocation.accuracy > 250) {
      setSubmitError(
        `GPS accuracy (±${currentLocation.accuracy}m) is too inaccurate. Please refresh outdoors for exact location.`
      );
      return;
    }
    if (!pledgeChecked) {
      setSubmitError(
        "దయచేసి అసలైన సమాచారం అని నిర్ధారణ టిక్ చేయండి (Please confirm genuine information)."
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.uploadSpot({
        village_name: bilingualPreview || villageName.trim(),
        start_time: startTime,
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        gps_accuracy_meters: currentLocation.accuracy,
        photo_base64: confirmedPhotoUrl,
        captured_at: confirmedCaptureTime,
        capture_source: "live_camera_stream",
      });

      setVillageName("");
      setConfirmedPhotoUrl(null);
      setConfirmedCaptureTime(null);
      setCurrentLocation(null);
      setPledgeChecked(false);
      onUploadSuccess(created);
    } catch (err) {
      setSubmitError(err.message || "Upload failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const accuracyStatus =
    !currentLocation
      ? null
      : currentLocation.accuracy <= 60
        ? "exact"
        : currentLocation.accuracy <= 250
          ? "ok"
          : "weak";

  return (
    <>
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onBack();
            }}
            className="w-9 h-9 rounded-xl bg-white border border-[#DCE8DA] flex items-center justify-center text-slate-700"
            aria-label="Back to list"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="font-telugu font-extrabold text-base text-slate-900">
              లొకేషన్ అప్‌లోడ్ చేయండి (2027)
            </h2>
            <p className="text-[11px] text-slate-500">
              Auto-removes automatically in 3 hours after start time
            </p>
          </div>
        </div>

        {/* Anti-Fake Reminder Banner */}
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-[11px] text-amber-900">
          <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
          <p className="font-telugu leading-relaxed">
            <strong>నకిలీ వివరాలు అప్‌లోడ్ చేయవద్దు!</strong> చాలా మంది సంక్రాంతి సంబరాలు చూడటానికి
            దూరం నుండి వస్తారు. ఖచ్చితమైన గ్రామం, సమయం &amp; అసలైన ప్రదేశంలోనే అప్‌లోడ్ చేయండి.
          </p>
        </div>

        {/* 1. VILLAGE NAME WITH AUTOMATIC TELUGU + (ENGLISH) PREVIEW */}
        <div className="bg-white rounded-2xl border border-[#DCE8DA] p-4 space-y-2.5 shadow-sm">
          <label className="text-xs font-bold text-slate-700 font-telugu flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#1F6E3C]" />
            <span>1. గ్రామం పేరు (Village Name in English or Telugu) *</span>
          </label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={160}
            value={villageName}
            onChange={(e) => setVillageName(e.target.value)}
            placeholder="Type e.g. Bhimavaram, Kovvur, Amalapuram..."
            className="w-full rounded-xl bg-[#F4F8F3] border border-[#CFE0CC] px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1F6E3C] font-telugu"
          />

          {bilingualPreview && (
            <div className="rounded-xl bg-[#EDF7EC] border border-[#C6E3C3] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-slate-500 uppercase">
                Display Name:
              </span>
              <span className="font-telugu font-extrabold text-xs text-[#144322] truncate">
                {bilingualPreview}
              </span>
            </div>
          )}
        </div>

        {/* 2. START TIME ONLY (FIXED 3-HOUR AUTO-REMOVE — NO PICKER ASKED) */}
        <div className="bg-white rounded-2xl border border-[#DCE8DA] p-4 space-y-2.5 shadow-sm">
          <label className="text-xs font-bold text-slate-700 font-telugu flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-orange-500" />
            <span>2. ప్రారంభ సమయం (Start Time) *</span>
          </label>
          <input
            type="time"
            required
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="w-full rounded-xl bg-[#F4F8F3] border border-[#CFE0CC] px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:bg-white focus:border-[#1F6E3C]"
          />
          <p className="text-[11px] text-[#1F6E3C] bg-[#F2F8F1] border border-[#D4E7D1] rounded-xl px-3 py-2 flex items-center gap-1.5 font-telugu font-medium">
            <Timer className="w-3.5 h-3.5 shrink-0" />
            <span>ఈ పోస్ట్ 3 గంటల్లో ఆటోమేటిక్‌గా తొలగించబడుతుంది (Auto-removes in 3 hrs).</span>
          </p>
        </div>

        {/* 3. FULL-SCREEN CAMERA-ONLY PHOTO (NO GALLERY) */}
        <div className="bg-white rounded-2xl border border-[#DCE8DA] p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 font-telugu flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-orange-500" />
              <span>3. కెమెరా ఫోటో (Full-Screen Camera Only) *</span>
            </label>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 border border-orange-200">
              No Gallery
            </span>
          </div>

          {confirmedPhotoUrl ? (
            <div className="relative rounded-xl overflow-hidden border border-[#C6E3C3] bg-black">
              <img
                src={confirmedPhotoUrl}
                alt="Confirmed full-size camera photo"
                className="w-full max-h-[260px] object-contain"
              />
              <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[#1F6E3C] text-white text-[10px] font-bold flex items-center gap-1 shadow">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Full-Size Photo Confirmed
              </span>
              <button
                type="button"
                onClick={() => openFullScreenCamera()}
                className="absolute bottom-2.5 right-2.5 px-3 py-1.5 rounded-xl bg-white/95 text-slate-900 text-xs font-bold shadow flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retake</span>
              </button>
            </div>
          ) : (
            <div className="p-6 text-center space-y-3 bg-[#F4F8F3] border border-dashed border-[#CFE0CC] rounded-xl">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center">
                <Camera className="w-6 h-6 text-orange-500" />
              </div>
              <p className="text-xs text-slate-600 font-telugu">
                ఫుల్ స్క్రీన్ కెమెరా ఓపెన్ చేసి పూర్తి ఫోటో తీయండి (గ్యాలరీ అనుమతి లేదు)
              </p>
              <button
                type="button"
                onClick={() => openFullScreenCamera()}
                disabled={cameraLoading}
                className="btn-sankranti px-5 py-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-2"
              >
                {cameraLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>Open Full Camera</span>
              </button>
            </div>
          )}

          {cameraError && (
            <p className="text-xs text-rose-600 flex items-start gap-1.5 font-telugu">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </p>
          )}

          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* 4. EXACT CURRENT LOCATION */}
        <div className="bg-white rounded-2xl border border-[#DCE8DA] p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700 font-telugu flex items-center gap-1.5">
              <Crosshair className="w-4 h-4 text-[#1F6E3C]" />
              <span>4. ఖచ్చితమైన లొకేషన్ (Exact Location) *</span>
            </label>

            <button
              type="button"
              onClick={fetchExactCurrentLocation}
              disabled={locLoading}
              className="btn-green px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0"
            >
              {locLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Crosshair className="w-3.5 h-3.5" />
              )}
              <span>{currentLocation ? "Refresh GPS" : "Get Exact GPS"}</span>
            </button>
          </div>

          {currentLocation ? (
            <div
              className={`rounded-xl px-3.5 py-2.5 border space-y-1 ${
                accuracyStatus === "exact"
                  ? "bg-[#EDF7EC] border-[#C6E3C3]"
                  : accuracyStatus === "ok"
                    ? "bg-amber-50 border-amber-200"
                    : "bg-rose-50 border-rose-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`flex items-center gap-1.5 text-xs font-bold ${
                    accuracyStatus === "exact"
                      ? "text-[#1F6E3C]"
                      : accuracyStatus === "ok"
                        ? "text-amber-800"
                        : "text-rose-700"
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {accuracyStatus === "exact"
                      ? "Exact GPS Locked"
                      : accuracyStatus === "ok"
                        ? "GPS Captured (Tap Refresh for tighter lock)"
                        : "Low Accuracy — Refresh Outdoors"}
                  </span>
                </span>
                <span className="text-[11px] font-extrabold text-slate-700">
                  ±{currentLocation.accuracy}m
                </span>
              </div>
              <p className="font-mono text-[11px] text-slate-600">
                {currentLocation.latitude}, {currentLocation.longitude}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 bg-[#F4F8F3] border border-dashed border-[#CFE0CC] rounded-xl p-3 text-center font-telugu">
              “Get Exact GPS” నొక్కి ఈవెంట్ జరిగే ఖచ్చితమైన లొకేషన్ తీసుకోండి (లైవ్ ట్రాకింగ్ కాదు).
            </p>
          )}

          {locError && (
            <p className="text-xs text-rose-600 flex items-start gap-1.5 font-telugu">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{locError}</span>
            </p>
          )}
        </div>

        {/* 5. HONESTY / ANTI-FAKE PLEDGE */}
        <label className="bg-white rounded-2xl border border-[#DCE8DA] p-3.5 flex items-start gap-3 cursor-pointer shadow-sm">
          <input
            type="checkbox"
            checked={pledgeChecked}
            onChange={(e) => setPledgeChecked(e.target.checked)}
            className="mt-1 w-4 h-4 accent-[#1F6E3C] shrink-0"
          />
          <span className="text-[11px] leading-relaxed text-slate-700 font-telugu">
            <strong className="text-[#1F6E3C] flex items-center gap-1 mb-0.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>అసలైన సమాచార హామీ (Genuine Info Pledge)</span>
            </strong>
            నేను ఇచ్చిన గ్రామం పేరు, స్టార్ట్ టైమ్, కెమెరా ఫోటో &amp; ఖచ్చితమైన లొకేషన్ అన్నీ నిజమైనవే.
            సందర్శకుల సమయం వృథా అయ్యేలా నకిలీ సమాచారం ఇవ్వడం లేదు.
          </span>
        </label>

        {submitError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-medium flex items-start gap-2 font-telugu">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="btn-sankranti w-full py-3.5 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2"
        >
          {submitting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}
          <span className="font-telugu">అప్‌లోడ్ చేయండి • Upload Now</span>
        </button>
      </form>

      {/* TRUE FULL-SCREEN CAMERA OVERLAY (NO GALLERY — WITH WRONG X & RIGHT CHECK ICONS) */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between h-[100dvh] w-screen">
          {/* Top Camera Bar */}
          <div className="relative z-20 flex items-center justify-between px-4 pt-4 pb-3 bg-gradient-to-b from-black/80 to-transparent">
            <button
              type="button"
              onClick={closeFullScreenCamera}
              className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md text-white flex items-center justify-center"
              aria-label="Close camera"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="px-3 py-1 rounded-full bg-orange-500/90 text-white text-xs font-bold">
              {pendingPreviewUrl ? "Confirm Photo" : "Live Camera Only"}
            </span>

            {!pendingPreviewUrl ? (
              <button
                type="button"
                onClick={flipCamera}
                className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-md text-white flex items-center justify-center"
                aria-label="Switch front or back camera"
              >
                <SwitchCamera className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-10 h-10" />
            )}
          </div>

          {/* Center Full-Size Viewfinder or Captured Photo */}
          <div className="absolute inset-0 flex items-center justify-center bg-black">
            {pendingPreviewUrl ? (
              <img
                src={pendingPreviewUrl}
                alt="Captured full-size review"
                className="w-full h-full object-contain"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            )}
          </div>

          {/* Bottom Controls: Shutter OR Wrong (X) / Right (Check) Icons */}
          <div className="relative z-20 px-6 pb-8 pt-6 bg-gradient-to-t from-black/85 via-black/50 to-transparent">
            {pendingPreviewUrl ? (
              <div className="flex items-center justify-around max-w-xs mx-auto">
                {/* Wrong Icon (Retake) */}
                <button
                  type="button"
                  onClick={handleRejectPhotoRetake}
                  className="flex flex-col items-center gap-1.5"
                  aria-label="Retake photo"
                >
                  <div className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-xl border-2 border-white/80 active:scale-95 transition">
                    <X className="w-8 h-8 stroke-[2.8]" />
                  </div>
                  <span className="text-xs font-bold text-white font-telugu">
                    మళ్ళీ తీయండి
                  </span>
                </button>

                {/* Right Icon (Confirm Photo) */}
                <button
                  type="button"
                  onClick={handleConfirmPhoto}
                  className="flex flex-col items-center gap-1.5"
                  aria-label="Use this photo"
                >
                  <div className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center shadow-xl border-2 border-white/80 active:scale-95 transition">
                    <Check className="w-8 h-8 stroke-[2.8]" />
                  </div>
                  <span className="text-xs font-bold text-white font-telugu">
                    సరే (Use Photo)
                  </span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={snapFullSizePhoto}
                  className="w-20 h-20 rounded-full border-4 border-white p-1.5 flex items-center justify-center active:scale-95 transition"
                  aria-label="Take photo"
                >
                  <div className="w-full h-full rounded-full bg-white" />
                </button>
                <span className="text-xs font-semibold text-white/90 font-telugu">
                  ఫోటో తీయడానికి నొక్కండి (Tap to Capture)
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
