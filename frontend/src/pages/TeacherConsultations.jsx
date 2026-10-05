import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { FullLoader } from "@/components/RequireAuth";
import { selectCls } from "@/components/forum/ForumComposer";
import { STATUS } from "@/components/teacher/StudentSections";
import { PageTitle } from "@/pages/TeacherReflections";
import { api, fmtDate, formatErr } from "@/lib/api";

const STATUS_CLS = { open: "bg-red-100 text-red-700", in_progress: "bg-amber-100 text-amber-800", done: "bg-teal-100 text-teal-800" };

export default function TeacherConsultations() {
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState(null);
  const load = useCallback(() => {
    api.get("/teacher/consultations", { params: status ? { status } : {} }).then((r) => setRows(r.data)).catch((e) => toast.error(formatErr(e)));
  }, [status]);
  useEffect(() => { load(); }, [load]);

  const change = async (id, s) => {
    try {
      await api.patch(`/teacher/consultations/${id}`, { status: s });
      toast.success(`ステータスを「${STATUS[s]}」に変更しました`);
      load();
    } catch (e) {
      toast.error(formatErr(e));
    }
  };

  return (
    <div className="pt-10">
      <PageTitle eyebrow="CONSULTATIONS" title="相談一覧" desc="学生からの相談依頼を確認し、対応状況を管理します。" testId="teacher-consultations-title" />
      <div className="mt-6 flex flex-wrap gap-2">
        {[["", "すべて"], ...Object.entries(STATUS)].map(([k, label]) => (
          <button key={k || "all"} onClick={() => setStatus(k)} aria-pressed={status === k} data-testid={`consult-filter-${k || "all"}`}
            className={`rounded-full px-4 py-1.5 text-xs font-bold ${status === k ? "bg-slate-900 text-white" : "bg-white text-slate-600"}`}>{label}</button>
        ))}
      </div>
      {!rows ? <FullLoader /> : (
        <div className="mt-4 space-y-3" data-testid="consultation-list">
          {!rows.length && <p className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-sm text-slate-400">相談はありません</p>}
          {rows.map((c) => (
            <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" data-testid={`consultation-${c.id}`}>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className={`rounded-full px-2.5 py-0.5 ${STATUS_CLS[c.status]}`}>{c.status_label}</span>
                <Link to={`/teacher/students/${c.user_id}`} className="text-slate-900 hover:underline">{c.student_name}</Link>
                <span className="text-slate-500">{c.mode_label}</span>
                <span className="text-teal-700">{c.course_title ? `#${c.course_title}` : "講座指定なし"}</span>
                <span className="text-slate-400">{fmtDate(c.created_at)}</span>
                <select value={c.status} onChange={(e) => change(c.id, e.target.value)} className={`${selectCls} ml-auto h-9`} data-testid={`consultation-status-${c.id}`}>
                  {Object.entries(STATUS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-800">{c.content}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
