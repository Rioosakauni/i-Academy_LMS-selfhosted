import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { PageTitle } from "@/pages/TeacherReflections";
import { api, formatErr } from "@/lib/api";

const TagRow = ({ t, reload }) => {
  const [name, setName] = useState(t.name);
  const save = async (active = t.active) => { try { await api.put(`/admin/tags/${t.id}`, { name, active }); toast.success("更新しました"); reload(); } catch (e) { toast.error(formatErr(e)); } };
  return (
    <div className={`flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 ${t.active ? "" : "opacity-50"}`} data-testid={`tag-row-${t.id}`}>
      <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="flex-1" data-testid={`tag-name-${t.id}`} />
      <button onClick={() => save()} className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-bold" data-testid={`tag-save-${t.id}`}>保存</button>
      <button onClick={() => save(!t.active)} className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-bold" data-testid={`tag-toggle-${t.id}`}>{t.active ? "非表示" : "表示"}</button>
    </div>
  );
};

export default function AdminTags() {
  const [rows, setRows] = useState([]);
  const [name, setName] = useState("");
  const load = () => api.get("/admin/tags").then((r) => setRows(r.data)).catch((e) => toast.error(formatErr(e)));
  useEffect(() => { load(); }, []);
  const add = async () => {
    if (!name.trim()) return;
    try { await api.post("/admin/tags", { name }); setName(""); toast.success("追加しました"); load(); } catch (e) { toast.error(formatErr(e)); }
  };
  return (
    <div className="pt-10">
      <PageTitle eyebrow="TAGS" title="タグ" testId="admin-tags-title" desc="メンバーの興味分野、スタートアップの事業領域・必要なスキルで共通に使うタグです。一致したタグの数で「おすすめ」を表示します。" />
      <div className="mt-6 flex gap-2">
        <Input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="新しいタグ" data-testid="tag-new-input" />
        <button onClick={add} className="shrink-0 rounded-full bg-slate-900 px-5 text-sm font-bold text-white" data-testid="tag-add-button">追加</button>
      </div>
      <div className="mt-4 grid gap-2 md:grid-cols-2" data-testid="tag-list">{rows.map((t) => <TagRow key={`${t.id}-${t.name}-${t.active}`} t={t} reload={load} />)}</div>
    </div>
  );
}
