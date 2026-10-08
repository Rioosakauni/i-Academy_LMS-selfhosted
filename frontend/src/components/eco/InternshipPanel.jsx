import { useCallback, useEffect, useState } from "react";
import { Briefcase, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, fmtDate, formatErr } from "@/lib/api";

const STEPS = ["scheduling", "interning", "continued", "ended"];
const LABELS = { scheduling: "面談調整中", interning: "インターン中", continued: "継続", ended: "終了" };
const pill = "rounded-full px-4 py-2 text-xs font-bold";

export const StatusSteps = ({ status, history }) => (
  <div data-testid="internship-steps">
    <div className="flex flex-wrap items-center gap-1.5">
      {STEPS.map((s) => (
        <span key={s} className={`rounded-full px-3 py-1 text-[11px] font-bold ${status === s ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-400"}`} data-testid={`internship-step-${s}`}>{LABELS[s]}</span>
      ))}
    </div>
    {!!history?.length && <p className="mt-2 text-[11px] text-slate-500" data-testid="internship-history">{history.map((h) => `${h.label} ${fmtDate(h.at)}`).join(" → ")}</p>}
  </div>
);

const StartForm = ({ onStart }) => {
  const [f, setF] = useState({ start_date: "", period: "" });
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2" data-testid="internship-start-form">
      <label className="text-[11px] font-bold text-slate-500">開始日<Input type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} className="mt-1 h-9" data-testid="internship-start-date" /></label>
      <label className="flex-1 text-[11px] font-bold text-slate-500">期間の目安<Input value={f.period} maxLength={100} placeholder="例：3か月" onChange={(e) => setF({ ...f, period: e.target.value })} className="mt-1 h-9" data-testid="internship-period" /></label>
      <button onClick={() => (f.start_date && f.period.trim() ? onStart(f) : toast.error("開始日と期間の目安を入力してください"))} className={`${pill} bg-slate-900 text-white`} data-testid="internship-start-button">インターン開始</button>
    </div>
  );
};

const Decision = ({ i, onDecide }) => (
  <div className="mt-3 rounded-xl bg-slate-50 p-3" data-testid="internship-decision">
    <p className="text-xs font-bold text-slate-700">期間の終わりに「継続」か「終了」を選んでください。双方が継続を選んだ場合のみ継続になります。</p>
    <p className="mt-1 text-[11px] text-slate-500" data-testid="internship-decision-state">
      あなた：{i.my_decision ? (i.my_decision === "continue" ? "継続を選択済み" : "終了") : "未選択"}　相手：{i.other_decided ? "選択済み" : "未選択"}
    </p>
    <div className="mt-2 flex gap-2">
      <button onClick={() => onDecide("continue")} disabled={i.my_decision === "continue"} className={`${pill} bg-emerald-600 text-white disabled:opacity-50`} data-testid="internship-continue-button">継続</button>
      <button onClick={() => window.confirm("インターンを終了しますか？（ペナルティはありません）") && onDecide("end")} className={`${pill} border border-slate-300`} data-testid="internship-end-button">終了</button>
    </div>
  </div>
);

const Feedback = ({ i, onSave }) => {
  const [text, setText] = useState(i.feedbacks.mine?.comment || "");
  return (
    <div className="mt-3 space-y-2" data-testid="internship-feedback">
      <p className="text-xs font-bold text-slate-700">振り返りコメント（任意）：相手と管理者・メンターにのみ表示されます</p>
      <Textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} data-testid="internship-feedback-input" />
      <button onClick={() => onSave(text)} className={`${pill} bg-slate-900 text-white`} data-testid="internship-feedback-save">コメントを保存</button>
      {i.feedbacks.other && <div className="rounded-xl bg-slate-50 p-3 text-sm" data-testid="internship-feedback-other"><p className="text-[11px] font-bold text-slate-500">相手からのコメント</p><p className="whitespace-pre-wrap">{i.feedbacks.other.comment || "（コメントなし）"}</p></div>}
    </div>
  );
};

export const InternshipPanel = ({ base, matchId, matchActive }) => {
  const [i, setI] = useState(undefined);
  const load = useCallback(() => api.get(`${base}/matches/${matchId}/internship`).then((r) => setI(r.data.internship)).catch(() => setI(null)), [base, matchId]);
  useEffect(() => { load(); }, [load]);
  const run = async (fn) => { try { setI((await fn()).data.internship); } catch (e) { toast.error(formatErr(e)); } };
  if (i === undefined) return <Loader2 className="h-4 w-4 animate-spin text-slate-400" />;
  const create = () => run(() => api.post(`${base}/matches/${matchId}/internship`));
  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="internship-panel">
      <p className="flex items-center gap-2 font-extrabold text-slate-900"><Briefcase className="h-4 w-4" /> インターン</p>
      <p className="mt-1 text-[11px] text-slate-500">アプリは状況の記録のみを行い、雇用契約・報酬・労働条件は扱いません。</p>
      {!i ? (matchActive && <button onClick={create} className={`${pill} mt-3 bg-slate-900 text-white`} data-testid="internship-create-button">面談調整を始める</button>) : <>
        <div className="mt-3"><StatusSteps status={i.status} history={i.history} /></div>
        {i.start_date && <p className="mt-2 text-xs text-slate-600" data-testid="internship-dates">開始日 {i.start_date}・期間の目安 {i.period}</p>}
        {i.status === "scheduling" && <StartForm onStart={(f) => run(() => api.post(`${base}/internships/${i.id}/start`, f))} />}
        {["interning", "continued"].includes(i.status) && <Decision i={i} onDecide={(d) => run(() => api.post(`${base}/internships/${i.id}/decision`, { decision: d }))} />}
        {i.status === "ended" && <>
          <Feedback key={i.id} i={i} onSave={(c) => run(() => api.put(`${base}/internships/${i.id}/feedback`, { comment: c })).then(() => toast.success("保存しました"))} />
          {matchActive && <button onClick={create} className={`${pill} mt-3 border border-slate-300`} data-testid="internship-recreate-button">新しく面談調整を始める</button>}
        </>}
      </>}
    </div>
  );
};
