import { useEffect, useState } from "react";
import { ExternalLink, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { selectCls } from "@/components/forum/ForumComposer";
import { PageTitle } from "@/pages/TeacherReflections";
import { api, fmtDate, formatErr } from "@/lib/api";

const EMPTY = { kind: "event", title: "", url: "", description: "" };

export default function AdminEvents() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const load = () => api.get("/events").then((r) => setRows(r.data)).catch((e) => toast.error(formatErr(e)));
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !/^https?:\/\//.test(form.url.trim())) return toast.error("タイトルと http(s) で始まるURLを入力してください");
    setBusy(true);
    try {
      await api.post("/admin/events", form);
      toast.success("追加しました");
      setForm(EMPTY);
      load();
    } catch (err) {
      toast.error(formatErr(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm("削除しますか？")) return;
    try {
      await api.delete(`/admin/events/${id}`);
      load();
    } catch (e) {
      toast.error(formatErr(e));
    }
  };

  return (
    <div className="pt-10">
      <PageTitle eyebrow="ADMIN" title="イベント・関連講義" desc="学生の講座一覧ページ上部に表示されます。" testId="admin-events-title" />
      <form onSubmit={submit} noValidate className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-[140px_1fr_1fr]" data-testid="event-form">
        <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className={selectCls} data-testid="event-kind-select">
          <option value="event">イベント</option><option value="lecture">関連講義</option>
        </select>
        <Input placeholder="タイトル" value={form.title} maxLength={200} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="event-title-input" />
        <Input placeholder="https://" value={form.url} maxLength={1000} onChange={(e) => setForm({ ...form, url: e.target.value })} data-testid="event-url-input" />
        <Input placeholder="説明（任意）" value={form.description} maxLength={500} className="md:col-span-2" onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="event-description-input" />
        <button type="submit" disabled={busy} className="flex items-center justify-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60" data-testid="event-submit-button">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} 追加する
        </button>
      </form>
      <div className="mt-6 space-y-2" data-testid="admin-event-list">
        {!rows.length && <p className="text-sm text-slate-400">登録はありません</p>}
        {rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" data-testid={`admin-event-${r.id}`}>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold">{r.kind === "event" ? "イベント" : "関連講義"}</span>
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-1 font-bold text-slate-900 hover:underline"><span className="truncate">{r.title}</span><ExternalLink className="h-3.5 w-3.5 shrink-0" /></a>
            <span className="text-xs text-slate-400">{fmtDate(r.created_at)}</span>
            <button onClick={() => remove(r.id)} className="rounded-full p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" data-testid={`admin-event-delete-${r.id}`}><Trash2 className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
