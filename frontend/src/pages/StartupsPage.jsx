import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Heart, Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { PageTitle } from "@/pages/TeacherReflections";
import { MatchedTags, MediationNotice, TagChips, TextDialog } from "@/components/eco/EcoUI";
import { api, formatErr } from "@/lib/api";

const RELATION = { sent: "興味あり送信済み", received: "相手から「興味あり」が届いています", matched: "マッチ成立" };

const NeedList = ({ needs }) => (
  <div className="mt-3 space-y-2">
    {needs.map((n) => (
      <div key={n.id} className={`rounded-xl border border-slate-100 p-3 ${n.is_open ? "" : "opacity-50"}`} data-testid={`need-${n.id}`}>
        <p className="text-sm font-bold">{n.role} <span className="ml-1 text-[11px] font-bold text-slate-500">{n.is_open ? "募集中" : "停止中"}</span></p>
        <p className="mt-0.5 text-xs text-slate-500">{[n.internship_period && `期間：${n.internship_period}`, n.workload && `稼働：${n.workload}`].filter(Boolean).join("　")}</p>
        {!!n.skills.length && <div className="mt-1.5"><TagChips tags={n.skills} /></div>}
      </div>
    ))}
  </div>
);

export const StartupCard = ({ s, action }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" data-testid={`startup-card-${s.id}`}>
    <div className="flex flex-wrap items-start gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-lg font-extrabold text-slate-900" data-testid={`startup-name-${s.id}`}>{s.org_name}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
          {s.location && <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {s.location}</span>}
          {s.website && <a href={s.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:underline"><ExternalLink className="h-3 w-3" /> Webサイト</a>}
          <span className="font-bold">{s.recruiting_status === "open" ? "募集中" : "募集停止中"}</span>
        </p>
      </div>
      {action}
    </div>
    {!!s.domains.length && <div className="mt-3"><TagChips tags={s.domains} highlight={(s.matched_tags || []).map((t) => t.id)} /></div>}
    <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{s.description}</p>
    {s.matched_tags && <div className="mt-3"><MatchedTags tags={s.matched_tags} /></div>}
    {!!s.needs.length && <NeedList needs={s.needs} />}
  </div>
);

export default function StartupsPage() {
  const [rows, setRows] = useState(null);
  const [terms, setTerms] = useState([]);
  const [target, setTarget] = useState(null);
  const load = () => api.get("/member/startups").then((r) => setRows(r.data)).catch((e) => toast.error(formatErr(e)));
  useEffect(() => { load(); api.get("/member/public-profile").then((r) => setTerms(r.data.pii_terms)).catch(() => {}); }, []);

  const send = async (message) => {
    const { data } = await api.post(`/member/startups/${target.id}/interest`, { message });
    toast.success(data.matched ? "マッチが成立しました！「マッチング」からメッセージできます" : "「興味あり」を送りました");
    load();
  };
  const action = (s) => s.relation ? (
    <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600" data-testid={`startup-relation-${s.id}`}>
      {s.relation === "matched" || s.relation === "received" ? <Link to="/member/matches" className="hover:underline">{RELATION[s.relation]}</Link> : RELATION[s.relation]}
    </span>
  ) : (
    <button onClick={() => setTarget(s)} className="flex items-center gap-1.5 rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-white hover:bg-amber-600" data-testid={`startup-interest-${s.id}`}>
      <Heart className="h-3.5 w-3.5" /> 興味あり
    </button>
  );

  return (
    <div className="pt-10">
      <PageTitle eyebrow="STARTUPS" title="スタートアップ" testId="startups-title"
        desc="承認済みのスタートアップです。あなたの興味分野と一致するタグが多い順に表示しています。「興味あり」を送ると、相手にはあなたの匿名IDと公開プロフィールが表示されます。" />
      <MediationNotice />
      {!rows ? <Loader2 className="mt-8 h-5 w-5 animate-spin text-slate-400" /> : !rows.length
        ? <p className="mt-6 rounded-2xl border border-dashed border-slate-200 p-5 text-sm text-slate-400" data-testid="startups-empty">承認済みのスタートアップはまだありません</p>
        : <div className="mt-6 grid gap-4 lg:grid-cols-2" data-testid="startup-list">{rows.map((s) => <StartupCard key={s.id} s={s} action={action(s)} />)}</div>}
      <TextDialog open={!!target} onOpenChange={(o) => !o && setTarget(null)} title={`${target?.org_name || ""} に「興味あり」を送る`}
        desc="メッセージは任意です。相手にはあなたの匿名IDが表示されます。" placeholder="メッセージ（任意）" submitLabel="興味ありを送る"
        piiTerms={terms} onSubmit={send} testId="interest-dialog" />
    </div>
  );
}
