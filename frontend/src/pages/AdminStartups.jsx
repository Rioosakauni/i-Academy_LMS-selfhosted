import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageTitle } from "@/pages/TeacherReflections";
import { Section } from "@/components/eco/EcoUI";
import { api, fmtDate, formatErr } from "@/lib/api";

const btn = "rounded-full border border-slate-300 px-3 py-1 text-xs font-bold hover:bg-slate-50";
const ACTIONS = { pending: [["approved", "承認"], ["rejected", "非承認"]], approved: [["suspended", "一時停止"]], rejected: [["approved", "承認"]], suspended: [["approved", "停止を解除"]] };

const Startups = ({ rows, reload }) => {
  const setStatus = async (s, status) => { try { await api.patch(`/admin/startups/${s.id}/status`, { status }); toast.success("更新しました"); reload(); } catch (e) { toast.error(formatErr(e)); } };
  const del = async (s) => {
    if (!window.confirm(`「${s.org_name}」のアカウントと関連データ（必要人材・マッチ・メッセージ）を削除しますか？`)) return;
    try { await api.delete(`/admin/startups/${s.id}`); toast.success("削除しました"); reload(); } catch (e) { toast.error(formatErr(e)); }
  };
  return (
    <Section title="スタートアップの申請・アカウント" testId="admin-startups">
      <div className="overflow-x-auto"><Table>
        <TableHeader><TableRow><TableHead>団体名</TableHead><TableHead>メール</TableHead><TableHead>状態</TableHead><TableHead>事業領域</TableHead><TableHead>申請日</TableHead><TableHead /></TableRow></TableHeader>
        <TableBody>
          {!rows.length && <TableRow><TableCell colSpan={6} className="text-slate-400">申請はありません</TableCell></TableRow>}
          {rows.map((s) => (
            <TableRow key={s.id} data-testid={`admin-startup-${s.id}`}>
              <TableCell><p className="font-bold">{s.org_name}</p><p className="max-w-xs truncate text-xs text-slate-500">{s.description}</p></TableCell>
              <TableCell className="text-xs">{s.email}</TableCell>
              <TableCell className="whitespace-nowrap text-xs font-bold" data-testid={`admin-startup-status-${s.id}`}>{s.status_label}</TableCell>
              <TableCell className="text-xs">{s.domain_names.join("・")}</TableCell>
              <TableCell className="whitespace-nowrap text-xs">{fmtDate(s.applied_at)}</TableCell>
              <TableCell className="whitespace-nowrap text-right">
                <div className="flex justify-end gap-1">
                  {ACTIONS[s.status].map(([st, label]) => <button key={st} className={btn} onClick={() => setStatus(s, st)} data-testid={`admin-startup-${st}-${s.id}`}>{label}</button>)}
                  <button className={`${btn} text-red-600`} onClick={() => del(s)} data-testid={`admin-startup-delete-${s.id}`}>削除</button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table></div>
    </Section>
  );
};

const Reports = ({ rows, reload }) => {
  const [msgs, setMsgs] = useState(null);
  const run = async (fn, msg) => { try { await fn(); toast.success(msg); reload(); } catch (e) { toast.error(formatErr(e)); } };
  const view = async (r) => { try { setMsgs((await api.get(`/admin/reports/${r.id}/messages`)).data); } catch (e) { toast.error(formatErr(e)); } };
  return (
    <Section title="通報" desc="通報された会話に限り、メッセージ本文を確認できます。" testId="admin-reports">
      {!rows.length && <p className="text-sm text-slate-400">通報はありません</p>}
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.id} className={`rounded-xl border p-4 ${r.status === "resolved" ? "border-slate-100 opacity-60" : "border-red-200"}`} data-testid={`admin-report-${r.id}`}>
            <p className="text-xs text-slate-500">{fmtDate(r.created_at)}・{r.reporter_side === "member" ? `メンバー（${r.member_name} / ${r.anon_id}）→ ${r.org_name}` : `${r.org_name} → メンバー（${r.member_name} / ${r.anon_id}）`}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{r.reason}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {r.match_id && <button className={btn} onClick={() => view(r)} data-testid={`report-messages-${r.id}`}>会話を確認</button>}
              {r.match_id && r.match_status === "active" && <button className={btn} onClick={() => run(() => api.post(`/admin/matches/${r.match_id}/stop`), "会話を停止しました")} data-testid={`report-stop-match-${r.id}`}>会話を停止</button>}
              {r.startup_status === "approved" && <button className={btn} onClick={() => run(() => api.patch(`/admin/startups/${r.startup_id}/status`, { status: "suspended" }), "スタートアップを一時停止しました")} data-testid={`report-suspend-${r.id}`}>スタートアップを一時停止</button>}
              <button className={btn} onClick={() => run(() => api.patch(`/admin/reports/${r.id}`, { status: r.status === "resolved" ? "open" : "resolved" }), "更新しました")} data-testid={`report-resolve-${r.id}`}>{r.status === "resolved" ? "未対応に戻す" : "対応済みにする"}</button>
            </div>
          </div>
        ))}
      </div>
      <Dialog open={!!msgs} onOpenChange={(o) => !o && setMsgs(null)}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto rounded-2xl" data-testid="report-messages-dialog">
          <DialogHeader><DialogTitle>通報された会話</DialogTitle></DialogHeader>
          {msgs?.length === 0 && <p className="text-sm text-slate-400">メッセージはありません</p>}
          {msgs?.map((m) => <div key={m.id} className="rounded-xl bg-slate-50 p-3 text-sm"><p className="text-[11px] font-bold text-slate-500">{m.sender === "member" ? "メンバー" : "スタートアップ"}・{fmtDate(m.created_at)}</p><p className="whitespace-pre-wrap">{m.body}</p></div>)}
        </DialogContent>
      </Dialog>
    </Section>
  );
};

export default function AdminStartups() {
  const [startups, setStartups] = useState([]);
  const [reports, setReports] = useState([]);
  const load = () => Promise.all([api.get("/admin/startups"), api.get("/admin/reports")]).then(([a, b]) => { setStartups(a.data); setReports(b.data); }).catch((e) => toast.error(formatErr(e)));
  useEffect(() => { load(); }, []);
  return (
    <div className="pt-10">
      <PageTitle eyebrow="ECOSYSTEM" title="スタートアップ・通報" testId="admin-startups-title" desc="申請の承認、アカウントの一時停止・削除、通報の確認を行います。" />
      <Startups rows={startups} reload={load} />
      <Reports rows={reports} reload={load} />
    </div>
  );
}
