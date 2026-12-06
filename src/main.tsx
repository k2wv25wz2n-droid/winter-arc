import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { onAuthStateChanged, type User } from "firebase/auth";
import App from "./App";
import AuthScreen from "./AuthScreen";
import { auth } from "./firebase";
import "./index.css";

declare const __APP_VERSION__: string;

function UpdateNotice() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    let active = true;
    let checking = false;
    async function check() {
      if (checking) return;
      checking = true;
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (active && typeof data.version === "string" && Date.parse(data.version) > Date.parse(__APP_VERSION__)) setAvailable(true);
      } catch { /* Offline: retry at the next check. */ }
      finally { checking = false; }
    }
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    void check();
    const timer = window.setInterval(check, 300000);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, []);
  if (!available) return null;
  return <aside role="status" style={{ position: "fixed", top: "max(12px, env(safe-area-inset-top))", left: "50%", transform: "translateX(-50%)", width: "calc(100% - 24px)", maxWidth: 480, boxSizing: "border-box", zIndex: 10000, background: "#202020", color: "#fff", border: "1px solid #666", borderRadius: 12, padding: 14, boxShadow: "0 6px 24px #0008" }}>
    <strong>Update verfügbar</strong>
    <p style={{ fontSize: 13, margin: "6px 0 12px" }}>Speichere zuerst deine aktuellen Eingaben.</p>
    <button type="button" style={{ width: "100%", padding: 12, border: 0, borderRadius: 8, background: "#fff", color: "#111", fontWeight: 700 }} onClick={() => {
      if (!window.confirm("Sind alle Eingaben gespeichert? Die App wird neu geladen.")) return;
      const url = new URL(window.location.href);
      url.searchParams.set("update", String(Date.now()));
      window.location.replace(url.toString());
    }}>Jetzt aktualisieren</button>
  </aside>;
}

function Root() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    }, (error) => {
      console.error("Firebase-Anmeldung:", error);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);
  if (loading) return <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#090909", color: "#aaa", fontFamily: "sans-serif", letterSpacing: "2px" }}>WINTER ARC</div>;
  return <>{user ? <App /> : <AuthScreen />}<UpdateNotice /></>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><Root /></StrictMode>);
