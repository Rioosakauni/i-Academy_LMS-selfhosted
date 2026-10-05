import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, HelpCircle, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/context/AuthContext";
import { ConsultCard, ReflectButton, WorkshopCard } from "@/components/course/CourseActions";
import { FullLoader } from "@/components/RequireAuth";
import { RecommendBadge } from "@/components/course/CourseCards";
import { QuestionBlock } from "@/components/course/QuestionBlock";
import { ReflectionDialog } from "@/components/course/ReflectionDialog";
import { ConsultDialog } from "@/components/course/ConsultDialog";
import { ForumComposer } from "@/components/forum/ForumComposer";
import { Materials, ReflectionHistory, Section, Videos } from "@/components/course/CourseSections";
import { api, formatErr } from "@/lib/api";

const ForumPrompt = ({ course, onDone }) => (
  <div className="mt-6" data-testid="forum-prompt">
    <p className="mb-2 text-sm font-bold text-amber-800">振り返りを保存しました。学んだことをフォーラムで共有してみませんか？</p>
    <ForumComposer courses={[course]} defaultCourseId={course.id} onPosted={onDone} />
  </div>
);

export default function CourseDetail() {
  const { courseId } = useParams();
  const { me } = useAuth();
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [consulting, setConsulting] = useState(false);
  const [justReflected, setJustReflected] = useState(false);

  const load = useCallback(() => api.get(`/student/courses/${courseId}`).then((r) => setData(r.data)).catch((e) => toast.error(formatErr(e))), [courseId]);
  useEffect(() => { load(); }, [load]);

  if (!data) return <FullLoader />;
  const { course, persona } = data;
  const addFeedback = (fb) => setData((d) => ({ ...d, feedbacks: [fb, ...d.feedbacks] }));
  const onSaved = (r) => {
    setOpen(false);
    setJustReflected(true);
    setData((d) => ({ ...d, reflections: [r, ...d.reflections], progress: r.level }));
  };

  return (
    <div className="mx-auto max-w-3xl pt-8">
      <div className="flex items-center justify-between gap-3">
        <Link to="/student/courses" className="inline-flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-slate-900" data-testid="back-to-courses"><ArrowLeft className="h-4 w-4" /> 講座一覧へ</Link>
        {me?.roles?.includes("admin") && (
          <Link to={`/admin/courses?course=${course.id}`} className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white" data-testid="admin-edit-course-link"><Pencil className="h-3.5 w-3.5" /> この講座を編集</Link>
        )}
      </div>
      <header className="mt-5">
        {data.recommended && <RecommendBadge />}
        <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl" data-testid="course-title">{course.title}</h1>
        <p className="mt-2 text-sm font-bold text-orange-600" data-testid="course-persona">現在地：{persona?.text}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {course.keywords.map((k) => <span key={k} className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">#{k}</span>)}
        </div>
        <div className="mt-4 flex max-w-xs items-center gap-3 text-xs font-bold text-slate-500">
          <span className="shrink-0">学習進捗</span><Progress value={data.progress} className="h-1.5 bg-slate-200" /><span data-testid="course-detail-progress">{data.progress}%</span>
        </div>
      </header>
      <Section title="学習コンテクスト" icon={BookOpen} testId="context-section">
        <p className="rounded-xl bg-slate-50 px-4 py-2.5 text-sm text-slate-600">こんな人に：{persona?.description || persona?.text}</p>
        {course.context && <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 sm:text-base">{course.context}</p>}
      </Section>
      <Section title="問い" icon={HelpCircle} iconClass="text-indigo-600" testId="questions-section">
        <div className="space-y-8">
          {[...course.questions].sort((a, b) => a.order - b.order).map((q, i) => (
            <QuestionBlock key={q.id} courseId={course.id} question={q} index={i} initialText={data.entries[q.id]} feedbacks={data.feedbacks} onFeedback={addFeedback} />
          ))}
        </div>
      </Section>
      <Videos urls={course.video_urls} />
      <Materials items={data.materials} />
      {(course.has_workshop || course.workshop_url) && <WorkshopCard url={course.workshop_url} />}
      <ConsultCard onClick={() => setConsulting(true)} />
      <ReflectButton onClick={() => setOpen(true)} />
      {justReflected && <ForumPrompt course={course} onDone={() => setJustReflected(false)} />}
      <ReflectionHistory items={data.reflections} />
      <ReflectionDialog open={open} onOpenChange={setOpen} courseId={course.id} onSaved={onSaved} />
      <ConsultDialog open={consulting} onOpenChange={setConsulting} course={course} />
    </div>
  );
}
