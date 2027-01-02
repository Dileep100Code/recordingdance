import { api } from "./api";

const CHOICE_KEY = "sankranti2027_notif_choice";

export const ANDROID_APK_URL =
  "https://github.com/Dileep100Code/recordingdance/releases/download/app-latest/Sankranti2027.apk";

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

function getNativeBridge() {
  try {
    if (typeof window === "undefined") return null;
    if (window.SankrantiAndroid && window.SankrantiAndroid.isNativeApp()) {
      return window.SankrantiAndroid;
    }
    if (window.SankrantiIOS && window.SankrantiIOS.isNativeApp()) {
      return window.SankrantiIOS;
    }
    return null;
  } catch {
    return null;
  }
}

export function isNativeMobileApp() {
  return Boolean(getNativeBridge());
}

export function isNativeAndroidApp() {
  return isNativeMobileApp();
}

export function openNativeNotificationSettings() {
  const bridge = getNativeBridge();
  if (bridge && typeof bridge.openNotificationSettings === "function") {
    bridge.openNotificationSettings();
    return true;
  }
  return false;
}

export function getSavedNotificationChoice() {
  try {
    return localStorage.getItem(CHOICE_KEY) || "";
  } catch {
    return "";
  }
}

export function setSavedNotificationChoice(choice) {
  try {
    localStorage.setItem(CHOICE_KEY, choice);
  } catch {
    // ignore storage errors
  }
}

export function isNotificationSupported() {
  if (isNativeAndroidApp()) return true;
  return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationPermissionState() {
  const bridge = getNativeBridge();
  if (bridge) {
    try {
      return bridge.getNotificationPermission() || "default";
    } catch {
      return "default";
    }
  }
  if (!isNotificationSupported()) return "unsupported";
  return window.Notification.permission; // "default" | "granted" | "denied"
}

export function isNotificationGranted() {
  return getNotificationPermissionState() === "granted";
}

export async function registerPushServiceWorker() {
  if (isNativeAndroidApp()) return null;
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration("/");
    if (existing) {
      return existing;
    }
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    return reg;
  } catch {
    return null;
  }
}

