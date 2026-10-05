import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays, GraduationCap, Sparkles } from "lucide-react";
import { Progress } from "@/components/ui/progress";

const KIND = {
  event: { label: "イベント", icon: CalendarDays, cls: "bg-amber-100 text-amber-800" },
  lecture: { label: "関連講義", icon: GraduationCap, cls: "bg-teal-100 text-teal-800" },
};

export const EventsSection = ({ events }) => (
  <section className="mt-10" data-testid="events-section">
    <h2 className="text-base font-extrabold text-slate-900 md:text-lg">イベント・関連講義</h2>
    {events.length === 0 ? (
      <p className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-white/60 p-5 text-sm text-slate-400" data-testid="events-empty">
        現在お知らせはありません
      </p>
    ) : (
      <div className="mt-3 flex gap-3 overflow-x-auto pb-2">
        {events.map((e) => {
          const k = KIND[e.kind];
          const Icon = k.icon;
          return (
            <a key={e.id} href={e.url} target="_blank" rel="noopener noreferrer" data-testid={`event-card-${e.id}`}
              className="group flex w-72 shrink-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-transform hover:-translate-y-0.5">
              <span className={`flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${k.cls}`}><Icon className="h-3 w-3" /> {k.label}</span>
              <span className="mt-2 line-clamp-2 text-sm font-bold text-slate-900">{e.title}</span>
              {e.description && <span className="mt-1 line-clamp-2 text-xs text-slate-500">{e.description}</span>}
              <span className="mt-auto flex items-center gap-1 pt-3 text-xs font-bold text-slate-500 group-hover:text-slate-900">開く <ArrowUpRight className="h-3.5 w-3.5" /></span>
            </a>
          );
        })}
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
  <Link to={`/student/courses/${course.id}`} data-testid={`course-card-${course.id}`}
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
