import "@fontsource-variable/figtree";
import "@fontsource-variable/unbounded";
import "./styles.css";
import "./ui/ui.css";
import { createRoot } from "react-dom/client";
import { initializeApp } from "firebase/app";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";
import {
  EmailAuthProvider, GoogleAuthProvider, getAuth, indexedDBLocalPersistence, initializeAuth, linkWithCredential,
  onAuthStateChanged, sendPasswordResetEmail, signInWithCredential, signInWithEmailAndPassword, signInWithPopup, signOut
} from "firebase/auth";
import { useEffect, useMemo, useState } from "react";
import { createDb } from "./db.js";
import { createLocalDb, clearLocalDb } from "./data/localDb.js";
import { firebaseConfig } from "./firebaseConfig.js";
import { App } from "./App.jsx";
import { ToastProvider } from "./ui/Toast.jsx";
import { initNative, isNative } from "./native/bridge.js";

const firebaseApp = initializeApp(firebaseConfig);
// Offline cache: records made without network stay on the device and sync later.
// Empty optional fields (undefined) are dropped instead of failing the whole write.
const firestore = initializeFirestore(firebaseApp, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  ignoreUndefinedProperties: true,
  // The Android WebView can hold Firestore's streaming connection open without data ever
  // arriving; long polling is slower to start but always gets through.
  ...(isNative() ? { experimentalForceLongPolling: true } : {})
});
// In the Android app the web sign-in popup is blocked by Google, so the session is kept in
// IndexedDB and Google sign-in goes through the phone's own account picker (see googleSignIn).
const auth = isNative() ? initializeAuth(firebaseApp, { persistence: indexedDBLocalPersistence }) : getAuth(firebaseApp);

async function googleSignIn() {
  if (!isNative()) return signInWithPopup(auth, new GoogleAuthProvider());
  const { FirebaseAuthentication } = await import("@capacitor-firebase/authentication");
  const r = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true });
  const idToken = r && r.credential && r.credential.idToken;
  if (!idToken) throw Object.assign(new Error("no token"), { code: "auth/popup-closed-by-user" });
  return signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
}
async function signOutAll() {
  if (isNative()) { try { const { FirebaseAuthentication } = await import("@capacitor-firebase/authentication"); await FirebaseAuthentication.signOut() } catch {} }
  return signOut(auth);
}
const ICON = import.meta.env.BASE_URL + "icon-192.png";
initNative();

const AUTH_ERRORS = {
  "auth/invalid-credential": "Email ou palavra-passe errados.",
  "auth/wrong-password": "Email ou palavra-passe errados.",
  "auth/user-not-found": "Não existe conta com esse email.",
  "auth/too-many-requests": "Demasiadas tentativas. Espera um pouco.",
  "auth/network-request-failed": "Sem ligação à internet.",
  "auth/popup-closed-by-user": "A janela do Google foi fechada antes de terminar.",
  "auth/operation-not-allowed": "O login por email ainda não está ativo no Firebase (Authentication → Sign-in method → Email/Password)."
};
const authError = e => AUTH_ERRORS[e && e.code] || "Não foi possível entrar." + (e && e.code ? " (" + e.code + ")" : "");

const MODE_KEY = "goodlife-mode";
const isTestMode = () => { try { return localStorage.getItem(MODE_KEY) === "local" } catch (_) { return false } };
function setTestMode(on) { try { on ? localStorage.setItem(MODE_KEY, "local") : localStorage.removeItem(MODE_KEY) } catch (_) { /* ignore */ } location.reload() }

function Login() {
  const [mode, setMode] = useState("google");
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(fn) { setBusy(true); setMsg(""); try { await fn() } catch (e) { setMsg(authError(e)) } setBusy(false) }
  return (
    <section className="login">
      <div className="login-card">
        <img src={ICON} alt="" width="64" height="64" />
        <h1 className="wordmark">avida</h1>
        <p className="muted">A vida, com vontade. Rotina, dinheiro, comida e treino num só sítio.</p>
        {mode === "google" ? (
          <>
            <button className="btn primary" type="button" disabled={busy} onClick={() => run(googleSignIn)}>Entrar com Google</button>
            <button className="linklike small" onClick={() => setMode("email")}>Entrar com email e palavra-passe</button>
          </>
        ) : (
          <form className="f" style={{ width: "100%" }} onSubmit={e => { e.preventDefault(); run(() => signInWithEmailAndPassword(auth, email.trim(), pwd)) }}>
            <label className="fld">Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
            <label className="fld">Palavra-passe<input type="password" autoComplete="current-password" required value={pwd} onChange={e => setPwd(e.target.value)} /></label>
            <button className="btn primary" type="submit" disabled={busy}>Entrar</button>
            <button type="button" className="linklike small" onClick={() => email.trim() ? run(async () => { await sendPasswordResetEmail(auth, email.trim()); setMsg("Enviámos um email para definires a palavra-passe.") }) : setMsg("Escreve primeiro o teu email.")}>Esqueci-me da palavra-passe</button>
            <button type="button" className="linklike small" onClick={() => setMode("google")}>Voltar ao login com Google</button>
          </form>
        )}
        {msg && <p className="small" role="status">{msg}</p>}
        <div className="login-test">
          <button type="button" className="btn" onClick={() => setTestMode(true)}>Experimentar em modo de teste</button>
          <p className="muted small">Sem conta e sem internet: os dados ficam só neste aparelho. Podes importar a tua cópia de segurança para testar com os teus dados.</p>
        </div>
      </div>
    </section>
  );
}

function TestRoot() {
  const db = useMemo(() => createLocalDb(), []);
  const account = { testMode: true, leave: () => setTestMode(false), wipe: () => { clearLocalDb(); location.reload() } };
  return <App db={db} user={{ uid: "local", email: "modo de teste", name: "Modo de teste" }} account={account} onSignOut={() => setTestMode(false)} />;
}

function Root() {
  const [user, setUser] = useState(undefined);
  const [providersVersion, setProvidersVersion] = useState(0);
  useEffect(() => onAuthStateChanged(auth, u => setUser(u || null)), []);
  const db = useMemo(() => (user ? createDb(firestore, user.uid) : null), [user && user.uid]);
  const account = useMemo(() => user && ({
    email: user.email,
    hasPassword: user.providerData.some(p => p.providerId === "password"),
    linkPassword: async pwd => {
      await linkWithCredential(user, EmailAuthProvider.credential(user.email, pwd));
      await user.reload();
      setProvidersVersion(v => v + 1);
    }
  }), [user, providersVersion]);

  if (user === undefined) return <div className="splash"><img src={ICON} alt="" width="56" height="56" /></div>;
  if (!user) return <Login />;
  return <App db={db} user={{ uid: user.uid, email: user.email, name: user.displayName }} account={account} onSignOut={signOutAll} />;
}

createRoot(document.getElementById("root")).render(<ToastProvider>{isTestMode() ? <TestRoot /> : <Root />}</ToastProvider>);