export async function showSystemDisplayNotification(title, body, tag = "sankranti-2027") {
  const bridge = getNativeBridge();
  if (bridge) {
    try {
      return Boolean(bridge.showNotification(title, body, tag));
    } catch {
      return false;
    }
  }

  if (!isNotificationGranted()) return false;
  const options = {
    body,
    icon: "/images/icon-192.png",
    badge: "/images/icon-192.png",
    image: "/images/sankranti-logo.jpg",
    tag,
    renotify: true,
    vibrate: [180, 80, 180],
    data: { url: "/" },
  };
  try {
    const reg =
      (await navigator.serviceWorker?.getRegistration?.("/")) ||
      (await navigator.serviceWorker?.ready);
    if (reg && typeof reg.showNotification === "function") {
      await reg.showNotification(title, options);
      return true;
    }
  } catch {
    // fall through to window.Notification on desktop browsers
  }
  try {
    new window.Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export async function syncExistingPushSubscription() {
  if (isNativeAndroidApp()) return true;
  if (!isNotificationGranted()) return false;
  const reg = await registerPushServiceWorker();
  if (!reg) return false;
  try {
    const readyReg = (await navigator.serviceWorker.ready) || reg;
    if (!("pushManager" in readyReg)) return false;

    const vapid = await api.getVapidPublicKey();
    if (!vapid?.enabled || !vapid.public_key) return false;

    let sub = await readyReg.pushManager.getSubscription();
    if (!sub) {
      sub = await readyReg.pushManager.subscribe({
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
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * MUST be called directly inside a user click handler!
 * - Inside the downloaded Sankranti 2027 Android APK: invokes Android's native
 *   POST_NOTIFICATIONS runtime dialog (completely independent of Chrome!).
 * - Inside browser / PWA: calls Notification.requestPermission() synchronously FIRST.
 */
export function requestMobileNotificationPermissionDirect() {
  // 1. Native Android APK or Native iOS App path — real OS Allow popup!
  const bridge = getNativeBridge();
  if (bridge) {
    return new Promise((resolve) => {
      let settled = false;
      const prevHandler = window.__onSankrantiNativePermission;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          const st = getNotificationPermissionState();
          resolve({
            ok: st === "granted",
            state: st,
            native: true,
            reason:
              st === "granted"
                ? ""
                : "Please allow Notifications in the system popup or App Settings.",
          });
        }
      }, 15000);

      window.__onSankrantiNativePermission = (newState) => {
        if (typeof prevHandler === "function") {
          try {
            prevHandler(newState);
          } catch {
            // ignore
          }
        }
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          if (newState === "granted") {
            setSavedNotificationChoice("accepted");
            resolve({ ok: true, state: "granted", native: true });
          } else {
            setSavedNotificationChoice("denied");
            resolve({
              ok: false,
              state: newState || "denied",
              native: true,
              reason:
                "Notifications are turned off. Please enable Notifications in the popup or App Settings.",
            });
          }
        }
      };

      try {
        bridge.requestNotificationPermission();
      } catch {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({
            ok: false,
            state: getNotificationPermissionState(),
            native: true,
            reason: "Unable to open mobile notification prompt.",
          });
        }
      }
    });
  }

  // 2. Browser / PWA path
  if (!isNotificationSupported()) {
    return Promise.resolve({
      ok: false,
      state: "unsupported",
      needsApkDownload: true,
      reason:
        "Download the Sankranti 2027 Android App (.apk) or add to Home Screen on iPhone for notifications.",
    });
  }

  const current = window.Notification.permission;

  if (current === "granted") {
    setSavedNotificationChoice("accepted");
    return syncExistingPushSubscription().then((pushSubscribed) =>
      showSystemDisplayNotification(
        "🔔 Sankranti 2027 Notifications Active!",
        "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయిన వెంటనే మీ మొబైల్‌లో అలర్ట్ వస్తుంది!",
        "sankranti-welcome"
      ).then(() => ({ ok: true, state: "granted", pushSubscribed }))
    );
  }

  // Browser already permanently blocked notifications -> guide straight to Android APK download!
  if (current === "denied") {
    setSavedNotificationChoice("denied");
    return Promise.resolve({
      ok: false,
      state: "denied",
      needsApkDownload: true,
      reason:
        "Chrome blocked browser notifications. Download the Sankranti 2027 Android App (.apk) to get direct mobile notifications!",
    });
  }

  // Invoke Notification.requestPermission() SYNCHRONOUSLY ONCE inside the tap gesture
  const permPromise = new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };
    try {
      const maybePromise = window.Notification.requestPermission(done);
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(done).catch(() => done(window.Notification.permission));
      }
    } catch {
      done(window.Notification.permission);
    }
  });

  return permPromise.then(async (result) => {
    const finalState = result || window.Notification.permission;

    if (finalState === "granted") {
      setSavedNotificationChoice("accepted");
      const pushSubscribed = await syncExistingPushSubscription();
      await showSystemDisplayNotification(
        "🔔 Sankranti 2027 Notifications Active!",
        "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయిన వెంటనే మీ మొబైల్‌లో అలర్ట్ వస్తుంది!",
        "sankranti-welcome"
      );
      return { ok: true, state: "granted", pushSubscribed };
    }

    if (finalState === "denied") {
      setSavedNotificationChoice("denied");
      return {
        ok: false,
        state: "denied",
        needsApkDownload: true,
        reason:
          "Chrome blocked browser notifications. Download the Sankranti 2027 Android App (.apk) to get native Allow Notifications!",
      };
    }

    return {
      ok: false,
      state: "default",
      reason:
        "Please tap 'Allow' on the mobile popup when prompted to turn on notifications.",
    };
  });
}
