import { api } from "./api";

const CHOICE_KEY = "sankranti2027_notif_choice";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getSavedNotificationChoice() {
  return localStorage.getItem(CHOICE_KEY) || "";
}

export function setSavedNotificationChoice(choice) {
  localStorage.setItem(CHOICE_KEY, choice);
}

export function isNotificationSupported() {
  return typeof window !== "undefined" && "Notification" in window;
}

export function isNotificationGranted() {
  return isNotificationSupported() && window.Notification.permission === "granted";
}

export async function registerPushServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;
    return reg;
  } catch {
    return null;
  }
}

export async function showSystemDisplayNotification(title, body, tag = "sankranti-2027") {
  if (!isNotificationGranted()) return false;
  const options = {
    body,
    icon: "/images/sankranti-logo.jpg",
    badge: "/images/sankranti-logo.jpg",
    image: "/images/sankranti-logo.jpg",
    tag,
    renotify: true,
    vibrate: [180, 80, 180],
    data: { url: "/" },
  };
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg && typeof reg.showNotification === "function") {
      await reg.showNotification(title, options);
      return true;
    }
    new window.Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

/**
 * Requests browser/mobile display notification permission (no phone number needed),
 * registers the Service Worker, subscribes via Web Push VAPID, and saves to backend.
 */
export async function enableMobileNotifications() {
  if (!isNotificationSupported()) {
    return {
      ok: false,
      reason:
        "Mobile notifications require Chrome on Android, or on iPhone tap Share → Add to Home Screen first.",
    };
  }

  let permission = window.Notification.permission;
  if (permission !== "granted") {
    permission = await window.Notification.requestPermission();
  }

  if (permission !== "granted") {
    setSavedNotificationChoice("denied");
    return {
      ok: false,
      reason:
        "నోటిఫికేషన్ అనుమతి నిరాకరించబడింది. బ్రౌజర్ సెట్టింగ్స్‌లో Notifications Allow చేయండి.",
    };
  }

  setSavedNotificationChoice("accepted");

  const reg = await registerPushServiceWorker();
  let pushSubscribed = false;

  if (reg && "pushManager" in reg) {
    try {
      const vapid = await api.getVapidPublicKey();
      if (vapid?.enabled && vapid.public_key) {
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapid.public_key),
          });
        }
        const subJson = sub.toJSON();
        if (subJson?.endpoint && subJson?.keys?.p256dh && subJson?.keys?.auth) {
          await api.subscribePush({
            endpoint: subJson.endpoint,
            keys: {
              p256dh: subJson.keys.p256dh,
              auth: subJson.keys.auth,
            },
          });
          pushSubscribed = true;
        }
      }
    } catch {
      // Even if background pushManager fails in a restricted WebView, foreground display notifications still work
    }
  }

  // Send immediate welcome display notification so user sees it working right on their phone
  await showSystemDisplayNotification(
    "🔔 Sankranti 2027 Notifications Active!",
    "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయిన వెంటనే మీ మొబైల్‌లో అలర్ట్ వస్తుంది!",
    "sankranti-welcome"
  );

  return { ok: true, pushSubscribed };
}

export async function syncExistingPushSubscription() {
  if (!isNotificationGranted()) return;
  const reg = await registerPushServiceWorker();
  if (!reg || !("pushManager" in reg)) return;
  try {
    const vapid = await api.getVapidPublicKey();
    if (!vapid?.enabled || !vapid.public_key) return;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid.public_key),
      });
    }
    const subJson = sub.toJSON();
    if (subJson?.endpoint && subJson?.keys?.p256dh && subJson?.keys?.auth) {
      await api.subscribePush({
        endpoint: subJson.endpoint,
        keys: { p256dh: subJson.keys.p256dh, auth: subJson.keys.auth },
      });
    }
  } catch {
    // non-fatal
  }
}
