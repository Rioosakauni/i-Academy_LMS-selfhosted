import { useState } from "react";
import { ExternalLink, Loader2, MonitorSmartphone, Users } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, formatErr } from "@/lib/api";

const MODES = [["online", "オンライン面談", MonitorSmartphone], ["offline", "対面面談", Users]];

export const ConsultDialog = ({ open, onOpenChange, course }) => {
  const [form, setForm] = useState({ mode: "", content: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!form.mode) return setError("面談の種類を選択してください");
    if (!form.content.trim()) return setError("相談内容を入力してください");
    setError("");
    setBusy(true);
    try {
      await api.post("/member/consultations", { ...form, course_id: course.id });
      toast.success("相談を送信しました。メンターから連絡があります。");
      setForm({ mode: "", content: "" });
      onOpenChange(false);
    } catch (e) {
      setError(formatErr(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-2xl" data-testid="consult-dialog">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">相談する</DialogTitle>
          <DialogDescription>講座「{course.title}」について、メンターに相談できます。</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {MODES.map(([m, label, Icon]) => (
            <button type="button" key={m} onClick={() => setForm({ ...form, mode: m })} aria-pressed={form.mode === m} data-testid={`consult-mode-${m}`}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-bold transition-colors ${form.mode === m ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600 hover:border-slate-400"}`}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
        <Textarea rows={5} maxLength={4000} placeholder="相談したいことを書いてください" value={form.content}
          onChange={(e) => setForm({ ...form, content: e.target.value })} data-testid="consult-content-input" />
        {error && <p className="text-xs font-medium text-red-600" data-testid="consult-error">{error}</p>}
        <button type="button" onClick={submit} disabled={busy} data-testid="consult-submit-button"
          className="flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-6 py-3 font-bold text-white disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} 送信する
        </button>
        {course.consult_form_url && (
          <a href={course.consult_form_url} target="_blank" rel="noopener noreferrer" data-testid="consult-form-link"
            className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900">
            Googleフォームで相談する <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </DialogContent>
    </Dialog>
  );
};
