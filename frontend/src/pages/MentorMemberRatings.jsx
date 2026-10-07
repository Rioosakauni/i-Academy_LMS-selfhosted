import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageTitle } from "@/pages/TeacherReflections";
import { Stars } from "@/components/eco/EcoUI";
import { api, fmtDate, formatErr } from "@/lib/api";

export default function MentorMemberRatings() {
  const [rows, setRows] = useState([]);
  const [type, setType] = useState("");
  useEffect(() => { api.get("/mentor/member-ratings").then((r) => setRows(r.data)).catch((e) => toast.error(formatErr(e))); }, []);
  const shown = rows.filter((r) => !type || r.target_type === type);
  const chip = (v, label) => <button onClick={() => setType(v)} data-testid={`member-ratings-filter-${v || "all"}`}
    className={`rounded-full px-4 py-1.5 text-sm font-bold ${type === v ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600"}`}>{label}</button>;
  return (
    <div className="pt-10">
      <PageTitle eyebrow="FEEDBACK" title="メンバーからの評価" testId="member-ratings-title" desc="メンバーがメンター（相談完了後）とスタートアップ（マッチ成立後）を星1〜5で評価した結果です。" />
      <div className="mt-6 flex gap-2">{chip("", "すべて")}{chip("mentor", "メンター")}{chip("startup", "スタートアップ")}</div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <Table>
          <TableHeader><TableRow><TableHead>日時</TableHead><TableHead>メンバー</TableHead><TableHead>対象</TableHead><TableHead>評価</TableHead><TableHead>コメント</TableHead></TableRow></TableHeader>
          <TableBody>
            {!shown.length && <TableRow><TableCell colSpan={5} className="text-slate-400">評価はまだありません</TableCell></TableRow>}
            {shown.map((r) => (
              <TableRow key={r.id} data-testid={`member-rating-${r.id}`}>
                <TableCell className="whitespace-nowrap text-xs">{fmtDate(r.updated_at)}</TableCell>
                <TableCell className="font-bold">{r.member_name}</TableCell>
                <TableCell><span className="mr-1 text-[11px] text-slate-500">{r.target_type === "mentor" ? "メンター" : "スタートアップ"}</span>{r.target_name}</TableCell>
                <TableCell><Stars value={r.stars} testId={`member-rating-stars-${r.id}`} /></TableCell>
                <TableCell className="max-w-sm whitespace-pre-wrap text-sm">{r.comment}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
