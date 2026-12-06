import "./styles.css";
import { initializeApp } from "firebase/app";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { createDb } from "./db.js";
import { startApp } from "./app.js";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

const app = initializeApp(firebaseConfig);
// Offline cache: records made without network are kept on the device and synced later.
const firestore = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
const auth = getAuth(app);

const login = document.getElementById("login");
const shell = document.getElementById("shell");
const loginError = document.getElementById("login-error");
let started = false;

document.getElementById("login-google").addEventListener("click", async () => {
  loginError.hidden = true;
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (e) {
    loginError.textContent = "Não foi possível entrar. Tenta de novo." + (e && e.code ? " (" + e.code + ")" : "");
    loginError.hidden = false;
  }
});

document.addEventListener("click", e => {
  if (e.target.closest("[data-action=sign-out]")) signOut(auth).then(() => location.reload());
});

onAuthStateChanged(auth, user => {
  if (!user) {
    login.hidden = false;
    shell.hidden = true;
    return;
  }
  login.hidden = true;
  shell.hidden = false;
  window.__goodlifeUser = user.email || user.displayName || "";
  if (!started) {
    started = true;
    startApp(createDb(firestore, user.uid));
  }
});
