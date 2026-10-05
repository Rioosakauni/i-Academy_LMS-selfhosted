import { useEffect, useState } from "react";
import { ExternalLink, FileUp, Link2, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { api, formatErr } from "@/lib/api";

export const MaterialsManager = ({ courseId }) => {
  const [rows, setRows] = useState([]);
  const [link, setLink] = useState({ title: "", url: "" });
  const [file, setFile] = useState(null);
  const [fileTitle, setFileTitle] = useState("");
  const [busy, setBusy] = useState(null);
  const load = () => api.get(`/admin/courses/${courseId}/materials`).then((r) => setRows(r.data)).catch((e) => toast.error(formatErr(e)));
  useEffect(() => { load(); }, [courseId]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (kind, fn) => {
    setBusy(kind);
    try {
      await fn();
      toast.success("追加しました");
      load();
    } catch (e) {
      toast.error(formatErr(e));
    } finally {
      setBusy(null);
    }
  };

  const addLink = () => {
    if (!link.title.trim() || !/^https?:\/\//.test(link.url.trim())) return toast.error("タイトルと http(s) で始まるURLを入力してください");
    run("link", async () => { await api.post(`/admin/courses/${courseId}/materials`, link); setLink({ title: "", url: "" }); });
  };
  const upload = () => {
    if (!file) return toast.error("ファイルを選択してください");
    if (file.size > 20 * 1024 * 1024) return toast.error("ファイルは20MB以下にしてください");
    const fd = new FormData();
    fd.append("title", fileTitle || file.name);
    fd.append("file", file);
    run("file", async () => { await api.post(`/admin/courses/${courseId}/materials/upload`, fd); setFile(null); setFileTitle(""); });
  };
  const remove = async (id) => {
    if (!window.confirm("この資料を削除しますか？")) return;
    await api.delete(`/admin/materials/${id}`).then(load).catch((e) => toast.error(formatErr(e)));
  };

  return (
    <div className="space-y-3" data-testid="materials-manager">
      {rows.map((m) => (
        <div key={m.id} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm" data-testid={`admin-material-${m.id}`}>
          {m.kind === "file" ? <FileUp className="h-4 w-4 text-slate-400" /> : <Link2 className="h-4 w-4 text-slate-400" />}
          <a href={m.url} target="_blank" rel="noopener noreferrer" className="flex min-w-0 flex-1 items-center gap-1 font-bold hover:underline"><span className="truncate">{m.title}</span><ExternalLink className="h-3 w-3 shrink-0" /></a>
          <button type="button" onClick={() => remove(m.id)} className="rounded-full p-1.5 text-slate-400 hover:text-red-600" data-testid={`admin-material-delete-${m.id}`}><Trash2 className="h-4 w-4" /></button>
        </div>
      ))}
      <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
        <Input placeholder="資料タイトル" value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} data-testid="material-link-title" />
        <Input placeholder="https://" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} data-testid="material-link-url" />
        <button type="button" onClick={addLink} disabled={!!busy} className="flex items-center justify-center gap-1.5 rounded-full border border-slate-300 px-4 py-2 text-sm font-bold disabled:opacity-60" data-testid="material-link-add">
          {busy === "link" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} URLを追加
        </button>
        <Input placeholder="ファイルのタイトル（任意）" value={fileTitle} onChange={(e) => setFileTitle(e.target.value)} data-testid="material-file-title" />
        <input type="file" onChange={(e) => setFile(e.target.files?.[0] || null)} className="min-w-0 max-w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-bold" data-testid="material-file-input" />
        <button type="button" onClick={upload} disabled={!!busy} className="flex items-center justify-center gap-1.5 rounded-full border border-slate-300 px-4 py-2 text-sm font-bold disabled:opacity-60" data-testid="material-file-upload">
          {busy === "file" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />} アップロード
        </button>
      </div>
    </div>
  );
};
