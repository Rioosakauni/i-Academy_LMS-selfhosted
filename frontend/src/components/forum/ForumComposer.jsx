import { useState } from "react";
import { Hash, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { api, formatErr } from "@/lib/api";

export const POST_KINDS = [["learning", "学習コメント"], ["ichallenge", "i-challengeの内容共有"], ["idea", "ビジネスアイデア共有"]];

const selectCls = "h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/20";

export const ForumComposer = ({ courses, defaultCourseId = "", onPosted, title = "フォーラムに投稿する" }) => {
  const [form, setForm] = useState({ kind: "learning", course_id: defaultCourseId, body: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (form.kind === "learning" && !form.course_id) return setError("学習コメントには講座（#）を選択してください");
    if (!form.body.trim()) return setError("本文を入力してください");
    setError("");
    setBusy(true);
    try {
      const { data } = await api.post("/forum/posts", { ...form, course_id: form.kind === "learning" ? form.course_id : null });
      toast.success("投稿しました");
      setForm((f) => ({ ...f, body: "" }));
      onPosted?.(data);
    } catch (e) {
      setError(formatErr(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" data-testid="forum-composer">
      <p className="text-sm font-extrabold text-slate-900">{title}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {POST_KINDS.map(([k, label]) => (
          <button type="button" key={k} onClick={() => setForm({ ...form, kind: k })} aria-pressed={form.kind === k} data-testid={`composer-kind-${k}`}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${form.kind === k ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600 hover:border-slate-400"}`}>
            {label}
          </button>
        ))}
      </div>
      {form.kind === "learning" && (
        <label className="mt-3 flex items-center gap-2 text-sm font-bold text-slate-700">
          <Hash className="h-4 w-4 text-amber-600" />
          <select value={form.course_id} onChange={(e) => setForm({ ...form, course_id: e.target.value })} className={`${selectCls} min-w-0 flex-1`} data-testid="composer-course-select">
            <option value="">講座を選択</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
      )}
      <Textarea rows={4} maxLength={4000} className="mt-3" placeholder="学んだこと、共有したいことを書いてみましょう" value={form.body}
        onChange={(e) => setForm({ ...form, body: e.target.value })} data-testid="composer-body-input" />
      {error && <p className="mt-2 text-xs font-medium text-red-600" data-testid="composer-error">{error}</p>}
      <button type="button" onClick={submit} disabled={busy} data-testid="composer-submit-button"
        className="mt-3 flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} 投稿する
      </button>
    </div>
  );
};

export { selectCls };
