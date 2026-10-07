import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { PageTitle } from "@/pages/TeacherReflections";
import { Section, Stars } from "@/components/eco/EcoUI";
import { api, fmtDate, formatErr } from "@/lib/api";

const RateRow = ({ t, type, onSaved }) => {
  const [stars, setStars] = useState(t.my_rating?.stars || 0);
  const [comment, setComment] = useState(t.my_rating?.comment || "");
  const save = async () => {
    if (!stars) return toast.error("星を選んでください");
    try { await api.post("/member/ratings", { target_type: type, ref_id: t.ref_id, stars, comment }); toast.success("評価を保存しました"); onSaved(); } catch (e) { toast.error(formatErr(e)); }
  };
  return (
    <div className="rounded-xl border border-slate-100 p-4" data-testid={`rate-${t.ref_id}`}>
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 font-bold">{t.target_name}{t.done_at && <span className="ml-2 text-xs font-normal text-slate-500">相談完了 {fmtDate(t.done_at)}{t.content && `「${t.content}」`}</span>}</p>
        <Stars value={stars} onChange={setStars} testId={`rate-stars-${t.ref_id}`} />
      </div>
      <Textarea rows={2} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="コメント（任意）" className="mt-2" data-testid={`rate-comment-${t.ref_id}`} />
      <button onClick={save} className="mt-2 rounded-full bg-slate-900 px-5 py-2 text-xs font-bold text-white" data-testid={`rate-save-${t.ref_id}`}>{t.my_rating ? "評価を更新" : "評価する"}</button>
    </div>
  );
};

export default function RatingsPage() {
  const [data, setData] = useState(null);
  const load = () => api.get("/member/rating-targets").then((r) => setData(r.data)).catch((e) => toast.error(formatErr(e)));
  useEffect(() => { load(); }, []);
  if (!data) return <Loader2 className="mt-10 h-5 w-5 animate-spin text-slate-400" />;
  const list = (rows, type, empty) => (!rows.length ? <p className="text-sm text-slate-400">{empty}</p>
    : <div className="space-y-3">{rows.map((t) => <RateRow key={t.ref_id} t={t} type={type} onSaved={load} />)}</div>);
  return (
    <div className="pt-10">
      <PageTitle eyebrow="FEEDBACK" title="評価する" testId="ratings-title"
        desc="星1〜5と任意のコメントで評価できます。評価は管理者・メンターと、評価された本人が見られます（本人にはあなたの名前は表示されません）。" />
      <Section title="メンター（相談が完了したもの）" testId="rate-mentors">{list(data.mentors, "mentor", "完了した相談はまだありません")}</Section>
      <Section title="スタートアップ（マッチが成立したもの）" testId="rate-startups">{list(data.startups, "startup", "マッチしたスタートアップはまだありません")}</Section>
    </div>
  );
}
