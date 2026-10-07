import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { BookOpen, Building2, ChevronDown, Compass, Database, GraduationCap, Handshake, Inbox, Layers, LineChart, LogOut, MessageSquare, NotebookPen, Package, Settings, Star, Tags, User, UserRoundSearch, Users } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/context/AuthContext";
import { api, formatErr } from "@/lib/api";

const TABS = {
  member: [
    { to: "/member/courses", label: "コース", icon: BookOpen, id: "courses" },
    { to: "/member/resources", label: "リソース", icon: Compass, id: "resources" },
    { to: "/member/profile", label: "プロフィール", icon: User, id: "profile" },
    { to: "/member/assessment", label: "アセスメント", icon: LineChart, id: "assessment" },
    { to: "/member/deliverables", label: "成果物", icon: Package, id: "deliverables" },
    { to: "/member/forum", label: "フォーラム", icon: MessageSquare, id: "forum" },
    { to: "/member/public-profile", label: "公開プロフィール", icon: UserRoundSearch, id: "public-profile" },
    { to: "/member/startups", label: "スタートアップ", icon: Building2, id: "startups" },
    { to: "/member/matches", label: "マッチング", icon: Handshake, id: "matches" },
    { to: "/member/ratings", label: "評価する", icon: Star, id: "member-ratings" },
  ],
  startup: [
    { to: "/startup", label: "団体プロフィール", icon: Building2, id: "startup-home", end: true },
    { to: "/startup/members", label: "メンバー", icon: UserRoundSearch, id: "startup-members" },
    { to: "/startup/matches", label: "マッチング", icon: Handshake, id: "startup-matches" },
  ],
  mentor: [
    { to: "/mentor", label: "進捗ダッシュボード", icon: Users, id: "members", end: true },
    { to: "/mentor/reflections", label: "振り返りデータ", icon: NotebookPen, id: "reflections" },
    { to: "/mentor/ratings", label: "おすすめ度", icon: Star, id: "ratings" },
    { to: "/mentor/consultations", label: "相談一覧", icon: Inbox, id: "consultations" },
    { to: "/mentor/resources", label: "リソース管理", icon: Compass, id: "mentor-resources" },
    { to: "/mentor/forum", label: "フォーラム", icon: MessageSquare, id: "mentor-forum" },
    { to: "/mentor/member-ratings", label: "メンバーからの評価", icon: Star, id: "mentor-member-ratings" },
  ],
  admin: [
    { to: "/admin", label: "メンター・管理者", icon: Settings, id: "staff", end: true },
    { to: "/admin/resources", label: "リソース", icon: Compass, id: "admin-resources" },
    { to: "/admin/startups", label: "スタートアップ・通報", icon: Building2, id: "admin-startups" },
    { to: "/admin/tags", label: "タグ", icon: Tags, id: "admin-tags" },
    { to: "/admin/courses", label: "講座", icon: BookOpen, id: "admin-courses" },
    { to: "/admin/masters", label: "マスタ", icon: Layers, id: "admin-masters" },
    { to: "/admin/data", label: "AI・データ", icon: Database, id: "admin-data" },
  ],
};

const ModeToggle = ({ mode }) => {
  const { me, setMe } = useAuth();
  const navigate = useNavigate();
  if (!me.roles.includes("mentor")) return null;
  const toMember = async () => {
    try {
      const data = me.roles.includes("member") ? me : (await api.post("/auth/start-member")).data;
      setMe(data);
      navigate(data.profile_complete ? "/member/courses" : "/member/profile");
    } catch (e) {
      toast.error(formatErr(e));
    }
  };
  const cls = (active) =>
    `flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold transition-colors ${active ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-900"}`;
  return (
    <div className="flex rounded-full bg-slate-100 p-1" data-testid="mode-toggle">
      <button className={cls(mode === "member")} onClick={toMember} aria-label="メンバー画面" data-testid="mode-toggle-member">
        <GraduationCap className="h-4 w-4" /> <span className="hidden sm:inline">メンバー</span>
      </button>
      <button className={cls(mode === "mentor")} onClick={() => navigate("/mentor")} aria-label="メンター画面" data-testid="mode-toggle-mentor">
        <Users className="h-4 w-4" /> <span className="hidden sm:inline">メンター</span>
      </button>
      {me.roles.includes("admin") && (
        <button className={cls(mode === "admin")} onClick={() => navigate("/admin/courses")} aria-label="管理画面" data-testid="mode-toggle-admin">
          <Settings className="h-4 w-4" /> <span className="hidden sm:inline">管理</span>
        </button>
      )}
    </div>
  );
};

const UserMenu = () => {
  const { me, logout } = useAuth();
  const navigate = useNavigate();
  const label = me.org_name || me.member_name || me.name || me.email;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex max-w-[120px] items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 sm:max-w-[180px] sm:px-4" data-testid="user-menu-trigger">
          <span className="truncate">{label}</span> <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <div className="truncate text-sm font-semibold" data-testid="user-menu-name">{me.name || label}</div>
          <div className="truncate text-xs text-slate-500" data-testid="user-menu-email">{me.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {me.roles.includes("admin") && (
          <DropdownMenuItem onClick={() => navigate("/admin")} data-testid="user-menu-admin">
            <Settings className="mr-2 h-4 w-4" /> 管理画面
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={async () => { await logout(); navigate("/"); }} data-testid="user-menu-logout">
          <LogOut className="mr-2 h-4 w-4" /> ログアウト
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export const AppShell = ({ mode }) => (
  <div className="min-h-screen">
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <NavLink to="/dashboard" className="flex items-center gap-2.5" data-testid="header-logo">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white"><GraduationCap className="h-5 w-5" /></span>
          <span className="hidden leading-none min-[400px]:block">
            <span className="block text-lg font-extrabold tracking-tight text-slate-900">I-academy</span>
            <span className="block text-[10px] font-bold tracking-[0.12em] text-amber-600">ENTREPRENEURSHIP</span>
          </span>
        </NavLink>
        <div className="flex items-center gap-2 sm:gap-3">
          <UserMenu />
          <ModeToggle mode={mode} />
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-slate-200" data-testid={`${mode}-tabs`}>
        {TABS[mode].map(({ to, label, icon: Icon, id, end }) => (
          <NavLink key={to} to={to} end={end} data-testid={`tab-${id}`}
            className={({ isActive }) => `flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold transition-colors ${isActive ? "border-amber-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            <Icon className="h-4 w-4" /> {label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </main>
  </div>
);
