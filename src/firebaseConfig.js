// Firebase web config. These values are public by design (they ship inside every web build);
// access to data is protected by firestore.rules, not by hiding this object.
// Environment variables (VITE_FIREBASE_*) override them, e.g. to point at another project.
const env = import.meta.env;
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || "AIzaSyBtHgtkO_Ue4VgS_v_WimD5lvkC33Msovw",
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || "goodlife-49327.firebaseapp.com",
  projectId: env.VITE_FIREBASE_PROJECT_ID || "goodlife-49327",
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || "goodlife-49327.firebasestorage.app",
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || "781749145204",
  appId: env.VITE_FIREBASE_APP_ID || "1:781749145204:web:2770c42672963814c44b21"
};
