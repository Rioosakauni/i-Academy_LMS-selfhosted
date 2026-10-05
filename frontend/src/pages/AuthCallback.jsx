import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { routeAfterLogin } from "@/components/LoginDialog";
import { api, formatErr } from "@/lib/api";

export default function AuthCallback() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setMe } = useAuth();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;
    const sessionId = new URLSearchParams(location.hash.slice(1)).get("session_id");
    const intent = sessionStorage.getItem("login_intent");
    sessionStorage.removeItem("login_intent");
    (async () => {
      try {
        const { data } = await api.post("/auth/google/session", { session_id: sessionId });
        const to = await routeAfterLogin(data, intent, setMe);
        navigate(to, { replace: true });
      } catch (e) {
        toast.error(formatErr(e));
        setMe(false);
        navigate("/", { replace: true });
      }
    })();
  }, [location.hash, navigate, setMe]);

  return null;
}
