const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export function resolveMediaUrl(url) {
  if (!url) return "/images/vibe-stage.jpg";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("/images/")) {
    return url;
  }
  return `${API_BASE}${url}`;
}

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data.detail === "string"
        ? data.detail
        : Array.isArray(data.detail)
          ? data.detail.map((e) => e.msg).join(", ")
          : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export const api = {
  getUploadStatus: () => apiFetch("/api/upload-status"),

  getSpots: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch(`/api/spots${suffix}`);
  },

  searchByVillage: (q) =>
    apiFetch(`/api/spots/search?q=${encodeURIComponent(q.trim())}`),

  uploadSpot: (payload) =>
    apiFetch("/api/spots", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getVapidPublicKey: () => apiFetch("/api/push/vapid-public-key"),

  subscribePush: (subscription) =>
    apiFetch("/api/push/subscribe", {
      method: "POST",
      body: JSON.stringify(subscription),
    }),

  unsubscribePush: (endpoint) =>
    apiFetch("/api/push/unsubscribe", {
      method: "POST",
      body: JSON.stringify({ endpoint }),
    }),

  getTrafficAlerts: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch(`/api/traffic-alerts${suffix}`);
  },

  checkTrafficNear: (lat, lng, radiusM = 7000) =>
    apiFetch(
      `/api/traffic-alerts/check?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(
        lng
      )}&radius_m=${encodeURIComponent(radiusM)}`
    ),

  createTrafficAlert: (payload) =>
    apiFetch("/api/traffic-alerts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export function getGoogleMapsUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${lat},${lng}`
  )}&travelmode=driving`;
}
