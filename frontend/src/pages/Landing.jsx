import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Building2, ChevronsDown, GraduationCap, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { LoginDialog } from "@/components/LoginDialog";
import { homeFor } from "@/lib/api";

export default function Landing() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const [intent, setIntent] = useState(null);

  return (
    <div className="relative h-screen w-full overflow-hidden bg-slate-950">
      <img src="/images/hero.jpeg" alt="森を歩くメンバー" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/25 to-black/70" />
      <div className="relative z-10 flex h-full flex-col items-center justify-center px-6 text-center text-white">
        <h1 className="animate-fade-up font-heading text-4xl font-extrabold tracking-tight drop-shadow-lg sm:text-6xl lg:text-7xl" data-testid="landing-title">
          いっしょに、やってみる？
        </h1>
        <p className="mt-8 max-w-2xl animate-fade-up text-sm leading-relaxed text-white/90 drop-shadow sm:text-lg" style={{ animationDelay: "0.1s" }}>
          I-academy はともにアイデアを具体化し、試行錯誤しながら、<br className="hidden sm:block" />
          社会に新しい価値を実現することにチャレンジできる場です。
        </p>
        <p className="mt-10 animate-fade-up text-base font-medium text-white/90 drop-shadow sm:text-lg" style={{ animationDelay: "0.2s" }}>
          知らない自分に会いにいこう。
        </p>
        <div className="mt-10 flex animate-fade-up flex-col gap-3 sm:flex-row" style={{ animationDelay: "0.3s" }}>
          {me ? (
            <button onClick={() => navigate(homeFor(me))} data-testid="landing-continue-button"
              className="flex items-center justify-center gap-2 rounded-full bg-white px-8 py-3.5 text-base font-bold text-slate-900 transition-transform hover:scale-105">
              マイページへ進む <ArrowRight className="h-5 w-5" />
            </button>
          ) : (
            <>
              <button onClick={() => setIntent("member")} data-testid="landing-member-button"
                className="flex items-center justify-center gap-2 rounded-full bg-white px-8 py-3.5 text-base font-bold text-slate-900 transition-transform hover:scale-105">
                <GraduationCap className="h-5 w-5" /> メンバーとして始める
              </button>
              <button onClick={() => setIntent("mentor")} data-testid="landing-mentor-button"
                className="flex items-center justify-center gap-2 rounded-full border border-white/70 px-8 py-3.5 text-base font-bold text-white backdrop-blur-sm transition-colors hover:bg-white/10">
                <Users className="h-5 w-5" /> メンターとして始める
              </button>
              <button onClick={() => setIntent("startup")} data-testid="landing-startup-button"
                className="flex items-center justify-center gap-2 rounded-full border border-white/70 px-8 py-3.5 text-base font-bold text-white backdrop-blur-sm transition-colors hover:bg-white/10">
                <Building2 className="h-5 w-5" /> スタートアップとして申請
              </button>
            </>
          )}
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-6 z-10 flex flex-col items-center text-white/80">
        <ChevronsDown className="h-5 w-5 animate-bounce" />
        <span className="text-xs font-semibold tracking-widest">Scroll</span>
      </div>
      <LoginDialog open={!!intent} intent={intent} onOpenChange={(o) => !o && setIntent(null)} />
    </div>
  );
}
