import { useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { selectCls } from "@/components/forum/ForumComposer";
import { PageTitle } from "@/pages/TeacherReflections";
import { MediationNotice, Section, Stars, TagChips, TagPicker, useTags } from "@/components/eco/EcoUI";
import { useAuth } from "@/context/AuthContext";
import { api, fmtDate, formatErr } from "@/lib/api";

const EMPTY = { org_name: "", description: "", domains: [], location: "", website: "", recruiting_status: "open" };
const EMPTY_NEED = { role: "", skills: [], internship_period: "", workload: "", is_open: true };

const OrgForm = ({ initial, submitLabel, onSubmit }) => {
  const [f, setF] = useState({ ...EMPTY, ...initial });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    if (!f.org_name.trim() || !f.description.trim()) return toast.error("団体名と事業内容を入力してください");
    setBusy(true);
    try { await onSubmit(f); } catch (e) { toast.error(formatErr(e)); } finally { setBusy(false); }
  };
  return (
    <div className="grid gap-3 md:grid-cols-2" data-testid="startup-form">
      <Input placeholder="団体名（メンバーに実名で公開されます）" value={f.org_name} maxLength={100} onChange={set("org_name")} data-testid="startup-org-input" />
      <Input placeholder="所在地" value={f.location} maxLength={100} onChange={set("location")} data-testid="startup-location-input" />
      <Textarea placeholder="事業内容" rows={4} value={f.description} maxLength={3000} onChange={set("description")} className="md:col-span-2" data-testid="startup-description-input" />
      <Input placeholder="Webサイト https://" value={f.website} maxLength={500} onChange={set("website")} data-testid="startup-website-input" />
      <select value={f.recruiting_status} onChange={set("recruiting_status")} className={selectCls} data-testid="startup-recruiting-select">
        <option value="open">募集中</option><option value="closed">募集停止中</option>
      </select>
      <div className="md:col-span-2"><p className="mb-2 text-xs font-bold text-slate-500">事業領域（タグ）</p>
        <TagPicker value={f.domains} onChange={(v) => setF({ ...f, domains: v })} testId="domain-tag" /></div>
      <button onClick={submit} disabled={busy} className="flex w-fit items-center gap-2 rounded-full bg-slate-900 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60" data-testid="startup-submit-button">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {submitLabel}
      </button>
    </div>
  );
};

const NeedForm = ({ initial, onDone }) => {
  const [f, setF] = useState({ ...EMPTY_NEED, ...initial });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    if (!f.role.trim()) return toast.error("役割を入力してください");
    try {
      if (initial?.id) await api.put(`/startup/needs/${initial.id}`, f); else await api.post("/startup/needs", f);
      toast.success("保存しました"); onDone(true);
    } catch (e) { toast.error(formatErr(e)); }
  };
  return (
    <div className="grid gap-3 rounded-xl border border-slate-200 p-4 md:grid-cols-2" data-testid="need-form">
      <Input placeholder="役割（例：SNS運用インターン）" value={f.role} maxLength={100} onChange={set("role")} data-testid="need-role-input" />
      <select value={f.is_open ? "open" : "closed"} onChange={(e) => setF({ ...f, is_open: e.target.value === "open" })} className={selectCls} data-testid="need-open-select">
        <option value="open">募集中</option><option value="closed">停止中</option>
      </select>
      <Input placeholder="インターン期間の目安（例：3か月）" value={f.internship_period} maxLength={100} onChange={set("internship_period")} data-testid="need-period-input" />
      <Input placeholder="稼働の目安（例：週2日・リモート可）" value={f.workload} maxLength={100} onChange={set("workload")} data-testid="need-workload-input" />
      <div className="md:col-span-2"><p className="mb-2 text-xs font-bold text-slate-500">必要なスキル（タグ）</p>
        <TagPicker value={f.skills} onChange={(v) => setF({ ...f, skills: v })} testId="skill-tag" /></div>
      <div className="flex gap-2">
        <button onClick={save} className="rounded-full bg-slate-900 px-5 py-2 text-xs font-bold text-white" data-testid="need-save-button">保存</button>
        <button onClick={() => onDone(false)} className="rounded-full border border-slate-300 px-5 py-2 text-xs font-bold" data-testid="need-cancel-button">キャンセル</button>
      </div>
    </div>
  );
};

