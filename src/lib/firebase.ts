import type { FirebaseApp } from "firebase/app";

// Browser-facing configuration only. The API key and VAPID key come strictly
// from VITE_* environment variables; never hard-code them in source.
const env = import.meta.env;

const firebaseConfig = {
  apiKey: (env.VITE_FIREBASE_API_KEY as string | undefined) ?? "",
  authDomain: (env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) ?? "javlin-1682b.firebaseapp.com",
  projectId: (env.VITE_FIREBASE_PROJECT_ID as string | undefined) ?? "javlin-1682b",
  storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) ?? "javlin-1682b.firebasestorage.app",
  messagingSenderId: (env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined) ?? "202143687700",
  appId: (env.VITE_FIREBASE_APP_ID as string | undefined) ?? "1:202143687700:web:c0a25a48911bdad2157301",
  measurementId: (env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined) ?? "G-GJEY9HP0QG",
};

export const FIREBASE_VAPID_KEY = (env.VITE_FIREBASE_VAPID_KEY as string | undefined) ?? "";


// Only the two optional SDKs use Firebase. Share one in-flight initialization
// when foreground delivery and notification registration start together.
async function loadApp(): Promise<FirebaseApp> {
  const {getApps, getApp, initializeApp} = await import("firebase/app");
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

let analyticsStarted = false;
export function initFirebaseAnalytics(): void {
  if (analyticsStarted || typeof window === "undefined" ||
      !firebaseConfig.apiKey || !firebaseConfig.measurementId) return;
  analyticsStarted = true;
  const start = async () => {
    try {
      const [app, analytics] = await Promise.all([loadApp(), import("firebase/analytics")]);
      if (await analytics.isSupported()) analytics.getAnalytics(app);
    } catch {
      // The site stays usable when analytics is unavailable.
    }
  };
  if ("requestIdleCallback" in window) window.requestIdleCallback(start, {timeout: 2500});
  else setTimeout(start, 1000);
}

async function loadMessaging() {
  const [app, sdk] = await Promise.all([loadApp(), import("firebase/messaging")]);
  if (!await sdk.isSupported()) return null;
  return {instance: sdk.getMessaging(app), getToken: sdk.getToken,
    deleteToken: sdk.deleteToken, onMessage: sdk.onMessage};
}
let pending: ReturnType<typeof loadMessaging> | undefined;
export async function getFirebaseMessaging() {
  if (!firebaseConfig.apiKey || typeof window === "undefined" ||
      !("serviceWorker" in navigator) || !("PushManager" in window) ||
      !("Notification" in window)) return null;
  pending ??= loadMessaging().catch(() => {
    pending = undefined;
    return null;
  });
  return pending;
}
