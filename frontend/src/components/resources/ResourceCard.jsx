import { ArrowUpRight, Building2, CalendarClock, CalendarDays, Coins, GraduationCap, Landmark, Target, Trophy } from "lucide-react";

export const RESOURCE_KINDS = {
  event: { label: "イベント", icon: CalendarDays, cls: "bg-amber-100 text-amber-800" },
  lecture: { label: "関連講義", icon: GraduationCap, cls: "bg-teal-100 text-teal-800" },
  municipal: { label: "自治体プログラム", icon: Landmark, cls: "bg-sky-100 text-sky-800" },
  fund: { label: "ファンド", icon: Coins, cls: "bg-emerald-100 text-emerald-800" },
  contest: { label: "コンテスト", icon: Trophy, cls: "bg-rose-100 text-rose-800" },
};

export const fmtDay = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("ja-JP", { year: "numeric", month: "short", day: "numeric" }) : "");

export const KindBadge = ({ kind }) => {
  const k = RESOURCE_KINDS[kind] || RESOURCE_KINDS.event;
  const Icon = k.icon;
  return <span className={`flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${k.cls}`}><Icon className="h-3 w-3" /> {k.label}</span>;
};

export const ClosedBadge = () => <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600" data-testid="resource-closed-badge">終了</span>;

export const ResourceCard = ({ r, compact }) => (
  <a href={r.url} target="_blank" rel="noopener noreferrer" data-testid={`resource-card-${r.id}`}
    className={`group flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-transform hover:-translate-y-0.5 ${compact ? "w-72 shrink-0" : ""} ${r.is_closed ? "opacity-60" : ""}`}>
    <span className="flex flex-wrap items-center gap-1.5"><KindBadge kind={r.kind} />{r.is_closed && <ClosedBadge />}</span>
    <span className="mt-2 line-clamp-2 text-sm font-bold text-slate-900">{r.title}</span>
    {r.organizer && <span className="mt-1 flex items-center gap-1 text-xs text-slate-500"><Building2 className="h-3 w-3 shrink-0" /> {r.organizer}</span>}
    {r.summary && <span className={`mt-1.5 text-xs text-slate-600 ${compact ? "line-clamp-2" : "line-clamp-4 whitespace-pre-wrap"}`}>{r.summary}</span>}
    {!compact && r.target && <span className="mt-1.5 flex items-start gap-1 text-xs text-slate-500"><Target className="mt-0.5 h-3 w-3 shrink-0" /> 対象：{r.target}</span>}
    <span className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs font-bold">
      <span className={`flex items-center gap-1 ${r.is_closed ? "text-slate-400" : "text-amber-700"}`} data-testid={`resource-deadline-${r.id}`}>
        {r.deadline && <><CalendarClock className="h-3.5 w-3.5" /> 締切 {fmtDay(r.deadline)}</>}
      </span>
      <span className="flex items-center gap-1 text-slate-500 group-hover:text-slate-900">開く <ArrowUpRight className="h-3.5 w-3.5" /></span>
    </span>
  </a>
);
