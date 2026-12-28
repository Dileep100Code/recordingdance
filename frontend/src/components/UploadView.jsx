import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Crosshair,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  SwitchCamera,
  Upload,
} from "lucide-react";
import { api } from "../lib/api";

/**
 * Simple Mobile-Only Camera Upload View (No Login Required):
 * 1. Village Name
 * 2. Camera Photo (strictly live MediaDevices.getUserMedia + canvas — no gallery upload)
 * 3. Current Location (static one-shot GPS snapshot — NOT live tracking)
 */
export default function UploadView({ onUploadSuccess, onBack }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [villageName, setVillageName] = useState("");

  // Camera state
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [facingMode, setFacingMode] = useState("environment");
  const [photoDataUrl, setPhotoDataUrl] = useState(null);
  const [capturedAt, setCapturedAt] = useState(null);

  // Static Current Location (one-shot snapshot, NOT continuous live location)
  const [locLoading, setLocLoading] = useState(false);
  const [locError, setLocError] = useState("");
  const [currentLocation, setCurrentLocation] = useState(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  }

  useEffect(() => {
    return () => stopCamera();
  }, []);

  async function openCamera(requestedFacing = facingMode) {
    setCameraError("");
    setCameraLoading(true);
    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraLoading(false);
      setCameraError(
        "Camera requires HTTPS or localhost on a camera-enabled mobile device."
      );
      return;
    }

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: requestedFacing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      streamRef.current = stream;
      setCameraOn(true);
      setPhotoDataUrl(null);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setCameraError(
        err?.name === "NotAllowedError"
          ? "కెమెరా అనుమతి ఇవ్వండి (Camera permission denied)."
          : `కెమెరా ఓపెన్ కాలేదు: ${err?.message || "Camera unavailable"}`
      );
    } finally {
      setCameraLoading(false);
    }
  }

  function flipCamera() {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    openCamera(next);
  }

  function capturePhoto() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) {
      setCameraError("Camera is warming up — wait 1 second and tap capture again.");
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    setPhotoDataUrl(canvas.toDataURL("image/jpeg", 0.86));
    setCapturedAt(new Date().toISOString());
    stopCamera();
  }

  function fetchCurrentLocationOnce() {
    setLocError("");
    if (!navigator.geolocation) {
      setLocError("GPS location is not supported on this browser.");
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCurrentLocation({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
        setLocLoading(false);
      },
      (err) => {
        setLocLoading(false);
        setLocError(
          err.code === 1
            ? "దయచేసి Location Permission అనుమతించండి."
            : "ప్రస్తుత లొకేషన్ పొందలేకపోయాము. మళ్ళీ ప్రయత్నించండి."
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError("");

    if (!villageName.trim() || villageName.trim().length < 2) {
      setSubmitError("గ్రామం పేరు వ్రాయండి (Enter village name).");
      return;
    }
    if (!photoDataUrl || !capturedAt) {
      setSubmitError("ముందుగా కెమెరాతో ఫోటో తీయండి (Take a camera photo first).");
      return;
    }
    if (!currentLocation) {
      setSubmitError("ప్రస్తుత లొకేషన్ పొందండి (Get current location first).");
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.uploadSpot({
        village_name: villageName.trim(),
        latitude: currentLocation.latitude,
        longitude: currentLocation.longitude,
        gps_accuracy_meters: currentLocation.accuracy,
        photo_base64: photoDataUrl,
        captured_at: capturedAt,
        capture_source: "live_camera_stream",
      });

      setVillageName("");
      setPhotoDataUrl(null);
      setCapturedAt(null);
      setCurrentLocation(null);
      onUploadSuccess(created);
    } catch (err) {
      setSubmitError(err.message || "Upload failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onBack();
          }}
          className="w-9 h-9 rounded-xl bg-white border border-[#DCE8DA] flex items-center justify-center text-slate-700"
          aria-label="Back to list"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h2 className="font-telugu font-extrabold text-base text-slate-900">
            లొకేషన్ అప్‌లోడ్ చేయండి
          </h2>
          <p className="text-[11px] text-slate-500">
            Village name + Camera photo + Current location
          </p>
        </div>
      </div>

      {/* 1. VILLAGE NAME */}
      <div className="bg-white rounded-2xl border border-[#DCE8DA] p-4 space-y-2 shadow-sm">
        <label className="text-xs font-bold text-slate-700 font-telugu flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-[#1F6E3C]" />
          <span>1. గ్రామం పేరు (Village Name) *</span>
        </label>
        <input
          type="text"
          required
          minLength={2}
          maxLength={160}
          value={villageName}
          onChange={(e) => setVillageName(e.target.value)}
          placeholder="ఉదా: అమలాపురం / భీమవరం / కొత్తపేట"
          className="w-full rounded-xl bg-[#F4F8F3] border border-[#CFE0CC] px-3.5 py-3 text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#1F6E3C] font-telugu"
        />
      </div>

      {/* 2. CAMERA PHOTO (STRICTLY CAMERA ONLY) */}
      <div className="bg-white rounded-2xl border border-[#DCE8DA] p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-slate-700 font-telugu flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-orange-500" />
            <span>2. కెమెరా ఫోటో (Camera Photo) *</span>
          </label>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 border border-orange-200">
            Camera Only
          </span>
        </div>

        <div className="rounded-xl overflow-hidden bg-slate-900 border border-[#DCE8DA] min-h-[200px] flex items-center justify-center relative">
          {photoDataUrl ? (
            <div className="relative w-full">
              <img
                src={photoDataUrl}
                alt="Captured preview"
                className="w-full max-h-[260px] object-cover"
              />
              <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[#1F6E3C] text-white text-[10px] font-bold flex items-center gap-1 shadow">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Photo Ready
              </span>
              <button
                type="button"
                onClick={() => openCamera()}
                className="absolute bottom-2.5 right-2.5 px-3 py-1.5 rounded-xl bg-white/95 text-slate-900 text-xs font-bold shadow flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retake</span>
              </button>
            </div>
          ) : cameraOn ? (
            <div className="relative w-full">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-[280px] object-cover"
              />
              <button
                type="button"
                onClick={flipCamera}
                className="absolute top-2.5 right-2.5 p-2 rounded-xl bg-black/60 text-white"
                title="Switch Camera"
              >
                <SwitchCamera className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 inset-x-0 flex justify-center">
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="btn-sankranti px-5 py-2.5 rounded-full text-xs font-bold flex items-center gap-2 border-2 border-white"
                >
                  <Camera className="w-4 h-4" />
                  <span className="font-telugu">ఫోటో తీయండి (Capture)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center space-y-3 bg-[#F4F8F3] w-full">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center">
                <Camera className="w-6 h-6 text-orange-500" />
              </div>
              <p className="text-xs text-slate-600 font-telugu">
                మొబైల్ కెమెరాతో డైరెక్ట్‌గా ఫోటో తీయండి
              </p>
              <button
                type="button"
                onClick={() => openCamera()}
                disabled={cameraLoading}
                className="btn-sankranti px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2"
              >
                {cameraLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
                <span>Open Camera</span>
              </button>
            </div>
          )}
        </div>

        {cameraError && (
          <p className="text-xs text-rose-600 flex items-start gap-1.5 font-telugu">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{cameraError}</span>
          </p>
        )}

        <canvas ref={canvasRef} className="hidden" />
      </div>

      {/* 3. CURRENT LOCATION (STATIC SNAPSHOT — NO BIG MAP) */}
      <div className="bg-white rounded-2xl border border-[#DCE8DA] p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-bold text-slate-700 font-telugu flex items-center gap-1.5">
            <Crosshair className="w-4 h-4 text-[#1F6E3C]" />
            <span>3. ప్రస్తుత లొకేషన్ (Current Location) *</span>
          </label>

          <button
            type="button"
            onClick={fetchCurrentLocationOnce}
            disabled={locLoading}
            className="btn-green px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            {locLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" />
            )}
            <span>Get Location</span>
          </button>
        </div>

        {currentLocation ? (
          <div className="flex items-center justify-between bg-[#EDF7EC] border border-[#C6E3C3] rounded-xl px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[#1F6E3C] text-xs font-bold">
              <Lock className="w-3.5 h-3.5" />
              <span>Location Captured</span>
            </div>
            <span className="font-mono text-[11px] font-bold text-slate-700">
              {currentLocation.latitude}, {currentLocation.longitude}
            </span>
          </div>
        ) : (
          <p className="text-xs text-slate-500 bg-[#F4F8F3] border border-dashed border-[#CFE0CC] rounded-xl p-3 text-center font-telugu">
            “Get Location” నొక్కి ప్రస్తుత లొకేషన్ తీసుకోండి (లైవ్ లొకేషన్ కాదు).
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
  );
}
