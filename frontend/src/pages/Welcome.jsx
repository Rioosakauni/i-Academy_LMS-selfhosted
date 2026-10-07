import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { GraduationCap, Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { api, formatErr } from "@/lib/api";

export default function Welcome() {
  const { me, setMe, logout } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/auth/start-member");
      setMe(data);
      navigate("/member/profile");
    } catch (e) {
      toast.error(formatErr(e));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-lg animate-fade-up rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10" data-testid="welcome-card">
        <p className="text-xs font-bold tracking-widest text-amber-600">WELCOME</p>
        <h1 className="mt-2 text-2xl font-extrabold text-slate-900 sm:text-3xl">ようこそ、i-academyへ</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          {me.email} でログインしています。<br />
          メンバーとして学びを始める場合は、下のボタンを押してください。
        </p>
        <button onClick={start} disabled={busy} data-testid="welcome-start-member-button"
          className="mt-8 flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-6 py-3.5 font-bold text-white transition-transform hover:scale-[1.02] disabled:opacity-60">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <GraduationCap className="h-5 w-5" />} メンバーとして始める
        </button>
        <p className="mt-6 rounded-xl bg-slate-50 p-4 text-xs leading-relaxed text-slate-500" data-testid="welcome-staff-note">
          メンター・管理者の権限は自己選択できません。事前に登録されたメールアドレスでログインすると自動的に付与されます。
          登録が必要な場合は管理者にお問い合わせください。
        </p>
        <button onClick={async () => { await logout(); navigate("/"); }} data-testid="welcome-logout-button"
          className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-900">
          <LogOut className="h-4 w-4" /> ログアウト
        </button>
      </div>
    </div>
  );
}
