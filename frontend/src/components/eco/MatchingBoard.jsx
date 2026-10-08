import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, MessageCircle, X } from "lucide-react";
import { toast } from "sonner";
import { Chat } from "@/components/eco/Chat";
import { InternshipPanel } from "@/components/eco/InternshipPanel";
import { Section } from "@/components/eco/EcoUI";
import { api, fmtDate, formatErr } from "@/lib/api";

const partnerOf = (side, x) => (side === "member" ? x.startup?.org_name : x.anon_id);

const RequestRow = ({ r, side, onAccept, onDecline }) => (
  <div className="flex flex-wrap items-start gap-3 rounded-xl border border-slate-100 p-3" data-testid={`request-${r.id}`}>
    <div className="min-w-0 flex-1">
      <p className="font-bold text-slate-900">{partnerOf(side, r)}</p>
      {r.message && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{r.message}</p>}
      <p className="mt-1 text-[11px] text-slate-400">{fmtDate(r.created_at)}</p>
    </div>
    {onAccept && <div className="flex gap-2">
      <button onClick={onAccept} className="flex items-center gap-1 rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white" data-testid={`request-accept-${r.id}`}><Check className="h-3.5 w-3.5" /> 興味あり（マッチ）</button>
      <button onClick={onDecline} className="flex items-center gap-1 rounded-full border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600" data-testid={`request-decline-${r.id}`}><X className="h-3.5 w-3.5" /> 辞退</button>
    </div>}
    {!onAccept && <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-500">送信済み</span>}
  </div>
);

export const MatchingBoard = ({ side, piiTerms }) => {
  const base = side === "member" ? "/member" : "/startup";
  const [reqs, setReqs] = useState(null);
  const [matches, setMatches] = useState([]);
  const [open, setOpen] = useState(null);
  const load = useCallback(() => Promise.all([api.get(`${base}/requests`), api.get(`${base}/matches`)]).then(([a, b]) => {
    setReqs(a.data); setMatches(b.data);
  }).catch((e) => toast.error(formatErr(e))), [base]);
  useEffect(() => { load(); }, [load]);

  const act = async (r, kind) => {
    try {
      const { data } = await api.post(`${base}/requests/${r.id}/${kind}`);
      toast.success(kind === "accept" ? "マッチが成立しました" : "辞退しました");
      await load();
      if (data.match_id) setOpen(data.match_id);
    } catch (e) { toast.error(formatErr(e)); }
  };
  const report = (m) => (reason) => api.post(`${base}/reports`, side === "member"
    ? { startup_id: m.startup.id, match_id: m.id, reason } : { anon_id: m.anon_id, match_id: m.id, reason });

  if (!reqs) return <Loader2 className="mt-8 h-5 w-5 animate-spin text-slate-400" />;
  const current = matches.find((m) => m.id === open);
  return (
    <>
      <Section title="届いた「興味あり」" desc="承諾するとマッチが成立し、メッセージで連絡できます。辞退しても相手には通知されません。" testId="received-requests">
        {!reqs.received.length ? <p className="text-sm text-slate-400">まだありません</p> : <div className="space-y-2">
          {reqs.received.map((r) => <RequestRow key={r.id} r={r} side={side} onAccept={() => act(r, "accept")} onDecline={() => act(r, "decline")} />)}
        </div>}
      </Section>
      <Section title="送った「興味あり」" testId="sent-requests">
        {!reqs.sent.length ? <p className="text-sm text-slate-400">まだありません</p> : <div className="space-y-2">
          {reqs.sent.map((r) => <RequestRow key={r.id} r={r} side={side} />)}
        </div>}
      </Section>
      <Section title="マッチ・メッセージ" testId="match-list">
        {!matches.length ? <p className="text-sm text-slate-400">まだマッチはありません</p> : (
          <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
            <div className="space-y-2">
              {matches.map((m) => (
                <button key={m.id} onClick={() => setOpen(m.id)} data-testid={`match-${m.id}`}
                  className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm ${open === m.id ? "border-slate-900 bg-slate-50" : "border-slate-200"}`}>
                  <MessageCircle className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="min-w-0 flex-1 truncate font-bold">{partnerOf(side, m)}</span>
                  {m.status !== "active" && <span className="text-[10px] font-bold text-slate-400">終了</span>}
                </button>
              ))}
            </div>
            {current ? <div>
              <Chat key={current.id} base={base} side={side} match={current} otherLabel={partnerOf(side, current)} piiTerms={piiTerms} onReport={report(current)} onChanged={load} />
              <InternshipPanel key={`i-${current.id}`} base={base} matchId={current.id} matchActive={current.status === "active"} />
            </div>
              : <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">左の一覧から会話を選んでください</p>}
          </div>
        )}
      </Section>
    </>
  );
};
