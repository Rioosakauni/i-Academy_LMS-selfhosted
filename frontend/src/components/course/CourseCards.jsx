import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { ResourceCard } from "@/components/resources/ResourceCard";

export const ResourcesPreview = ({ items }) => (
  <section className="mt-10" data-testid="resources-preview">
    <div className="flex items-end justify-between gap-3">
      <h2 className="text-base font-extrabold text-slate-900 md:text-lg">リソース（締切が近い順）</h2>
      <Link to="/member/resources" className="text-xs font-bold text-amber-700 hover:underline" data-testid="resources-see-all">すべて見る</Link>
    </div>
    {items.length === 0 ? (
      <p className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-white/60 p-5 text-sm text-slate-400" data-testid="resources-preview-empty">
        現在お知らせはありません
      </p>
    ) : (
      <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
        {items.map((r) => <ResourceCard key={r.id} r={r} compact />)}
      </div>
    )}
  </section>
);

export const RecommendBadge = () => (
  <span className="flex w-fit items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-bold text-white" data-testid="recommend-badge">
    <Sparkles className="h-3 w-3" /> あなたへのおすすめ
  </span>
);

export const CourseCard = ({ course }) => (
  <Link to={`/member/courses/${course.id}`} data-testid={`course-card-${course.id}`}
    className={`group flex flex-col rounded-2xl border bg-white p-5 shadow-sm transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-md ${course.recommended ? "border-amber-400 ring-2 ring-amber-200" : "border-slate-200"}`}>
    {course.recommended && <RecommendBadge />}
    <span className={`text-xs text-slate-500 ${course.recommended ? "mt-3" : ""}`}>{course.persona_text}</span>
    <span className="mt-1 text-base font-extrabold leading-snug text-slate-900">{course.title}</span>
    <span className="mt-3 flex flex-wrap gap-1.5">
      {course.keywords.slice(0, 4).map((k) => <span key={k} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">#{k}</span>)}
    </span>
    <span className="mt-auto pt-5">
      <span className="flex items-center justify-between text-xs font-bold text-slate-500">
        <span>進捗</span><span data-testid={`course-progress-${course.id}`}>{course.progress}%</span>
      </span>
      <Progress value={course.progress} className="mt-1.5 h-1.5 bg-slate-100" />
    </span>
  </Link>
);
