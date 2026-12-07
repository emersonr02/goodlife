import "./styles.css";
import { createRoot } from "react-dom/client";
import { initializeApp } from "firebase/app";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { useEffect, useMemo, useState } from "react";
import { createDb } from "./db.js";
import { App } from "./App.jsx";
import { ToastProvider } from "./ui/Toast.jsx";

const firebaseApp = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
});
// Offline cache: records made without network stay on the device and sync later.
const firestore = initializeFirestore(firebaseApp, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
const auth = getAuth(firebaseApp);

function Root() {
  const [user, setUser] = useState(undefined);
  const [error, setError] = useState("");
  useEffect(() => onAuthStateChanged(auth, u => setUser(u || null)), []);
  const db = useMemo(() => (user ? createDb(firestore, user.uid) : null), [user && user.uid]);

  if (user === undefined) return <div className="splash"><img src="/icon-192.png" alt="" width="56" height="56" /></div>;
  if (!user) {
    return (
      <section className="login">
        <div className="login-card">
          <img src="/icon-192.png" alt="" width="64" height="64" />
          <h1>GoodLife</h1>
          <p className="muted">Rotina, finanças, saúde e alimentação num só sítio.</p>
          <button className="btn primary" type="button" onClick={async () => {
            setError("");
            try { await signInWithPopup(auth, new GoogleAuthProvider()) }
            catch (e) { setError("Não foi possível entrar. Tenta de novo." + (e && e.code ? " (" + e.code + ")" : "")) }
          }}>Entrar com Google</button>
          {error && <p className="small" style={{ color: "var(--bad)" }}>{error}</p>}
        </div>
      </section>
    );
  }
  return <App db={db} user={{ uid: user.uid, email: user.email, name: user.displayName }} onSignOut={() => signOut(auth)} />;
}

createRoot(document.getElementById("root")).render(<ToastProvider><Root /></ToastProvider>);
