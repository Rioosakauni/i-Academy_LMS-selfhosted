import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import { FullLoader } from "@/components/RequireAuth";
import { AssessmentForm } from "@/components/assessment/AssessmentForm";
import { AssessmentRadar, AssessmentTable } from "@/components/assessment/AssessmentHistory";
import { api, formatErr } from "@/lib/api";

export default function AssessmentPage() {
  const [m, setM] = useState(null);
  const [history, setHistory] = useState([]);
  const [taking, setTaking] = useState(false);

  useEffect(() => {
    Promise.all([api.get("/masters/competencies"), api.get("/masters/rubric-levels"), api.get("/student/self-assessments")])
      .then(([c, l, h]) => { setM({ competencies: c.data, levels: l.data }); setHistory(h.data); })
      .catch((e) => toast.error(formatErr(e)));
  }, []);

  if (!m) return <FullLoader />;
  return (
    <div className="pt-10">
      <p className="text-xs font-bold tracking-widest text-amber-600">SELF ASSESSMENT</p>
      <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl" data-testid="assessment-title">経年学習アセスメント</h1>
      <p className="mt-2 max-w-2xl text-sm text-slate-500">
        7つのコンピテンシーについて、6段階（{m.levels.map((l) => l.name).join("／")}）から今の自分の到達段階を選びます。何度でも実施でき、実施日ごとに記録されます。
      </p>
      {taking ? (
        <AssessmentForm competencies={m.competencies} levels={m.levels} onCancel={() => setTaking(false)}
          onSaved={(a) => { setHistory([...history, a]); setTaking(false); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
      ) : (
        <>
          <button onClick={() => setTaking(true)} data-testid="start-assessment-button"
            className="mt-6 flex items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-bold text-white transition-transform hover:scale-[1.02]">
            <ClipboardCheck className="h-4 w-4" /> {history.length ? "新しくアセスメントする" : "はじめてのアセスメントをする"}
          </button>
          {history.length === 0 ? (
            <p className="mt-8 rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-sm text-slate-400" data-testid="assessment-empty">まだ記録はありません</p>
          ) : (
            <div className="mt-10 space-y-8">
              <section>
                <h2 className="text-base font-extrabold text-slate-900 md:text-lg">直近3回の比較</h2>
                <div className="mt-3"><AssessmentRadar competencies={m.competencies} history={history} /></div>
              </section>
              <section>
                <h2 className="text-base font-extrabold text-slate-900 md:text-lg">推移（全{history.length}回）</h2>
                <div className="mt-3"><AssessmentTable competencies={m.competencies} history={history} /></div>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
