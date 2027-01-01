import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Crosshair,
  Flashlight,
  FlashlightOff,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  SwitchCamera,
  Timer,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { api } from "../lib/api";
import { formatBilingualVillage } from "../lib/telugu";
import UploadCountdownCard from "./UploadCountdownCard";

const MAX_UPLOAD_EDGE = 2048;

function encodeSharpJpeg(source, srcW, srcH, digitalZoom = 1) {
  const z = Math.max(1, digitalZoom);
  const cropW = Math.round(srcW / z);
  const cropH = Math.round(srcH / z);
  const sx = Math.round((srcW - cropW) / 2);
  const sy = Math.round((srcH - cropH) / 2);

  let outW = cropW;
  let outH = cropH;
  if (Math.max(outW, outH) > MAX_UPLOAD_EDGE) {
    const scale = MAX_UPLOAD_EDGE / Math.max(outW, outH);
    outW = Math.round(outW * scale);
    outH = Math.round(outH * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, outW, outH);

  let dataUrl = canvas.toDataURL("image/jpeg", 0.92);
  if (dataUrl.length > 3_400_000) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  }
  return { dataUrl, width: outW, height: outH };
}

export default function UploadView({
  uploadOpen,
  remainingSeconds,
  notifEnabled,
  onEnableNotifications,
  onUploadSuccess,
  onBack,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const pinchStartDistRef = useRef(null);
  const pinchStartZoomRef = useRef(1);

  const [villageName, setVillageName] = useState("");
  const [startTime, setStartTime] = useState("20:00");
  const [pledgeChecked, setPledgeChecked] = useState(false);

  // Full-screen camera modal state
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [streamVersion, setStreamVersion] = useState(0);
  const [capturingPhoto, setCapturingPhoto] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [facingMode, setFacingMode] = useState("environment");

  // Zoom, Focus & Flash capabilities
  const [zoom, setZoom] = useState(1);
  const [zoomRange, setZoomRange] = useState({
    min: 1,
    max: 4,
    step: 0.1,
    hardware: false,
  });
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [focusRing, setFocusRing] = useState(null);
  const [resolutionLabel, setResolutionLabel] = useState("");

  // Pending preview inside full-screen camera (before Right ✓ / Wrong ✕ confirmation)
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState(null);
  const [pendingCaptureTime, setPendingCaptureTime] = useState(null);
  const [pendingResInfo, setPendingResInfo] = useState("");

  // Confirmed full-size photo attached to the form
  const [confirmedPhotoUrl, setConfirmedPhotoUrl] = useState(null);
  const [confirmedCaptureTime, setConfirmedCaptureTime] = useState(null);

  // Exact Static Current Location
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState("");
  const [currentLocation, setCurrentLocation] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [duplicateLocationMsg, setDuplicateLocationMsg] = useState("");

  const bilingualPreview = formatBilingualVillage(villageName);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setVideoReady(false);
    setTorchOn(false);
  }, []);

  useEffect(() => {
    return () => stopCameraStream();
  }, [stopCameraStream]);

  // Reliably bind active MediaStream to <video> whenever modal opens or stream updates (fixes black screen!)
  useEffect(() => {
    if (!cameraModalOpen || pendingPreviewUrl) return;
    const videoEl = videoRef.current;
    const stream = streamRef.current;
    if (!videoEl || !stream) return;

    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.setAttribute("playsinline", "true");
    videoEl.setAttribute("webkit-playsinline", "true");

    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
    }

    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        // Retry once metadata finishes loading
      });
    }
  }, [cameraModalOpen, pendingPreviewUrl, streamVersion]);

  function handleVideoPlaying() {
    const videoEl = videoRef.current;
    if (videoEl && videoEl.videoWidth > 0) {
      setVideoReady(true);
      setResolutionLabel(`${videoEl.videoWidth}×${videoEl.videoHeight}`);
    }

    // Gently enable continuous autofocus AFTER frames are already flowing cleanly
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (track && typeof track.getCapabilities === "function") {
      try {
        const caps = track.getCapabilities();
        if (caps.focusMode?.includes("continuous")) {
          track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
        }
      } catch {
        // safe ignore
      }
    }
  }

  async function applyZoomLevel(nextZoom) {
    const clamped = Number(
      Math.min(zoomRange.max, Math.max(zoomRange.min, nextZoom)).toFixed(2)
    );
    setZoom(clamped);

    const track = streamRef.current?.getVideoTracks()?.[0];
    if (track && zoomRange.hardware) {
      try {
        await track.applyConstraints({ advanced: [{ zoom: clamped }] });
      } catch {
        // ignore unsupported intermediate value
      }
    }
  }

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      setTorchOn(false);
    }
  }

  async function handleTapToFocus(e) {
    if (pendingPreviewUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setFocusRing({ x, y, id: Date.now() });
    setTimeout(() => setFocusRing(null), 900);

    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track || typeof track.getCapabilities !== "function") return;
    try {
      const caps = track.getCapabilities();
      if (caps.focusMode?.includes("single-shot")) {
        await track.applyConstraints({ advanced: [{ focusMode: "single-shot" }] });
        if (caps.focusMode.includes("continuous")) {
          setTimeout(() => {
            track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
          }, 500);
        }
      }
    } catch {
      // safe ignore
    }
  }

  function handleTouchStart(e) {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = zoom;
    }
  }

  function handleTouchMove(e) {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / pinchStartDistRef.current;
      applyZoomLevel(pinchStartZoomRef.current * ratio);
    }
  }

  function handleTouchEnd() {
    pinchStartDistRef.current = null;
  }

  async function openFullScreenCamera(requestedFacing = facingMode) {
    setCameraError("");
    setPendingPreviewUrl(null);
    setPendingCaptureTime(null);
    setPendingResInfo("");
    setVideoReady(false);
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
      // Use universally-supported 1080p live preview (avoids Android 4K black screen!)
      // while ImageCapture.takePhoto() still captures full native sensor clarity on shutter.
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
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: requestedFacing } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }

      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];

      // Inspect hardware zoom & torch capabilities without stalling initial frame startup
      if (track && typeof track.getCapabilities === "function") {
        try {
          const caps = track.getCapabilities();
          if (
            caps.zoom &&
            typeof caps.zoom.min === "number" &&
            typeof caps.zoom.max === "number" &&
            caps.zoom.max > caps.zoom.min
          ) {
            const minZ = Number(caps.zoom.min);
            const maxZ = Math.min(8, Number(caps.zoom.max));
            const stepZ = Number(caps.zoom.step) || 0.1;
            setZoomRange({ min: minZ, max: maxZ, step: stepZ, hardware: true });
            setZoom(minZ <= 1 && maxZ >= 1 ? 1 : minZ);
          } else {
            setZoomRange({ min: 1, max: 4, step: 0.1, hardware: false });
            setZoom(1);
          }
          setTorchSupported(Boolean(caps.torch));
        } catch {
          setZoomRange({ min: 1, max: 4, step: 0.1, hardware: false });
          setZoom(1);
          setTorchSupported(false);
        }
      } else {
        setZoomRange({ min: 1, max: 4, step: 0.1, hardware: false });
        setZoom(1);
        setTorchSupported(false);
      }

      const settings = track?.getSettings?.() || {};
      setResolutionLabel(
        settings.width && settings.height ? `${settings.width}×${settings.height}` : "HD Live"
      );

      setCameraModalOpen(true);
      setStreamVersion((v) => v + 1);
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

  async function snapFullClarityPhoto() {
    const video = videoRef.current;
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!video || !track || video.videoWidth === 0) {
      setCameraError("Camera is still starting — wait 1 second and tap shutter again.");
      return;
    }

    setCapturingPhoto(true);
    try {
      let result = null;
      const softwareZoom = zoomRange.hardware ? 1 : zoom;

      // 1. Prefer native hardware still-photo pipeline (ImageCapture.takePhoto) for full sensor sharpness & HDR
      if (typeof window.ImageCapture === "function") {
        try {
          const imageCapture = new window.ImageCapture(track);
          const blob = await imageCapture.takePhoto();
          const bitmap = await createImageBitmap(blob);
          result = encodeSharpJpeg(bitmap, bitmap.width, bitmap.height, softwareZoom);
          bitmap.close?.();
        } catch {
          result = null;
        }
      }

      // 2. Fallback: high-resolution live video frame capture
      if (!result) {
        result = encodeSharpJpeg(video, video.videoWidth, video.videoHeight, softwareZoom);
      }

      setPendingPreviewUrl(result.dataUrl);
      setPendingCaptureTime(new Date().toISOString());
      setPendingResInfo(`${result.width}×${result.height}`);
      stopCameraStream();
    } finally {
      setCapturingPhoto(false);
    }
  }

  function handleRejectPhotoRetake() {
    setPendingPreviewUrl(null);
    setPendingCaptureTime(null);
    openFullScreenCamera(facingMode);
  }

  function handleConfirmPhoto() {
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
    setDuplicateLocationMsg("");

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
      const msg = err.message || "Upload failed. Please try again.";
      if (msg.toLowerCase().includes("already added") || msg.includes("ఇప్పటికే యాడ్")) {
        setDuplicateLocationMsg(msg);
      } else {
        setSubmitError(msg);
      }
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

  const zoomPresets = [1, 2, 3].filter((z) => z >= zoomRange.min && z <= zoomRange.max);
  if (zoomRange.min < 0.9 && !zoomPresets.includes(zoomRange.min)) {
    zoomPresets.unshift(Number(zoomRange.min.toFixed(1)));
  }

  // Before Jan 14, 2027 11:00 AM IST: show live countdown timer (automatically unlocks at 00:00:00!)
  if (!uploadOpen) {
    return (
      <UploadCountdownCard
        remainingSeconds={remainingSeconds}
        notifEnabled={notifEnabled}
        onEnableNotifications={onEnableNotifications}
      />
    );
  }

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
              Auto-removes automatically in 2 hours after start time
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

        {/* 2. START TIME ONLY (FIXED 2-HOUR AUTO-REMOVE) */}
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
            <span>ఈ పోస్ట్ 2 గంటల్లో ఆటోమేటిక్‌గా తొలగించబడుతుంది (Auto-removes in 2 hrs).</span>
          </p>
        </div>

        {/* 3. FULL-SCREEN HIGH-CLARITY CAMERA ONLY (WITH ZOOM IN / ZOOM OUT) */}
        <div className="bg-white rounded-2xl border border-[#DCE8DA] p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 font-telugu flex items-center gap-1.5">
              <Camera className="w-4 h-4 text-orange-500" />
              <span>3. కెమెరా ఫోటో (Full HD Camera + Zoom) *</span>
            </label>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 border border-orange-200">
              No Gallery
            </span>
          </div>

          {confirmedPhotoUrl ? (
            <div className="relative rounded-xl overflow-hidden border border-[#C6E3C3] bg-black">
              <img
                src={confirmedPhotoUrl}
                alt="Confirmed full-clarity camera photo"
                className="w-full max-h-[260px] object-contain"
              />
              <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[#1F6E3C] text-white text-[10px] font-bold flex items-center gap-1 shadow">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Full Clarity {pendingResInfo ? `(${pendingResInfo})` : "Confirmed"}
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
                ఫుల్ క్లారిటీ కెమెరా &amp; జూమ్‌తో డైరెక్ట్ ఫోటో తీయండి (గ్యాలరీ అనుమతి లేదు)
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

        {duplicateLocationMsg && (
          <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 p-3.5 space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-amber-900 font-semibold font-telugu">
              <MapPin className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
              <span>{duplicateLocationMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                onBack();
              }}
              className="btn-green w-full py-2.5 rounded-xl text-xs font-extrabold"
            >
              Visit List చూడండి (View Existing Location)
            </button>
          </div>
        )}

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

      {/* TRUE FULL-SCREEN HIGH-CLARITY CAMERA */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between h-[100dvh] w-screen select-none">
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

            <div className="flex flex-col items-center">
              <span className="px-3 py-1 rounded-full bg-orange-500/90 text-white text-[11px] font-bold">
                {pendingPreviewUrl
                  ? `Confirm Photo ${pendingResInfo ? `• ${pendingResInfo}` : ""}`
                  : `Full Clarity Camera • ${resolutionLabel || "HD"}`}
              </span>
              {!pendingPreviewUrl && (
                <span className="text-[10px] text-white/75 mt-1">
                  Tap screen to focus • Pinch or use zoom
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!pendingPreviewUrl && torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className={`w-10 h-10 rounded-full backdrop-blur-md flex items-center justify-center ${
                    torchOn ? "bg-amber-400 text-black" : "bg-white/15 text-white"
                  }`}
                  aria-label="Toggle flash light"
                >
                  {torchOn ? (
                    <Flashlight className="w-5 h-5" />
                  ) : (
                    <FlashlightOff className="w-5 h-5" />
                  )}
                </button>
              )}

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
          </div>

          {/* Center Full-Size Viewfinder */}
          <div
            onClick={handleTapToFocus}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className="absolute inset-0 flex items-center justify-center bg-black overflow-hidden touch-none"
          >
            {pendingPreviewUrl ? (
              <img
                src={pendingPreviewUrl}
                alt="Captured full-clarity review"
                className="w-full h-full object-contain"
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={(e) => {
                    e.currentTarget.play().catch(() => {});
                  }}
                  onPlaying={handleVideoPlaying}
                  style={
                    !zoomRange.hardware && zoom > 1
                      ? { transform: `scale(${zoom})`, transformOrigin: "center center" }
                      : undefined
                  }
                  className="w-full h-full object-cover transition-transform duration-75"
                />
                {!videoReady && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-white pointer-events-none">
                    <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
                    <span className="text-xs font-semibold font-telugu">
                      కెమెరా ప్రారంభమవుతోంది...
                    </span>
                  </div>
                )}
              </>
            )}

            {/* Animated Focus Reticle on Tap */}
            {focusRing && !pendingPreviewUrl && (
              <div
                style={{ left: focusRing.x - 32, top: focusRing.y - 32 }}
                className="absolute w-16 h-16 rounded-xl border-2 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.75)] pointer-events-none animate-pulse"
              />
            )}
          </div>

          {/* Bottom Controls: Zoom Bar + Shutter OR Wrong (✕) / Right (✓) Icons */}
          <div className="relative z-20 px-5 pb-7 pt-4 bg-gradient-to-t from-black/90 via-black/60 to-transparent space-y-4">
            {pendingPreviewUrl ? (
              <div className="flex items-center justify-around max-w-xs mx-auto">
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
              <>
                {/* Zoom Controls */}
                <div className="max-w-sm mx-auto space-y-2.5">
                  <div className="flex items-center justify-center gap-2">
                    {zoomPresets.map((preset) => {
                      const active = Math.abs(zoom - preset) < 0.15;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => applyZoomLevel(preset)}
                          className={`px-3 py-1 rounded-full text-xs font-extrabold transition ${
                            active
                              ? "bg-amber-400 text-black shadow"
                              : "bg-black/55 text-white border border-white/25"
                          }`}
                        >
                          {preset}x
                        </button>
                      );
                    })}
                    <span className="px-2.5 py-1 rounded-full bg-white/15 text-amber-200 text-[11px] font-mono font-bold">
                      {zoom.toFixed(1)}x
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 bg-black/50 backdrop-blur-md rounded-2xl px-3 py-2 border border-white/15">
                    <button
                      type="button"
                      onClick={() => applyZoomLevel(zoom - 0.5)}
                      disabled={zoom <= zoomRange.min}
                      className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center disabled:opacity-40 active:scale-95"
                      aria-label="Zoom out"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>

                    <input
                      type="range"
                      min={zoomRange.min}
                      max={zoomRange.max}
                      step={zoomRange.step}
                      value={zoom}
                      onChange={(e) => applyZoomLevel(parseFloat(e.target.value))}
                      aria-label="Camera zoom level"
                      className="flex-1 accent-amber-400 h-1.5 cursor-pointer"
                    />

                    <button
                      type="button"
                      onClick={() => applyZoomLevel(zoom + 0.5)}
                      disabled={zoom >= zoomRange.max}
                      className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center disabled:opacity-40 active:scale-95"
                      aria-label="Zoom in"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Shutter Button */}
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    disabled={capturingPhoto}
                    onClick={snapFullClarityPhoto}
                    className="w-20 h-20 rounded-full border-4 border-white p-1.5 flex items-center justify-center active:scale-95 transition disabled:opacity-70"
                    aria-label="Take full clarity photo"
                  >
                    <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
                      {capturingPhoto && (
                        <Loader2 className="w-6 h-6 text-slate-900 animate-spin" />
                      )}
                    </div>
                  </button>
                  <span className="text-xs font-semibold text-white/90 font-telugu">
                    {capturingPhoto
                      ? "ఫోటో సేవ్ అవుతోంది..."
                      : "ఫోటో తీయడానికి నొక్కండి (Tap to Capture)"}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
