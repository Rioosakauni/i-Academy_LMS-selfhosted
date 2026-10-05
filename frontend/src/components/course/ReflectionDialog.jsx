import { useState } from "react";
import { Loader2, Star } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, formatErr } from "@/lib/api";

export const LEVELS = [[30, "30%くらい"], [50, "50%くらい"], [80, "80%くらい"], [100, "ほぼ完璧"]];

export const Stars = ({ value, onChange, size = "h-7 w-7" }) => (
  <div className="flex gap-1" data-testid="star-rating">
    {[1, 2, 3, 4, 5].map((n) => (
      <button type="button" key={n} disabled={!onChange} onClick={() => onChange?.(n)} aria-label={`${n}つ星`} data-testid={`star-${n}`}
        className="transition-transform enabled:hover:scale-110 disabled:cursor-default">
        <Star className={`${size} ${n <= value ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />
      </button>
    ))}
  </div>
);

export const ReflectionDialog = ({ open, onOpenChange, courseId, onSaved }) => {
  const [form, setForm] = useState({ summary: "", level: null, rating: 0 });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const e = {};
    if (!form.summary.trim()) e.summary = "理解したことのまとめを入力してください";
    if (!form.level) e.level = "学習進捗を選択してください";
    if (!form.rating) e.rating = "おすすめ度を選択してください";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/student/courses/${courseId}/reflections`, form);
      toast.success("振り返りを保存しました");
      setForm({ summary: "", level: null, rating: 0 });
      onSaved(data);
    } catch (err) {
      toast.error(formatErr(err));
    } finally {
      setBusy(false);
    }
  };

  const err = (k) => errors[k] && <p className="mt-1.5 text-xs font-medium text-red-600" data-testid={`reflection-error-${k}`}>{errors[k]}</p>;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto rounded-2xl" data-testid="reflection-dialog">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">振り返り</DialogTitle>
          <DialogDescription>この講座で学んだことを言葉にしておきましょう。何度でも振り返れます。</DialogDescription>
        </DialogHeader>
        <div>
          <label className="text-sm font-bold text-slate-800" htmlFor="reflection-summary">理解したことのまとめ <span className="text-red-500">*</span></label>
          <Textarea id="reflection-summary" rows={5} maxLength={4000} className="mt-2" value={form.summary}
            onChange={(e) => setForm({ ...form, summary: e.target.value })} data-testid="reflection-summary-input" />
          {err("summary")}
        </div>
        <div>
          <p className="text-sm font-bold text-slate-800">学習進捗</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {LEVELS.map(([v, label]) => (
              <button type="button" key={v} onClick={() => setForm({ ...form, level: v })} aria-pressed={form.level === v} data-testid={`reflection-level-${v}`}
                className={`rounded-xl border px-2 py-2.5 text-sm font-bold transition-colors ${form.level === v ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600 hover:border-slate-400"}`}>
                {label}
              </button>
            ))}
          </div>
          {err("level")}
        </div>
        <div>
          <p className="text-sm font-bold text-slate-800">この講座のおすすめ度</p>
          <div className="mt-2"><Stars value={form.rating} onChange={(n) => setForm({ ...form, rating: n })} /></div>
          {err("rating")}
        </div>
        <button type="button" onClick={submit} disabled={busy} data-testid="reflection-submit-button"
          className="flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-6 py-3 font-bold text-white disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} 送信する
        </button>
      </DialogContent>
    </Dialog>
  );
};
