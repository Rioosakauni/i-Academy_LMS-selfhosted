import { useState } from "react";
import { Bot, ChevronDown, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { api, fmtDate, formatErr } from "@/lib/api";
import { streamPost } from "@/lib/media";

const FeedbackHistory = ({ items }) => {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  return (
    <div className="mt-4">
      <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-900" data-testid="feedback-history-toggle">
        過去のAIフィードバック（{items.length}件） <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-3" data-testid="feedback-history">
          {items.map((f) => (
            <div key={f.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="font-bold text-slate-400">{fmtDate(f.created_at)}</p>
              <p className="mt-1 whitespace-pre-wrap text-slate-500">あなた：{f.input}</p>
              <p className="mt-2 whitespace-pre-wrap leading-relaxed text-slate-700">{f.response}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const QuestionBlock = ({ courseId, question, index, initialText, feedbacks, onFeedback }) => {
  const [text, setText] = useState(initialText || "");
  const [live, setLive] = useState("");
  const [busy, setBusy] = useState(null);
  const valid = text.trim().length > 0;

  const save = async () => {
    if (!valid) return toast.error("「あなたの考え」を入力してください");
    setBusy("save");
    try {
      await api.post(`/student/courses/${courseId}/entries`, { question_id: question.id, text });
      toast.success("保存しました");
    } catch (e) {
      toast.error(formatErr(e));
    } finally {
      setBusy(null);
    }
  };

  const askAI = async () => {
    if (!valid) return toast.error("「あなたの考え」を入力してください");
    setBusy("ai");
    setLive("");
    try {
      const fb = await streamPost(`/student/courses/${courseId}/ai-feedback`, { question_id: question.id, text }, (d) => setLive((s) => s + d));
      onFeedback(fb);
      setLive("");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const mine = feedbacks.filter((f) => f.question_id === question.id);
  const shown = live || (busy !== "ai" && mine[0]?.response);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" data-testid={`question-block-${question.id}`}>
      <p className="text-xs font-bold tracking-widest text-amber-600">問い {index + 1}</p>
      <p className="mt-1 text-lg font-extrabold leading-snug text-slate-900">{question.text}</p>
      <label className="mt-5 block text-sm font-bold text-slate-800" htmlFor={`entry-${question.id}`}>あなたの考え</label>
      <Textarea id={`entry-${question.id}`} rows={5} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)}
        placeholder="思ったこと、気づいたことを自由に書いてみましょう" className="mt-2" data-testid={`entry-input-${question.id}`} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={askAI} disabled={!!busy} data-testid={`ai-feedback-button-${question.id}`}
          className="flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition-transform hover:scale-[1.02] disabled:opacity-50">
          {busy === "ai" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />} AIフィードバック
        </button>
        <button type="button" onClick={save} disabled={!!busy} data-testid={`entry-save-button-${question.id}`}
          className="flex items-center gap-2 rounded-full border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} 考えを保存
        </button>
      </div>
      {(shown || busy === "ai") && (
        <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50/60 p-4" data-testid={`ai-feedback-output-${question.id}`}>
          <p className="flex items-center gap-1.5 text-xs font-bold text-teal-800"><Bot className="h-3.5 w-3.5" /> AIフィードバック</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{shown || "考えています…"}</p>
        </div>
      )}
      <FeedbackHistory items={live || busy === "ai" ? mine : mine.slice(1)} />
    </div>
  );
};
