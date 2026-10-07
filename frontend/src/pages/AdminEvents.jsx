import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { selectCls } from "@/components/forum/ForumComposer";
import { PageTitle } from "@/pages/TeacherReflections";
import { ClosedBadge, KindBadge, RESOURCE_KINDS, fmtDay } from "@/components/resources/ResourceCard";
import { useAuth } from "@/context/AuthContext";
import { api, formatErr } from "@/lib/api";

const EMPTY = { kind: "event", title: "", url: "", organizer: "", summary: "", target: "", deadline: "", status: "published" };

const ResourceForm = ({ editing, onSaved, onCancel }) => {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setForm(editing ? { ...EMPTY, ...editing, deadline: editing.deadline || "" } : EMPTY); }, [editing]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !/^https?:\/\//.test(form.url.trim())) return toast.error("タイトルと http(s) で始まるURLを入力してください");
    setBusy(true);
    const body = { ...form, deadline: form.deadline || null };
    try {
      if (editing) await api.put(`/mentor/resources/${editing.id}`, body);
      else await api.post("/mentor/resources", body);
      toast.success(editing ? "更新しました" : "追加しました");
      setForm(EMPTY);
      onSaved();
    } catch (err) {
      toast.error(formatErr(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2" data-testid="resource-form">
      <p className="font-extrabold text-slate-900 md:col-span-2">{editing ? "リソースを編集" : "リソースを追加"}</p>
      <label className="text-xs font-bold text-slate-500">種別
        <select value={form.kind} onChange={set("kind")} className={`${selectCls} mt-1 w-full`} data-testid="resource-kind-select">
          {Object.entries(RESOURCE_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </label>
      <label className="text-xs font-bold text-slate-500">掲載状態
        <select value={form.status} onChange={set("status")} className={`${selectCls} mt-1 w-full`} data-testid="resource-status-select">
          <option value="published">掲載中</option><option value="hidden">非表示</option>
        </select>
      </label>
      <Input placeholder="タイトル" value={form.title} maxLength={200} onChange={set("title")} data-testid="resource-title-input" />
      <Input placeholder="https://" value={form.url} maxLength={1000} onChange={set("url")} data-testid="resource-url-input" />
      <Input placeholder="主催者" value={form.organizer} maxLength={200} onChange={set("organizer")} data-testid="resource-organizer-input" />
      <Input placeholder="対象（例：大学生・起業準備中の方）" value={form.target} maxLength={500} onChange={set("target")} data-testid="resource-target-input" />
      <Textarea placeholder="概要" rows={3} value={form.summary} maxLength={2000} onChange={set("summary")} className="md:col-span-2" data-testid="resource-summary-input" />
      <label className="text-xs font-bold text-slate-500">締切日（任意）
        <Input type="date" value={form.deadline} onChange={set("deadline")} className="mt-1" data-testid="resource-deadline-input" />
      </label>
      <div className="flex items-end gap-2">
        <button type="submit" disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60" data-testid="resource-submit-button">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {editing ? "更新する" : "追加する"}
        </button>
        {editing && <button type="button" onClick={onCancel} className="rounded-full border border-slate-300 px-5 py-2.5 text-sm font-bold" data-testid="resource-cancel-button">キャンセル</button>}
      </div>
    </form>
  );
};

const Row = ({ r, isAdmin, onEdit, onToggle, onDelete }) => (
  <div className={`flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${r.status === "hidden" ? "opacity-60" : ""}`} data-testid={`manage-resource-${r.id}`}>
    <KindBadge kind={r.kind} />
    {r.is_closed && <ClosedBadge />}
    {r.status === "hidden" && <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">非表示</span>}
    <div className="min-w-0 flex-1">
      <a href={r.url} target="_blank" rel="noopener noreferrer" className="block truncate font-bold text-slate-900 hover:underline">{r.title}</a>
      <p className="truncate text-xs text-slate-500">{[r.organizer, r.deadline && `締切 ${fmtDay(r.deadline)}`].filter(Boolean).join("・")}</p>
    </div>
    <button onClick={() => onEdit(r)} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900" aria-label="編集" data-testid={`resource-edit-${r.id}`}><Pencil className="h-4 w-4" /></button>
    <button onClick={() => onToggle(r)} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-900" aria-label={r.status === "hidden" ? "掲載する" : "非表示にする"} data-testid={`resource-toggle-${r.id}`}>
      {r.status === "hidden" ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
    </button>
    {isAdmin && <button onClick={() => onDelete(r)} className="rounded-full p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="削除" data-testid={`resource-delete-${r.id}`}><Trash2 className="h-4 w-4" /></button>}
  </div>
);

export default function ResourceManager() {
  const { me } = useAuth();
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const load = () => api.get("/mentor/resources").then((r) => setRows(r.data)).catch((e) => toast.error(formatErr(e)));
  useEffect(() => { load(); }, []);

  const run = async (fn, msg) => {
    try { await fn(); toast.success(msg); load(); } catch (e) { toast.error(formatErr(e)); }
  };
  const toggle = (r) => run(() => api.patch(`/mentor/resources/${r.id}/status`, { status: r.status === "hidden" ? "published" : "hidden" }),
    r.status === "hidden" ? "掲載しました" : "非表示にしました");
  const remove = (r) => window.confirm(`「${r.title}」を削除しますか？`) && run(() => api.delete(`/admin/resources/${r.id}`), "削除しました");

  return (
    <div className="pt-10">
      <PageTitle eyebrow="RESOURCES" title="リソース管理" desc="メンバーの「リソース」ページに表示されます。メンターと管理者が追加・編集・非表示にできます。" testId="manage-resources-title" />
      <ResourceForm editing={editing} onSaved={() => { setEditing(null); load(); }} onCancel={() => setEditing(null)} />
      <div className="mt-6 space-y-2" data-testid="manage-resource-list">
        {!rows.length && <p className="text-sm text-slate-400">登録はありません</p>}
        {rows.map((r) => <Row key={r.id} r={r} isAdmin={me.roles.includes("admin")} onToggle={toggle} onDelete={remove}
          onEdit={(x) => { setEditing(x); window.scrollTo({ top: 0, behavior: "smooth" }); }} />)}
      </div>
    </div>
  );
}
