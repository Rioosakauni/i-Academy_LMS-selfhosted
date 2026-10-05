import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FullLoader } from "@/components/RequireAuth";
import { api, fmtDate, formatErr } from "@/lib/api";

const CONCERN_LABEL = { career: "進路", job: "就職", research: "研究", other: "その他" };

export default function TeacherStudents() {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    api.get("/teacher/students").then((r) => setRows(r.data)).catch((e) => { toast.error(formatErr(e)); setRows([]); });
  }, []);

  if (!rows) return <FullLoader />;
  return (
    <div className="pt-10">
      <p className="text-xs font-bold tracking-widest text-amber-600">TEACHER</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">学習者一覧</h1>
      <p className="mt-2 text-sm text-slate-500">登録済みの学生プロフィールです（進捗・振り返り数などは Phase 4 で追加予定）。</p>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <Table data-testid="teacher-students-table">
          <TableHeader>
            <TableRow>
              <TableHead>名前</TableHead><TableHead>所属</TableHead><TableHead>現在地</TableHead>
              <TableHead>悩み</TableHead><TableHead>同意日時</TableHead><TableHead>メール</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow><TableCell colSpan={6} className="py-10 text-center text-slate-400" data-testid="teacher-students-empty">まだ学生が登録されていません</TableCell></TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.user_id} data-testid={`teacher-student-row-${r.user_id}`}>
                <TableCell className="font-bold">{r.profile?.name || <span className="text-slate-400">未設定</span>}</TableCell>
                <TableCell>{r.profile?.affiliation || "—"}</TableCell>
                <TableCell className="min-w-[220px] text-xs">{r.profile ? `${r.profile.persona_id} ${r.persona_text}` : "—"}</TableCell>
                <TableCell className="text-xs">
                  {(r.profile?.concerns || []).map((c) => CONCERN_LABEL[c]).join("・") || "—"}
                  {r.profile?.concern_other && <span className="block text-slate-500">{r.profile.concern_other}</span>}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs">{fmtDate(r.profile?.consent_at)}</TableCell>
                <TableCell className="text-xs text-slate-500">{r.email}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
