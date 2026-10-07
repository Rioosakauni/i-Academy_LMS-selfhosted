import { useEffect, useState } from "react";
import { Eye, Heart, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageTitle } from "@/pages/TeacherReflections";
import { MatchedTags, MediationNotice, TagChips, TextDialog } from "@/components/eco/EcoUI";
import { useAuth } from "@/context/AuthContext";
import { api, formatErr } from "@/lib/api";

const RELATION = { sent: "興味あり送信済み", received: "相手から「興味あり」が届いています", matched: "マッチ成立" };

const Portfolio = ({ p }) => (p.portfolio_type === "url"
  ? <a href={p.portfolio} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-sm font-bold text-amber-700 hover:underline" data-testid="member-portfolio-link">{p.portfolio}</a>
  : <p className="whitespace-pre-wrap text-sm text-slate-700" data-testid="member-portfolio-text">{p.portfolio}</p>);

const MemberCard = ({ p, onOpen, onInterest }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" data-testid={`member-card-${p.anon_id}`}>
    <div className="flex flex-wrap items-center gap-2">
      <p className="flex-1 font-mono text-lg font-extrabold text-slate-900">{p.anon_id}</p>
      <button onClick={onOpen} className="flex items-center gap-1 rounded-full border border-slate-300 px-3 py-1.5 text-xs font-bold" data-testid={`member-open-${p.anon_id}`}><Eye className="h-3.5 w-3.5" /> portfolioを見る</button>
      {p.relation ? <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600" data-testid={`member-relation-${p.anon_id}`}>{RELATION[p.relation]}</span>
        : <button onClick={onInterest} className="flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1.5 text-xs font-bold text-white" data-testid={`member-interest-${p.anon_id}`}><Heart className="h-3.5 w-3.5" /> 興味あり</button>}
    </div>
    <div className="mt-3"><TagChips tags={p.interests} highlight={p.matched_tags.map((t) => t.id)} /></div>
    <p className="mt-3 line-clamp-4 whitespace-pre-wrap text-sm text-slate-700">{p.intro || "（自己紹介は未登録です）"}</p>
    <div className="mt-3"><MatchedTags tags={p.matched_tags} /></div>
  </div>
);

export default function StartupMembers() {
  const { me } = useAuth();
  const [rows, setRows] = useState(null);
  const [detail, setDetail] = useState(null);
  const [target, setTarget] = useState(null);
  const approved = me.startup_status === "approved";
  const load = () => api.get("/startup/members").then((r) => setRows(r.data)).catch((e) => { toast.error(formatErr(e)); setRows([]); });
  useEffect(() => { if (approved) load(); }, [approved]);

  const open = async (p) => { try { setDetail((await api.get(`/startup/members/${p.anon_id}`)).data); } catch (e) { toast.error(formatErr(e)); } };
  const send = async (message) => {
    const { data } = await api.post(`/startup/members/${target.anon_id}/interest`, { message });
    toast.success(data.matched ? "マッチが成立しました！「マッチング」からメッセージできます" : "「興味あり」を送りました");
    load();
  };

  return (
    <div className="pt-10">
      <PageTitle eyebrow="MEMBERS" title="メンバー" testId="startup-members-title"
        desc="公開を許可したメンバーだけが表示されます。表示されるのは匿名ID・興味分野・自己紹介・portfolioのみです。一致タグが多い順に並んでいます。" />
      <MediationNotice />
      {!approved ? <p className="mt-6 rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800" data-testid="startup-not-approved">管理者の承認後に利用できます</p>
        : !rows ? <Loader2 className="mt-8 h-5 w-5 animate-spin text-slate-400" />
          : !rows.length ? <p className="mt-6 rounded-2xl border border-dashed border-slate-200 p-5 text-sm text-slate-400" data-testid="startup-members-empty">公開されているメンバーはまだいません</p>
            : <div className="mt-6 grid gap-4 lg:grid-cols-2" data-testid="startup-member-list">
              {rows.map((p) => <MemberCard key={p.anon_id} p={p} onOpen={() => open(p)} onInterest={() => setTarget(p)} />)}
            </div>}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto rounded-2xl" data-testid="member-detail-dialog">
          {detail && <>
            <DialogHeader><DialogTitle className="font-mono">{detail.anon_id}</DialogTitle></DialogHeader>
            <TagChips tags={detail.interests} highlight={detail.matched_tags.map((t) => t.id)} />
            <div><p className="text-xs font-bold text-slate-500">自己紹介</p><p className="mt-1 whitespace-pre-wrap text-sm">{detail.intro || "—"}</p></div>
            <div><p className="text-xs font-bold text-slate-500">portfolio</p><div className="mt-1">{detail.portfolio ? <Portfolio p={detail} /> : "—"}</div></div>
          </>}
        </DialogContent>
      </Dialog>
      <TextDialog open={!!target} onOpenChange={(o) => !o && setTarget(null)} title={`${target?.anon_id || ""} に「興味あり」を送る`}
        desc="メッセージは任意です。相手には団体名が表示されます。" placeholder="メッセージ（任意）" submitLabel="興味ありを送る" onSubmit={send} testId="interest-dialog" />
    </div>
  );
}
