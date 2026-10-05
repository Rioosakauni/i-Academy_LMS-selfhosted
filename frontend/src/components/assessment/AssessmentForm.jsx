import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, formatErr } from "@/lib/api";

const CompetencyQuestion = ({ comp, levels, value, onChange, index }) => (
  <fieldset className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" data-testid={`sa-competency-${comp.id}`}>
    <legend className="sr-only">{comp.name}</legend>
    <p className="text-xs font-bold tracking-widest text-amber-600">COMPETENCY {index + 1}</p>
    <p className="mt-1 text-lg font-extrabold text-slate-900">{comp.name}</p>
    <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {levels.map((lv) => {
        const desc = comp.descriptors.find((d) => d.level_id === lv.id)?.text;
        const on = value === lv.id;
        return (
          <button type="button" key={lv.id} onClick={() => onChange(lv.id)} aria-pressed={on} data-testid={`sa-option-${comp.id}-${lv.id}`}
            className={`rounded-xl border p-3 text-left transition-colors ${on ? "border-amber-600 bg-amber-50" : "border-slate-200 hover:border-slate-400"}`}>
            <span className={`text-xs font-extrabold ${on ? "text-amber-700" : "text-slate-500"}`}>{lv.order}. {lv.name}</span>
            <span className="mt-1 block text-sm leading-snug text-slate-800">{desc}</span>
          </button>
        );
      })}
    </div>
  </fieldset>
);

export const AssessmentForm = ({ competencies, levels, onSaved, onCancel }) => {
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(false);
  const done = competencies.filter((c) => answers[c.id]).length;

  const submit = async () => {
    if (done < competencies.length) return toast.error(`未回答の項目があります（${done}/${competencies.length}）`);
    setBusy(true);
    try {
      const { data } = await api.post("/student/self-assessments", { answers });
      toast.success("アセスメントを記録しました");
      onSaved(data);
    } catch (e) {
      toast.error(formatErr(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-8 space-y-4 pb-24" data-testid="assessment-form">
      <p className="text-sm text-slate-600">各コンピテンシーについて、いまの自分に最も近い段階を選んでください。</p>
      {competencies.map((c, i) => (
        <CompetencyQuestion key={c.id} comp={c} index={i} levels={levels} value={answers[c.id]} onChange={(v) => setAnswers({ ...answers, [c.id]: v })} />
      ))}
      <div className="sticky bottom-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-lg backdrop-blur">
        <span className="text-sm font-bold text-slate-600" data-testid="assessment-progress">{done} / {competencies.length} 回答済み</span>
        <button type="button" onClick={onCancel} className="ml-auto rounded-full px-4 py-2.5 text-sm font-bold text-slate-500 hover:text-slate-900" data-testid="assessment-cancel-button">やめる</button>
        <button type="button" onClick={submit} disabled={busy} data-testid="assessment-submit-button"
          className="flex items-center gap-2 rounded-full bg-slate-900 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} 記録する
        </button>
      </div>
    </div>
  );
};
