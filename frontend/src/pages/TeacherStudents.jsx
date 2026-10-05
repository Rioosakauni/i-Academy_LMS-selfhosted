import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FullLoader } from "@/components/RequireAuth";
import { api, formatErr } from "@/lib/api";

export default function TeacherStudents() {
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);

  useEffect(() => {
    api.get("/teacher/students").then((r) => setRows(r.data)).catch((e) => { toast.error(formatErr(e)); setRows([]); });
  }, []);

  if (!rows) return <FullLoader />;
  return (
    <div className="pt-10">
      <p className="text-xs font-bold tracking-widest text-amber-600">TEACHER</p>
      <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl" data-testid="teacher-dashboard-title">進捗ダッシュボード</h1>
      <p className="mt-2 text-sm text-slate-500">進捗率は全講座に対する「各講座の最新の振り返りの学習進捗」の平均です。行をクリックすると詳細を表示します。</p>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <Table data-testid="teacher-students-table">
          <TableHeader>
            <TableRow>
              <TableHead>名前</TableHead><TableHead>所属</TableHead><TableHead>現在地</TableHead>
              <TableHead>進捗率</TableHead><TableHead>振り返り</TableHead><TableHead>アセスメント</TableHead><TableHead>未完了の相談</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={7} className="py-10 text-center text-slate-400" data-testid="teacher-students-empty">まだ学生が登録されていません</TableCell></TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.user_id} data-testid={`teacher-student-row-${r.user_id}`} onClick={() => navigate(`/teacher/students/${r.user_id}`)} className="cursor-pointer hover:bg-amber-50/50">
                <TableCell className="font-bold">{r.profile?.name || <span className="text-slate-400">未設定</span>}<span className="block text-xs font-normal text-slate-400">{r.email}</span></TableCell>
                <TableCell>{r.profile?.affiliation || "—"}</TableCell>
                <TableCell className="min-w-[200px] text-xs">{r.persona_text || "—"}</TableCell>
                <TableCell className="min-w-[120px]"><span className="text-xs font-bold" data-testid={`row-progress-${r.user_id}`}>{r.progress}%</span><Progress value={r.progress} className="mt-1 h-1.5 bg-slate-100" /></TableCell>
                <TableCell data-testid={`row-reflections-${r.user_id}`}>{r.reflection_count}</TableCell>
                <TableCell data-testid={`row-assessments-${r.user_id}`}>{r.assessment_count}</TableCell>
                <TableCell>{r.open_consultations ? <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">{r.open_consultations}</span> : 0}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
