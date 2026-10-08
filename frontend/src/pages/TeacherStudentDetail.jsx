import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { FullLoader } from "@/components/RequireAuth";
import { AssessmentRadar, AssessmentTable } from "@/components/assessment/AssessmentHistory";
import { MemberEcoStatus } from "@/components/eco/MemberEcoStatus";
import { CompareRadar } from "@/components/teacher/CompareRadar";
import { Block, DeliverableEvaluations, Empty, ProfileCard, ReflectionList, STATUS } from "@/components/teacher/StudentSections";
import { api, fmtDate, formatErr } from "@/lib/api";

export default function TeacherStudentDetail() {
  const { userId } = useParams();
  const [d, setD] = useState(null);
  const [comps, setComps] = useState([]);

  useEffect(() => {
    api.get(`/mentor/members/${userId}`).then((r) => setD(r.data)).catch((e) => toast.error(formatErr(e)));
    api.get("/masters/competencies").then((r) => setComps(r.data)).catch(() => {});
  }, [userId]);

  if (!d) return <FullLoader />;
  return (
    <div className="pt-8">
      <Link to="/mentor" className="inline-flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-slate-900" data-testid="back-to-dashboard"><ArrowLeft className="h-4 w-4" /> 進捗ダッシュボードへ</Link>
      <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl" data-testid="student-detail-name">{d.profile?.name || "（プロフィール未設定）"}</h1>
      <ProfileCard profile={d.profile} persona={d.persona} email={d.user.email} />
      <MemberEcoStatus userId={userId} />
      <Block title="自己アセスメント × メンター評価の比較（メンターのみ閲覧）" testId="student-compare">
        {!d.self_assessments.length && !d.teacher_assessments.length ? <Empty>自己アセスメント・メンター評価がまだありません</Empty> : (
          <>
            <p className="mb-2 text-xs text-slate-500">実線＝メンバーの最新の自己アセスメント、破線＝メンター評価（成果物ごとの最新）。カーソルを合わせると、どの成果物についての評価かを表示します。</p>
            <CompareRadar competencies={comps} selfLatest={d.self_assessments[d.self_assessments.length - 1]} evaluations={d.teacher_assessments} />
          </>
        )}
      </Block>
      <Block title={`経年自己アセスメント（${d.self_assessments.length}回）`} testId="student-assessments">
        {!d.self_assessments.length ? <Empty>まだ実施されていません</Empty> : (
          <div className="space-y-4"><AssessmentRadar competencies={comps} history={d.self_assessments} /><AssessmentTable competencies={comps} history={d.self_assessments} /></div>
        )}
      </Block>
      <Block title="最終成果物とコンピテンシー評価（メンターのみ閲覧）" testId="student-deliverables">
        <DeliverableEvaluations studentId={d.user.id} deliverables={d.deliverables} evaluations={d.teacher_assessments}
          onEvaluated={(t) => setD({ ...d, teacher_assessments: [t, ...d.teacher_assessments] })} />
      </Block>
      <Block title={`振り返り履歴（${d.reflections.length}件）`} testId="student-reflections"><ReflectionList items={d.reflections} /></Block>
      <Block title={`相談（${d.consultations.length}件）`} testId="student-consultations">
        {!d.consultations.length ? <Empty>相談はありません</Empty> : (
          <div className="space-y-2">
            {d.consultations.map((c) => (
              <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
                <p className="text-xs font-bold text-slate-500">{fmtDate(c.created_at)}・{c.mode_label}・{c.course_title ? `#${c.course_title}` : "講座指定なし"}・<span className="text-amber-700">{STATUS[c.status]}</span></p>
                <p className="mt-1 whitespace-pre-wrap">{c.content}</p>
              </div>
            ))}
          </div>
        )}
      </Block>
    </div>
  );
}
