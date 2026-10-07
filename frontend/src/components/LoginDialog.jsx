import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { api, formatErr, homeFor } from "@/lib/api";

export const routeAfterLogin = async (data, intent, setMe) => {
  if (intent === "member" && !data.roles.includes("member")) {
    data = (await api.post("/auth/start-member")).data;
  }
  setMe(data);
  if (intent === "mentor" && !data.roles.includes("mentor")) {
    toast.error("このアカウントはメンターとして登録されていません。管理者にお問い合わせください。");
  }
  if (intent === "member") return data.profile_complete ? "/member/courses" : "/member/profile";
  if (intent === "startup") return "/startup";
  return homeFor(data);
};

const GoogleButton = ({ intent }) => {
  const go = () => {
    sessionStorage.setItem("login_intent", intent);
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    const redirectUrl = window.location.origin + "/dashboard";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  };
  return (
    <button onClick={go} data-testid="login-google-button"
      className="flex w-full items-center justify-center gap-3 rounded-full bg-slate-900 px-6 py-3 text-sm font-bold text-white transition-transform hover:scale-[1.02]">
      <svg viewBox="0 0 24 24" className="h-4 w-4"><path fill="#fff" d="M21.35 11.1H12v2.98h5.35c-.23 1.4-1.66 4.1-5.35 4.1-3.22 0-5.85-2.67-5.85-5.96S8.78 6.26 12 6.26c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.7 3.72 14.56 2.8 12 2.8 6.92 2.8 2.8 6.92 2.8 12s4.12 9.2 9.2 9.2c5.31 0 8.83-3.73 8.83-8.99 0-.6-.07-1.06-.15-1.51z" /></svg>
      Googleでログイン
    </button>
  );
};

export const LoginDialog = ({ open, onOpenChange, intent }) => {
  const { setMe } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.email.trim() || !form.password) return setError("メールアドレスとパスワードを入力してください");
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post("/auth/login", form);
      navigate(await routeAfterLogin(data, intent, setMe));
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl" data-testid="login-dialog">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">{intent === "mentor" ? "メンターとしてログイン" : intent === "startup" ? "スタートアップとしてログイン・申請" : "メンバーとしてログイン"}</DialogTitle>
          <DialogDescription>
            {intent === "mentor" ? "メンター権限は、事前に登録されたメールアドレスにのみ付与されます。" : intent === "startup" ? "ログイン後に申請フォームが表示されます。管理者の承認後に公開されます（メンバーとは別のアカウントを使ってください）。" : "大学のGoogleアカウントでログインしてください。"}
          </DialogDescription>
        </DialogHeader>
        <GoogleButton intent={intent} />
        <div className="my-1 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />または登録済みアカウント<span className="h-px flex-1 bg-slate-200" /></div>
        <form onSubmit={submit} className="space-y-3" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="login-email">メールアドレス</Label>
            <Input id="login-email" type="email" autoComplete="email" value={form.email} data-testid="login-email-input"
              onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="login-password">パスワード</Label>
            <Input id="login-password" type="password" autoComplete="current-password" value={form.password} data-testid="login-password-input"
              onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          {error && <p className="text-sm font-medium text-red-600" data-testid="login-error">{error}</p>}
          <button type="submit" disabled={busy} data-testid="login-submit-button"
            className="flex w-full items-center justify-center gap-2 rounded-full border border-slate-300 px-6 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} メールアドレスでログイン
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
};