const Needs = ({ needs, reload }) => {
  const tags = useTags();
  const [editing, setEditing] = useState(null);
  const tagObjs = (ids) => tags.filter((t) => ids.includes(t.id));
  const del = async (n) => { if (!window.confirm(`「${n.role}」を削除しますか？`)) return; await api.delete(`/startup/needs/${n.id}`).catch((e) => toast.error(formatErr(e))); reload(); };
  return (
    <Section title="必要人材" desc="複数登録できます。必要なスキルのタグがメンバーの興味分野と一致すると「おすすめ」に表示されます。" testId="needs-section">
      <div className="space-y-2">
        {needs.map((n) => editing === n.id ? <NeedForm key={n.id} initial={n} onDone={(ok) => { setEditing(null); ok && reload(); }} /> : (
          <div key={n.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 p-3" data-testid={`my-need-${n.id}`}>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{n.role} <span className="text-xs text-slate-500">{n.is_open ? "募集中" : "停止中"}</span></p>
              <p className="text-xs text-slate-500">{[n.internship_period, n.workload].filter(Boolean).join("・")}</p>
              <div className="mt-1"><TagChips tags={tagObjs(n.skills)} /></div>
            </div>
            <button onClick={() => setEditing(n.id)} className="rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="編集" data-testid={`need-edit-${n.id}`}><Pencil className="h-4 w-4" /></button>
            <button onClick={() => del(n)} className="rounded-full p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="削除" data-testid={`need-delete-${n.id}`}><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
        {editing === "new" ? <NeedForm onDone={(ok) => { setEditing(null); ok && reload(); }} /> : (
          <button onClick={() => setEditing("new")} className="flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-4 py-2 text-xs font-bold text-slate-600" data-testid="need-add-button"><Plus className="h-3.5 w-3.5" /> 必要人材を追加</button>
        )}
      </div>
    </Section>
  );
};

const RatingsReceived = () => {
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get("/startup/ratings").then((r) => setRows(r.data)).catch(() => {}); }, []);
  return (
    <Section title="メンバーからの評価" desc="評価したメンバーは表示されません。" testId="startup-ratings">
      {!rows.length ? <p className="text-sm text-slate-400">まだ評価はありません</p> : rows.map((r, i) => (
        <div key={i} className="border-b border-slate-100 py-2 last:border-0"><Stars value={r.stars} testId={`startup-rating-${i}`} />
          {r.comment && <p className="mt-1 text-sm text-slate-700">{r.comment}</p>}<p className="text-[11px] text-slate-400">{fmtDate(r.updated_at)}</p></div>
      ))}
    </Section>
  );
};

const STATUS_NOTE = {
  pending: "管理者が審査中です。承認されるまで、他のユーザーには表示されません。プロフィールと必要人材は準備できます。",
  rejected: "申請は承認されませんでした。内容を修正して管理者にお問い合わせください。",
  suspended: "このアカウントは管理者により一時停止されています。",
};

export default function StartupHome() {
  const { me, setMe } = useAuth();
  const [data, setData] = useState(null);
  const load = () => api.get("/startup/me").then((r) => setData(r.data)).catch((e) => toast.error(formatErr(e)));
  useEffect(() => { load(); }, []);
  if (!data) return <Loader2 className="mt-10 h-5 w-5 animate-spin text-slate-400" />;
  const s = data.startup;
  const apply = async (f) => { setMe((await api.post("/startup/apply", f)).data); toast.success("申請しました。管理者の承認をお待ちください"); load(); };
  const update = async (f) => { await api.put("/startup/me", f); toast.success("保存しました"); load(); };

  return (
    <div className="pt-10">
      <PageTitle eyebrow="STARTUP" title={s ? s.org_name : "スタートアップとして申請"} testId="startup-title"
        desc={s ? `状態：${s.status_label}` : "団体名・事業内容などは実名でメンバーに公開されます。管理者の承認後に公開されます。"} />
      <MediationNotice />
      {STATUS_NOTE[s?.status] && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800" data-testid="startup-status-note">{STATUS_NOTE[s.status]}</p>}
      {!s && !data.can_apply && <p className="mt-6 rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700" data-testid="startup-apply-blocked">メンバーのアカウント（{me.email}）ではスタートアップの申請はできません。別のアカウントでログインしてください。</p>}
      {!s && data.can_apply && <Section title="申請フォーム" testId="startup-apply-section"><OrgForm submitLabel="申請する" onSubmit={apply} /></Section>}
      {s && s.status !== "suspended" && <>
        <Section title="団体プロフィール" testId="startup-profile-section"><OrgForm key={s.updated_at} initial={s} submitLabel="保存する" onSubmit={update} /></Section>
        <Needs needs={data.needs} reload={load} />
        <RatingsReceived />
      </>}
    </div>
  );
}
