import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { FullLoader } from "@/components/RequireAuth";
import { CourseEditor } from "@/components/admin/CourseEditor";
import { PageTitle } from "@/pages/TeacherReflections";
import { api, formatErr } from "@/lib/api";

export default function AdminCourses() {
  const [m, setM] = useState(null);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    Promise.all([api.get("/admin/courses"), api.get("/admin/personas"), api.get("/admin/competencies")])
      .then(([c, p, k]) => {
        setM({ courses: c.data, personas: p.data, competencies: k.data });
        const want = new URLSearchParams(window.location.search).get("course");
        setSelected(c.data.some((x) => x.id === want) ? want : c.data[0]?.id || null);
      })
      .catch((e) => toast.error(formatErr(e)));
  }, []);

  if (!m) return <FullLoader />;
  const course = selected === "new" ? { title: "", persona_id: m.personas[0]?.id, questions: [], active: true } : m.courses.find((c) => c.id === selected);
  const onSaved = (c) => {
    const exists = m.courses.some((x) => x.id === c.id);
    setM({ ...m, courses: exists ? m.courses.map((x) => (x.id === c.id ? c : x)) : [...m.courses, c] });
    setSelected(c.id);
  };

  return (
    <div className="pt-10">
      <PageTitle eyebrow="ADMIN" title="講座の管理" desc="講座ごとの問い・動画・補足資料・ワークショップや相談フォームのURL・AIへの追加指示を編集できます。" testId="admin-courses-title" />
      <div className="mt-6 grid gap-6 lg:grid-cols-[280px_1fr] [&>*]:min-w-0">
        <div className="space-y-1 lg:sticky lg:top-24 lg:self-start" data-testid="admin-course-list">
          {m.courses.map((c) => (
            <button key={c.id} onClick={() => setSelected(c.id)} data-testid={`admin-course-${c.id}`}
              className={`block w-full rounded-xl px-3 py-2 text-left text-sm font-semibold transition-colors ${selected === c.id ? "bg-slate-900 text-white" : "bg-white text-slate-700 hover:bg-slate-100"} ${c.active === false ? "opacity-50" : ""}`}>
              {c.title}
            </button>
          ))}
          <button onClick={() => setSelected("new")} className="flex w-full items-center gap-1 rounded-xl px-3 py-2 text-sm font-bold text-amber-700 hover:bg-amber-50" data-testid="admin-course-new"><Plus className="h-4 w-4" /> 講座を追加</button>
        </div>
        {course && <CourseEditor key={selected} course={course} personas={m.personas} competencies={m.competencies} onSaved={onSaved} />}
      </div>
    </div>
  );
}
