import { createContext, useCallback, useContext, useRef, useState } from "react";

const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [msg, setMsg] = useState("");
  const [action, setAction] = useState(null);
  const timer = useRef(null);
  // An optional action (like "Desfazer") keeps the message up a little longer.
  const show = useCallback((text, act) => {
    setMsg(text); setAction(act || null);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { setMsg(""); setAction(null) }, act ? 6000 : 3200);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast" role="status" hidden={!msg}>{msg}{action && <button type="button" className="toast-act" onClick={() => { action.run(); setMsg(""); setAction(null) }}>{action.label}</button>}</div>
    </ToastContext.Provider>
  );
}
