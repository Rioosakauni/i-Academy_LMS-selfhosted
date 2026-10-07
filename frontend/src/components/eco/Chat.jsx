import { useCallback, useEffect, useRef, useState } from "react";
import { Ban, Loader2, LogOut, Send } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { PII_CONFIRM, ReportButton, findPii } from "@/components/eco/EcoUI";
import { api, fmtDate, formatErr } from "@/lib/api";

const Bubble = ({ m, mine, otherLabel }) => (
  <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
    <div className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${mine ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-800"}`} data-testid={`message-${m.id}`}>
      {!mine && <p className="mb-0.5 text-[10px] font-bold text-slate-500">{otherLabel}</p>}
      <p className="whitespace-pre-wrap break-words">{m.body}</p>
      <p className={`mt-1 text-[10px] ${mine ? "text-white/60" : "text-slate-400"}`}>{fmtDate(m.created_at)}</p>
    </div>
  </div>
);

export const Chat = ({ base, side, match, otherLabel, piiTerms, onReport, onChanged }) => {
  const [msgs, setMsgs] = useState([]);
  const [status, setStatus] = useState(match.status);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  const load = useCallback(() => api.get(`${base}/matches/${match.id}/messages`).then((r) => {
    setMsgs(r.data.messages); setStatus(r.data.match.status);
  }).catch(() => {}), [base, match.id]);
  useEffect(() => { load(); const t = setInterval(load, 6000); return () => clearInterval(t); }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [msgs.length]);

  const send = async () => {
    if (!text.trim()) return;
    if (piiTerms && findPii(text, piiTerms) && !window.confirm(PII_CONFIRM)) return;
    setBusy(true);
    try { await api.post(`${base}/matches/${match.id}/messages`, { body: text }); setText(""); load(); } catch (e) { toast.error(formatErr(e)); } finally { setBusy(false); }
  };
  const close = async (kind) => {
    const msg = kind === "block" ? "この相手をブロックし、会話を終了しますか？" : "この会話を終了しますか？";
    if (!window.confirm(msg)) return;
    try { await api.post(`${base}/matches/${match.id}/${kind}`); toast.success(kind === "block" ? "ブロックしました" : "会話を終了しました"); load(); onChanged?.(); } catch (e) { toast.error(formatErr(e)); }
  };
  const active = status === "active";

  return (
    <div className="flex h-[520px] flex-col rounded-2xl border border-slate-200 bg-white shadow-sm" data-testid="chat-panel">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
        <p className="flex-1 font-extrabold text-slate-900" data-testid="chat-partner">{otherLabel}</p>
        <ReportButton testId="chat-report-button" onSubmit={onReport} />
        {side === "member" && active && <>
          <button onClick={() => close("end")} className="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-100" data-testid="chat-end-button"><LogOut className="h-3.5 w-3.5" /> 会話を終了</button>
          <button onClick={() => close("block")} className="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-100" data-testid="chat-block-button"><Ban className="h-3.5 w-3.5" /> ブロック</button>
        </>}
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-4" data-testid="chat-messages">
        {!msgs.length && <p className="text-center text-xs text-slate-400">マッチが成立しました。メッセージを送ってみましょう（テキストのみ）。</p>}
        {msgs.map((m) => <Bubble key={m.id} m={m} mine={m.sender === side} otherLabel={otherLabel} />)}
        <div ref={end} />
      </div>
      {active ? (
        <div className="flex items-end gap-2 border-t border-slate-100 p-3">
          <Textarea rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="メッセージ（テキストのみ・ファイル添付不可）" className="flex-1" data-testid="chat-input" />
          <button onClick={send} disabled={busy} className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-white disabled:opacity-60" aria-label="送信" data-testid="chat-send-button">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
      ) : <p className="border-t border-slate-100 p-3 text-center text-xs text-slate-500" data-testid="chat-closed">この会話は終了しています</p>}
    </div>
  );
};
