import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { routeAfterLogin } from "@/components/LoginDialog";
import { api, formatErr } from "@/lib/api";

const ERRORS = {
  domain: "このGoogleアカウントではログインできません。大学のGoogleアカウントでログインしてください。",
  google: "Googleログインに失敗しました。もう一度お試しください。",
};

// Googleログイン後、バックエンドがセッションCookieを発行してから
// /dashboard#login=google（失敗時は /#login_error=理由）へ戻してくる。
export default function AuthCallback() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setMe } = useAuth();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;
    const params = new URLSearchParams(location.hash.slice(1));
    const intent = sessionStorage.getItem("login_intent");
    sessionStorage.removeItem("login_intent");
    const loginError = params.get("login_error");
    if (loginError) {
      toast.error(ERRORS[loginError] || ERRORS.google);
      navigate("/", { replace: true });
      return;
    }
    (async () => {
      try {
        const { data } = await api.get("/auth/me");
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
