import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { FullLoader } from "@/components/RequireAuth";
import { Stars } from "@/components/course/ReflectionDialog";
import { PageTitle } from "@/pages/TeacherReflections";
import { api, fmtDate, formatErr } from "@/lib/api";

const RatingRow = ({ r }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm" data-testid={`rating-row-${r.course_id}`}>
      <button onClick={() => setOpen(!open)} disabled={!r.count} className="flex w-full flex-wrap items-center gap-3 p-4 text-left">
        <span className="min-w-0 flex-1 font-bold text-slate-900">{r.title}</span>
        <Stars value={Math.round(r.avg || 0)} size="h-4 w-4" />
        <span className="w-14 text-right text-lg font-extrabold text-slate-900" data-testid={`rating-avg-${r.course_id}`}>{r.avg ?? "—"}</span>
        <span className="w-12 text-right text-xs font-bold text-slate-500" data-testid={`rating-count-${r.course_id}`}>{r.count}件</span>
        <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? "rotate-180" : ""} ${r.count ? "" : "opacity-0"}`} />
      </button>
      {open && (
        <ul className="border-t border-slate-100 px-4 py-3 text-sm">
          {r.items.map((i, idx) => (
            <li key={idx} className="flex flex-wrap items-center gap-3 py-1">
              <span className="font-semibold">{i.student_name}</span><Stars value={i.rating} size="h-3.5 w-3.5" /><span className="text-xs text-slate-400">{fmtDate(i.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default function TeacherRatings() {
  const [rows, setRows] = useState(null);
  useEffect(() => { api.get("/teacher/ratings").then((r) => setRows(r.data)).catch((e) => toast.error(formatErr(e))); }, []);
  if (!rows) return <FullLoader />;
  return (
    <div className="pt-10">
      <PageTitle eyebrow="RATINGS" title="おすすめ度" desc="講座ごとのおすすめ度（1〜5）の平均と件数です。行をクリックすると個別の評価を表示します。" testId="teacher-ratings-title" />
      <div className="mt-6 space-y-2">{rows.map((r) => <RatingRow key={r.course_id} r={r} />)}</div>
    </div>
  );
}
