import { useState } from "react";
import { ExternalLink, Lock } from "lucide-react";
import { fmtDate } from "@/lib/api";
import { Stars } from "@/components/course/ReflectionDialog";
import { EvaluationDialog } from "@/components/teacher/EvaluationDialog";

export const KINDS = [["portfolio", "portfolio作成"], ["pitch_slide", "i-challenge pitch slide作成"], ["project_progress", "i-challenge プロジェクト進捗"]];
const CONCERN = { career: "進路", job: "就職", research: "研究", other: "その他" };
export const STATUS = { open: "未対応", in_progress: "対応中", done: "完了" };

export const Block = ({ title, children, testId }) => (
  <section className="mt-10" data-testid={testId}>
    <h2 className="text-base font-extrabold text-slate-900 md:text-lg">{title}</h2>
    <div className="mt-3">{children}</div>
  </section>
);

export const Empty = ({ children }) => <p className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-5 text-sm text-slate-400">{children}</p>;

export const ProfileCard = ({ profile, persona, email }) => (
  <div className="mt-6 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2" data-testid="student-profile-card">
    <div><p className="text-xs font-bold text-slate-400">所属</p><p className="font-bold">{profile?.affiliation || "—"}</p></div>
    <div><p className="text-xs font-bold text-slate-400">メール</p><p className="break-all text-sm">{email}</p></div>
    <div><p className="text-xs font-bold text-slate-400">現在地</p><p className="font-bold">{persona?.text || "—"}</p></div>
    <div>
      <p className="text-xs font-bold text-slate-400">悩み</p>
      <p className="text-sm">{(profile?.concerns || []).map((c) => CONCERN[c]).join("・") || "—"}{profile?.concern_other ? `（${profile.concern_other}）` : ""}</p>
    </div>
    <div><p className="text-xs font-bold text-slate-400">同意</p><p className="text-sm">{profile?.consent_at ? `${fmtDate(profile.consent_at)}（第${profile.consent_version}版）` : "—"}</p></div>
  </div>
);

export const ReflectionList = ({ items }) => (!items.length ? <Empty>振り返りはまだありません</Empty> : (
  <ol className="space-y-3">
    {items.map((r) => (
      <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500">
          <span>{fmtDate(r.created_at)}</span><span className="text-teal-700">#{r.course_title}</span>
          <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-white">{r.level_label}</span>
          {r.rating && <Stars value={r.rating} size="h-3.5 w-3.5" />}
        </div>
        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">{r.summary}</p>
      </li>
    ))}
  </ol>
));

const EvalHistory = ({ items }) => (
  <div className="mt-3 space-y-2">
    {items.map((t) => (
      <div key={t.id} className="rounded-xl bg-slate-50 p-3 text-xs" data-testid={`teacher-assessment-${t.id}`}>
        <p className="font-bold text-slate-500">{fmtDate(t.created_at)}・{t.teacher_name}</p>
        <ul className="mt-1 space-y-0.5">{t.answers.map((a) => <li key={a.competency_id}>{a.competency_name}：<b>{a.level_order}. {a.level_name}</b></li>)}</ul>
        {t.comment && <p className="mt-1 whitespace-pre-wrap text-slate-600">{t.comment}</p>}
      </div>
    ))}
  </div>
);

export const DeliverableEvaluations = ({ studentId, deliverables, evaluations, onEvaluated }) => {
  const [target, setTarget] = useState(null);
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {KINDS.map(([kind, label]) => {
        const versions = deliverables.filter((d) => d.kind === kind);
        const latest = versions[0];
        const evals = evaluations.filter((e) => e.deliverable_kind === kind);
        return (
          <div key={kind} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" data-testid={`teacher-deliverable-${kind}`}>
            <p className="font-extrabold text-slate-900">{label}</p>
            {latest ? (
              <div className="mt-2 text-sm">
                <p className="text-xs text-slate-400">最終更新 {fmtDate(latest.created_at)}（全{versions.length}版）</p>
                {latest.url && <a href={latest.url} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center gap-1 break-all font-bold text-teal-700">{latest.url} <ExternalLink className="h-3 w-3 shrink-0" /></a>}
                {latest.text && <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-slate-700">{latest.text}</p>}
              </div>
            ) : <p className="mt-2 text-sm text-slate-400">未登録</p>}
            <button onClick={() => setTarget({ kind, label })} data-testid={`evaluate-button-${kind}`}
              className="mt-4 flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white"><Lock className="h-3 w-3" /> 評価する</button>
            <EvalHistory items={evals} />
          </div>
        );
      })}
      <EvaluationDialog open={!!target} kind={target} studentId={studentId} onOpenChange={(o) => !o && setTarget(null)}
        onSaved={(t) => { setTarget(null); onEvaluated(t); }} />
    </div>
  );
};
