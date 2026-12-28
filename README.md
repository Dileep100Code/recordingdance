# Recording Dance 2027 – Mobile Visit & Upload App

A clean, bright, mobile-only web app focused exclusively on **Visit** and **Upload** for Sankranti 2027 recording dance locations — no login, no admin portal, no clutter.

## Features
- **Visit (`చూడండి`)**: Browse 2027 AP Sankranti village hubs + real camera-uploaded village spots, search village-by-village to automatically see **Nearby Villages** with km distance, and open Google Maps directions in one tap.
- **Upload (`అప్‌లోడ్`)**: No login required. Just 3 fields:
  1. **Village Name** (`గ్రామం పేరు`)
  2. **Camera Photo** (strictly live device camera capture via `MediaDevices.getUserMedia` + canvas; no gallery upload)
  3. **Current Location** (static one-shot GPS coordinates via `navigator.geolocation.getCurrentPosition`, not continuous live tracking)

## Local Quick Start
1. Backend: `backend\.venv\Scripts\uvicorn.exe app.main:app --app-dir backend --host 127.0.0.1 --port 8000`
2. Frontend: `npm --prefix frontend run dev`
3. Open `http://127.0.0.1:5173/`
