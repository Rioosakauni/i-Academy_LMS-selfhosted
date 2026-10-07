import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { selectCls } from "@/components/forum/ForumComposer";
import { MaterialsManager } from "@/components/admin/MaterialsManager";
import { api, formatErr } from "@/lib/api";

const F = ({ label, children, hint }) => (
  <label className="block">
    <span className="text-sm font-bold text-slate-800">{label}</span>
    {hint && <span className="ml-2 text-xs text-slate-400">{hint}</span>}
    <div className="mt-1">{children}</div>
  </label>
);

const toForm = (c) => ({
  ...c, keywords: (c.keywords || []).join(", "), video_urls: (c.video_urls || []).join("\n"),
  questions: c.questions?.length ? c.questions : [{ id: null, text: "" }],
});

export const CourseEditor = ({ course, personas, competencies, onSaved }) => {
  const [f, setF] = useState(toForm(course));
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const setQ = (i, text) => set("questions", f.questions.map((q, j) => (j === i ? { ...q, text } : q)));

  const save = async () => {
    if (!f.title.trim()) return toast.error("講座名を入力してください");
    setBusy(true);
    try {
      const body = {
        title: f.title, academic_title: f.academic_title || "", phase: f.phase || "pre", persona_id: f.persona_id, context: f.context || "",
        keywords: f.keywords.split(/[,、\s]+/).filter(Boolean), questions: f.questions.filter((q) => q.text.trim()),
        video_urls: f.video_urls.split("\n").map((s) => s.trim()).filter(Boolean), workshop_url: f.workshop_url || "",
        consult_form_url: f.consult_form_url || "", has_workshop: !!f.has_workshop, competency_ids: f.competency_ids || [], ai_prompt: f.ai_prompt || "", active: f.active !== false,
      };
      const { data } = course.id ? await api.put(`/admin/courses/${course.id}`, body) : await api.post("/admin/courses", body);
      toast.success("保存しました");
      onSaved(data);
    } catch (e) {
      toast.error(formatErr(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" data-testid="course-editor">
      <div className="grid gap-4 md:grid-cols-2">
        <F label="講座名"><Input value={f.title} onChange={(e) => set("title", e.target.value)} data-testid="course-title-input" /></F>
        <F label="元の講座名（メンター向け）"><Input value={f.academic_title || ""} onChange={(e) => set("academic_title", e.target.value)} data-testid="course-academic-title-input" /></F>
        <F label="対応する現在地">
          <select value={f.persona_id} onChange={(e) => set("persona_id", e.target.value)} className={`${selectCls} w-full`} data-testid="course-persona-select">
            {personas.map((p) => <option key={p.id} value={p.id}>{p.id} {p.text}</option>)}
          </select>
        </F>
        <F label="キーワード" hint="カンマ区切り"><Input value={f.keywords} onChange={(e) => set("keywords", e.target.value)} data-testid="course-keywords-input" /></F>
      </div>
      <F label="学習コンテクスト" hint="空欄の場合は現在地の説明文を表示"><Textarea rows={3} value={f.context || ""} onChange={(e) => set("context", e.target.value)} data-testid="course-context-input" /></F>
      <div>
        <p className="text-sm font-bold text-slate-800">問い</p>
        <div className="mt-1 space-y-2">
          {f.questions.map((q, i) => (
            <div key={q.id || `new-${i}`} className="flex gap-2">
              <Input value={q.text} placeholder={`問い ${i + 1}`} onChange={(e) => setQ(i, e.target.value)} data-testid={`course-question-input-${i}`} />
              <button type="button" onClick={() => set("questions", f.questions.filter((_, j) => j !== i))} className="rounded-full p-2 text-slate-400 hover:text-red-600" data-testid={`course-question-remove-${i}`}><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          <button type="button" onClick={() => set("questions", [...f.questions, { id: null, text: "" }])} className="flex items-center gap-1 text-sm font-bold text-amber-700" data-testid="course-question-add"><Plus className="h-4 w-4" /> 問いを追加</button>
        </div>
      </div>
      <F label="動画URL" hint="YouTube / Vimeo。1行に1つ"><Textarea rows={2} value={f.video_urls} onChange={(e) => set("video_urls", e.target.value)} data-testid="course-videos-input" /></F>
      <div className="grid gap-4 md:grid-cols-2">
        <F label="ワークショップ（GoogleフォームURL）"><Input value={f.workshop_url || ""} placeholder="https://" onChange={(e) => set("workshop_url", e.target.value)} data-testid="course-workshop-input" /></F>
        <F label="相談用フォームURL"><Input value={f.consult_form_url || ""} placeholder="https://" onChange={(e) => set("consult_form_url", e.target.value)} data-testid="course-consult-form-input" /></F>
      </div>
      <label className="flex items-center gap-2 text-sm font-bold"><Checkbox checked={!!f.has_workshop} onCheckedChange={(v) => set("has_workshop", !!v)} data-testid="course-has-workshop-checkbox" /> ワークショップ（オプション）を表示する <span className="text-xs font-normal text-slate-400">URL未設定の場合は「参加フォーム準備中」と表示</span></label>
      <div>
        <p className="text-sm font-bold text-slate-800">紐づくコンピテンシー</p>
        <div className="mt-2 flex flex-wrap gap-3">
          {competencies.map((c) => (
            <label key={c.id} className="flex items-center gap-1.5 text-sm">
              <Checkbox checked={(f.competency_ids || []).includes(c.id)} data-testid={`course-competency-${c.id}`}
                onCheckedChange={(v) => set("competency_ids", v ? [...(f.competency_ids || []), c.id] : f.competency_ids.filter((x) => x !== c.id))} /> {c.name}
            </label>
          ))}
        </div>
      </div>
      <F label="AIフィードバックの追加指示（この講座のみ）"><Textarea rows={3} value={f.ai_prompt || ""} onChange={(e) => set("ai_prompt", e.target.value)} data-testid="course-ai-prompt-input" /></F>
      <label className="flex items-center gap-2 text-sm font-bold"><Checkbox checked={f.active !== false} onCheckedChange={(v) => set("active", !!v)} data-testid="course-active-checkbox" /> 公開する</label>
      <button type="button" onClick={save} disabled={busy} className="flex items-center gap-2 rounded-full bg-slate-900 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60" data-testid="course-save-button">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {course.id ? "保存する" : "講座を作成"}
      </button>
      {course.id && (
        <div className="border-t border-slate-100 pt-5">
          <p className="mb-2 text-sm font-bold text-slate-800">補足資料</p>
          <MaterialsManager courseId={course.id} />
        </div>
      )}
    </div>
  );
};
