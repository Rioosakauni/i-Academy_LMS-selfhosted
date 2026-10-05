import { useCallback, useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { selectCls } from "@/components/forum/ForumComposer";
import { ReflectionList } from "@/components/teacher/StudentSections";
import { api, formatErr } from "@/lib/api";

export const PageTitle = ({ eyebrow, title, desc, testId }) => (
  <>
    <p className="text-xs font-bold tracking-widest text-amber-600">{eyebrow}</p>
    <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl" data-testid={testId}>{title}</h1>
    {desc && <p className="mt-2 text-sm text-slate-500">{desc}</p>}
  </>
);

export default function TeacherReflections() {
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [f, setF] = useState({ course_id: "", user_id: "", date_from: "", date_to: "" });
  const [rows, setRows] = useState(null);
  const [dl, setDl] = useState(false);
  const params = Object.fromEntries(Object.entries(f).filter(([, v]) => v));

  const load = useCallback(() => {
    setRows(null);
    api.get("/teacher/reflections", { params: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) })
      .then((r) => setRows(r.data)).catch((e) => { toast.error(formatErr(e)); setRows([]); });
  }, [f]);

  useEffect(() => {
    api.get("/courses").then((r) => setCourses(r.data)).catch(() => {});
    api.get("/teacher/students").then((r) => setStudents(r.data)).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  const download = async () => {
    setDl(true);
    try {
      const { data } = await api.get("/teacher/reflections.csv", { params, responseType: "blob" });
      const url = URL.createObjectURL(data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `reflections_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error("CSVの出力に失敗しました");
    } finally {
      setDl(false);
    }
  };

  return (
    <div className="pt-10">
      <PageTitle eyebrow="REFLECTIONS" title="振り返りデータ" desc="講座・学習者・期間で絞り込み、CSVで出力できます。" testId="teacher-reflections-title" />
      <div className="mt-6 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" data-testid="reflection-filters">
        <select value={f.course_id} onChange={(e) => setF({ ...f, course_id: e.target.value })} className={`${selectCls} max-w-full`} data-testid="filter-course">
          <option value="">すべての講座</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <select value={f.user_id} onChange={(e) => setF({ ...f, user_id: e.target.value })} className={selectCls} data-testid="filter-student">
          <option value="">すべての学習者</option>
          {students.map((s) => <option key={s.user_id} value={s.user_id}>{s.profile?.name || s.email}</option>)}
        </select>
        <label className="text-xs font-bold text-slate-500">開始日<Input type="date" value={f.date_from} onChange={(e) => setF({ ...f, date_from: e.target.value })} className="mt-1 w-40" data-testid="filter-date-from" /></label>
        <label className="text-xs font-bold text-slate-500">終了日<Input type="date" value={f.date_to} onChange={(e) => setF({ ...f, date_to: e.target.value })} className="mt-1 w-40" data-testid="filter-date-to" /></label>
        <button onClick={download} disabled={dl} data-testid="reflections-csv-button"
          className="ml-auto flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">
          {dl ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} CSV出力
        </button>
      </div>
      <p className="mt-4 text-sm font-bold text-slate-600" data-testid="reflections-count">{rows ? `${rows.length}件` : "読み込み中…"}</p>
      <div className="mt-3">
        {rows && <ReflectionList items={rows.map((r) => ({ ...r, course_title: `${r.course_title}　/　${r.student_name}` }))} />}
      </div>
    </div>
  );
}
