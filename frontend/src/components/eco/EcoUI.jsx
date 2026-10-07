import { useEffect, useState } from "react";
import { Flag, Info, Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, formatErr } from "@/lib/api";

export const findPii = (text, terms = []) => {
  const flat = (text || "").replace(/\s+/g, "").toLowerCase();
  return terms.some((t) => flat.includes(t.replace(/\s+/g, "").toLowerCase()));
};

export const PII_CONFIRM = "相手に個人情報が伝わります。送信しますか？\n（登録している氏名・大学名・所属名が含まれています）";

export const useTags = () => {
  const [tags, setTags] = useState([]);
  useEffect(() => { api.get("/tags").then((r) => setTags(r.data)).catch(() => {}); }, []);
  return tags;
};

export const TagChips = ({ tags, highlight = [], testId }) => (
  <div className="flex flex-wrap gap-1.5" data-testid={testId}>
    {tags.map((t) => (
      <span key={t.id} className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${highlight.includes(t.id) ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-600"}`}>{t.name}</span>
    ))}
  </div>
);

export const TagPicker = ({ value, onChange, testId }) => {
  const tags = useTags();
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="flex flex-wrap gap-2" data-testid={testId}>
      {tags.map((t) => (
        <button type="button" key={t.id} onClick={() => toggle(t.id)} data-testid={`${testId}-${t.id}`}
          className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${value.includes(t.id) ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-slate-400"}`}>
          {t.name}
        </button>
      ))}
    </div>
  );
};

export const MatchedTags = ({ tags }) => (tags?.length ? (
  <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs" data-testid="matched-tags">
    <span className="font-extrabold text-amber-700">おすすめ：一致したタグ</span>
    {tags.map((t) => <span key={t.id} className="rounded-full bg-amber-500 px-2 py-0.5 font-bold text-white">{t.name}</span>)}
  </div>
) : null);

export const MediationNotice = () => (
  <p className="mt-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600" data-testid="mediation-notice">
    <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
    I-academy はメンバーとスタートアップの出会いを仲介するだけです。雇用契約・報酬・労働条件の取り決めや管理は行いません。条件は当事者間で確認してください。連絡先（メール・電話・氏名）はアプリから開示されません。
  </p>
);

export const TextDialog = ({ open, onOpenChange, title, desc, placeholder, required, submitLabel, onSubmit, piiTerms, testId }) => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setText(""); }, [open]);
  const submit = async () => {
    if (required && !text.trim()) return toast.error("内容を入力してください");
    if (piiTerms && findPii(text, piiTerms) && !window.confirm(PII_CONFIRM)) return;
    setBusy(true);
    try { await onSubmit(text); onOpenChange(false); } catch (e) { toast.error(formatErr(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl" data-testid={testId}>
        <DialogHeader><DialogTitle>{title}</DialogTitle>{desc && <DialogDescription>{desc}</DialogDescription>}</DialogHeader>
        <Textarea rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} data-testid={`${testId}-input`} />
        <button onClick={submit} disabled={busy} className="flex items-center justify-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60" data-testid={`${testId}-submit`}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {submitLabel}
        </button>
      </DialogContent>
    </Dialog>
  );
};

export const ReportButton = ({ onSubmit, testId }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-red-50 hover:text-red-600" data-testid={testId}>
        <Flag className="h-3.5 w-3.5" /> 通報
      </button>
      <TextDialog open={open} onOpenChange={setOpen} title="通報する" desc="内容は管理者だけが確認します。通報された会話に限り、管理者がメッセージ本文を確認することがあります。"
        placeholder="通報の理由" required submitLabel="通報する" testId={`${testId}-dialog`}
        onSubmit={async (reason) => { await onSubmit(reason); toast.success("通報を受け付けました"); }} />
    </>
  );
};

export const Stars = ({ value, onChange, testId }) => (
  <div className="flex gap-0.5" data-testid={testId}>
    {[1, 2, 3, 4, 5].map((n) => (
      <button type="button" key={n} disabled={!onChange} onClick={() => onChange?.(n)} aria-label={`星${n}`} data-testid={`${testId}-${n}`}>
        <Star className={`h-5 w-5 ${n <= value ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
      </button>
    ))}
  </div>
);

export const Section = ({ title, desc, children, testId }) => (
  <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" data-testid={testId}>
    <h2 className="text-base font-extrabold text-slate-900 md:text-lg">{title}</h2>
    {desc && <p className="mt-1 text-xs text-slate-500">{desc}</p>}
    <div className="mt-4">{children}</div>
  </section>
);
