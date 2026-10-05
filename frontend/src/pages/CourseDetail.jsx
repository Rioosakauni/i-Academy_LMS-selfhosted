import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink, MessageCircleQuestion, NotebookPen, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import { FullLoader } from "@/components/RequireAuth";
import { RecommendBadge } from "@/components/course/CourseCards";
import { QuestionBlock } from "@/components/course/QuestionBlock";
import { ReflectionDialog } from "@/components/course/ReflectionDialog";
import { ConsultDialog } from "@/components/course/ConsultDialog";
import { ForumComposer } from "@/components/forum/ForumComposer";
import { Materials, ReflectionHistory, Section, Videos } from "@/components/course/CourseSections";
import { api, formatErr } from "@/lib/api";

const ActionPanel = ({ data, onReflect, onConsult }) => {
  const { course, progress } = data;
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-24" data-testid="course-actions">
      <div>
        <div className="flex justify-between text-xs font-bold text-slate-500"><span>学習進捗</span><span data-testid="course-detail-progress">{progress}%</span></div>
        <Progress value={progress} className="mt-1.5 h-2 bg-slate-100" />
      </div>
      <button onClick={onReflect} data-testid="open-reflection-button"
        className="flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-bold text-white transition-transform hover:scale-[1.02]">
        <NotebookPen className="h-4 w-4" /> 振り返りをする
      </button>
      {course.workshop_url && (
        <a href={course.workshop_url} target="_blank" rel="noopener noreferrer" data-testid="workshop-button"
          className="flex w-full items-center justify-center gap-2 rounded-full border border-amber-500 px-5 py-3 text-sm font-bold text-amber-700 hover:bg-amber-50">
          ワークショップに参加 <ExternalLink className="h-4 w-4" />
        </a>
      )}
      <button onClick={onConsult} data-testid="consult-button"
        className="flex w-full items-center justify-center gap-2 rounded-full border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
        <MessageCircleQuestion className="h-4 w-4" /> 相談する
      </button>
    </div>
  );
};

const ForumPrompt = ({ course, onDone }) => (
  <div className="mt-6" data-testid="forum-prompt">
    <p className="mb-2 text-sm font-bold text-amber-800">振り返りを保存しました。学んだことをフォーラムで共有してみませんか？</p>
    <ForumComposer courses={[course]} defaultCourseId={course.id} onPosted={onDone} />
  </div>
);

export default function CourseDetail() {
  const { courseId } = useParams();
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
    <div className="pt-8">
      <Link to="/student/courses" className="inline-flex items-center gap-1 text-sm font-bold text-slate-500 hover:text-slate-900" data-testid="back-to-courses"><ArrowLeft className="h-4 w-4" /> 講座一覧へ</Link>
      <header className="mt-5">
        {data.recommended && <RecommendBadge />}
        <h1 className="mt-3 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl" data-testid="course-title">{course.title}</h1>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {course.keywords.map((k) => <span key={k} className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 shadow-sm">#{k}</span>)}
        </div>
      </header>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <Section title="学習コンテクスト" icon={UserRound} testId="context-section">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold text-slate-400">こんな人へ</p>
              <p className="mt-1 text-base font-bold text-slate-900">{persona?.text}</p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{course.context || persona?.description}</p>
            </div>
          </Section>
          <Section title="問い" testId="questions-section">
            <div className="space-y-4">
              {[...course.questions].sort((a, b) => a.order - b.order).map((q, i) => (
                <QuestionBlock key={q.id} courseId={course.id} question={q} index={i} initialText={data.entries[q.id]} feedbacks={data.feedbacks} onFeedback={addFeedback} />
              ))}
            </div>
          </Section>
          <Videos urls={course.video_urls} />
          <Materials items={data.materials} />
          {justReflected && <ForumPrompt course={course} onDone={() => setJustReflected(false)} />}
          <ReflectionHistory items={data.reflections} />
        </div>
        <aside className="order-first lg:order-none"><ActionPanel data={data} onReflect={() => setOpen(true)} onConsult={() => setConsulting(true)} /></aside>
      </div>
      <ReflectionDialog open={open} onOpenChange={setOpen} courseId={course.id} onSaved={onSaved} />
      <ConsultDialog open={consulting} onOpenChange={setConsulting} course={course} />
    </div>
  );
}
