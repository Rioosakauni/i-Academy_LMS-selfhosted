import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, LineChart, MapPin } from "lucide-react";
import { toast } from "sonner";
import { FullLoader } from "@/components/RequireAuth";
import { CourseCard, RecommendBadge, ResourcesPreview } from "@/components/course/CourseCards";
import { JourneyItem, JourneyPath } from "@/components/Journey";
import { api, formatErr } from "@/lib/api";

const Featured = ({ course }) => (
  <Link to={`/member/courses/${course.id}`} data-testid="featured-course"
    className="group relative mt-4 block overflow-hidden rounded-3xl bg-slate-900 p-6 text-white shadow-lg sm:p-8">
    <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-amber-500/20 blur-2xl" />
    <RecommendBadge />
    <p className="mt-4 text-sm text-white/70">{course.persona_text}</p>
    <p className="mt-1 max-w-2xl text-2xl font-extrabold leading-snug sm:text-3xl">{course.title}</p>
    <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-slate-900 transition-transform group-hover:translate-x-1">
      この講座で学ぶ <ArrowRight className="h-4 w-4" />
    </span>
  </Link>
);

export default function StudentCourses() {
  const [data, setData] = useState(null);
  const [events, setEvents] = useState([]);

  useEffect(() => {
    api.get("/member/courses").then((r) => setData(r.data)).catch((e) => toast.error(formatErr(e)));
    api.get("/resources", { params: { sort: "deadline" } }).then((r) => setEvents(r.data.filter((x) => !x.is_closed).slice(0, 6))).catch(() => {});
  }, []);

  if (!data) return <FullLoader />;
  const featured = data.courses.find((c) => c.recommended);
  return (
    <div className="pt-10">
      <p className="text-xs font-bold tracking-widest text-amber-600">COURSES</p>
      <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl" data-testid="courses-title">講座一覧</h1>
      {data.persona && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600" data-testid="current-persona">
          <MapPin className="h-4 w-4 text-amber-600" /> あなたの現在地：<b className="text-slate-900">{data.persona.text}</b>
          <Link to="/member/profile" className="text-xs font-bold text-amber-700 underline-offset-2 hover:underline" data-testid="change-persona-link">変更する</Link>
        </p>
      )}
      <Link to="/member/assessment" data-testid="assessment-cta"
        className="mt-5 inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-800 shadow-sm transition-transform hover:scale-[1.02]">
        <LineChart className="h-4 w-4 text-amber-600" /> 経年学習アセスメント
      </Link>
      <ResourcesPreview items={events} />
      {featured && <section className="mt-10"><h2 className="text-base font-extrabold text-slate-900 md:text-lg">いまのあなたに</h2><Featured course={featured} /></section>}
      <section className="mt-12">
        <h2 className="text-base font-extrabold text-slate-900 md:text-lg">すべての講座</h2>
        <div className="mt-4">
          <JourneyPath testId="course-grid">
            {data.courses.map((c, i) => (
              <JourneyItem key={c.id} index={i} marker={c.recommended} overlap="md:-mt-20"><CourseCard course={c} /></JourneyItem>
            ))}
          </JourneyPath>
        </div>
      </section>
    </div>
  );
}
