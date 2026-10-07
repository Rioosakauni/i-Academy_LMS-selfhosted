import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { selectCls } from "@/components/forum/ForumComposer";
import { api, formatErr } from "@/lib/api";

export const EvaluationDialog = ({ open, onOpenChange, studentId, kind, onSaved }) => {
  const [m, setM] = useState(null);
  const [answers, setAnswers] = useState({});
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || m) return;
    Promise.all([api.get("/masters/competencies"), api.get("/masters/rubric-levels")])
      .then(([c, l]) => setM({ comps: c.data, levels: l.data })).catch((e) => toast.error(formatErr(e)));
  }, [open, m]);

  const submit = async () => {
    if (!Object.values(answers).some(Boolean)) return toast.error("少なくとも1つのコンピテンシーを評価してください");
    setBusy(true);
    try {
      const { data } = await api.post("/mentor/assessments", { student_id: studentId, deliverable_kind: kind.kind, answers, comment });
      toast.success("評価を記録しました");
      setAnswers({});
      setComment("");
      onSaved(data);
    } catch (e) {
      toast.error(formatErr(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto rounded-2xl" data-testid="evaluation-dialog">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold">コンピテンシー評価：{kind?.label}</DialogTitle>
          <DialogDescription>ルーブリックに基づいて評価します。この評価はメンターのみが閲覧でき、メンバーには表示されません。</DialogDescription>
        </DialogHeader>
        {!m ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : (
          <div className="space-y-3">
            {m.comps.map((c) => (
              <label key={c.id} className="block">
                <span className="text-sm font-bold text-slate-800">{c.name}</span>
                <select value={answers[c.id] || ""} onChange={(e) => setAnswers({ ...answers, [c.id]: e.target.value })}
                  className={`${selectCls} mt-1 h-auto w-full py-2`} data-testid={`evaluation-select-${c.id}`}>
                  <option value="">未評価</option>
                  {m.levels.map((lv) => (
                    <option key={lv.id} value={lv.id}>{lv.order}. {lv.name}：{c.descriptors.find((d) => d.level_id === lv.id)?.text}</option>
                  ))}
                </select>
              </label>
            ))}
            <Textarea rows={4} maxLength={4000} placeholder="コメント（任意）" value={comment} onChange={(e) => setComment(e.target.value)} data-testid="evaluation-comment-input" />
            <button onClick={submit} disabled={busy} data-testid="evaluation-submit-button"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-6 py-3 font-bold text-white disabled:opacity-60">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} 評価を記録する
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
