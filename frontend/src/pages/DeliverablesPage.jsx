import { useEffect, useState } from "react";
import { ExternalLink, Loader2, Presentation, FolderKanban, BookUser } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FullLoader } from "@/components/RequireAuth";
import { api, fmtDate, formatErr } from "@/lib/api";

const ICONS = { portfolio: BookUser, pitch_slide: Presentation, project_progress: FolderKanban };

const DeliverableCard = ({ item, onSaved }) => {
  const [form, setForm] = useState({ url: item.latest?.url || "", text: item.latest?.text || "" });
  const [busy, setBusy] = useState(false);
  const Icon = ICONS[item.kind];

  const save = async () => {
    if (!form.url.trim() && !form.text.trim()) return toast.error("URLまたはテキストを入力してください");
    if (form.url.trim() && !/^https?:\/\//.test(form.url.trim())) return toast.error("URLは http:// または https:// で始めてください");
    setBusy(true);
    try {
      const { data } = await api.post("/student/deliverables", { kind: item.kind, ...form });
      toast.success(`「${item.label}」を保存しました`);
      onSaved(item.kind, data);
    } catch (e) {
      toast.error(formatErr(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" data-testid={`deliverable-${item.kind}`}>
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><Icon className="h-5 w-5" /></span>
      <p className="mt-3 text-lg font-extrabold text-slate-900">{item.label}</p>
      <p className="mt-1 text-xs text-slate-400" data-testid={`deliverable-updated-${item.kind}`}>
        {item.latest ? `最終更新：${fmtDate(item.latest.created_at)}（${item.versions}回目）` : "未登録"}
      </p>
      <label className="mt-4 text-xs font-bold text-slate-700">共有リンク（Google Drive、Notion、スライド等）</label>
      <Input className="mt-1" placeholder="https://" value={form.url} maxLength={1000} onChange={(e) => setForm({ ...form, url: e.target.value })} data-testid={`deliverable-url-${item.kind}`} />
      {item.latest?.url && (
        <a href={item.latest.url} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center gap-1 text-xs font-bold text-teal-700">登録中のリンクを開く <ExternalLink className="h-3 w-3" /></a>
      )}
      <label className="mt-4 text-xs font-bold text-slate-700">テキスト</label>
      <Textarea className="mt-1" rows={4} maxLength={8000} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} data-testid={`deliverable-text-${item.kind}`} />
      <button onClick={save} disabled={busy} data-testid={`deliverable-save-${item.kind}`}
        className="mt-4 flex items-center justify-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} {item.latest ? "更新する" : "登録する"}
      </button>
    </div>
  );
};

export default function DeliverablesPage() {
  const [items, setItems] = useState(null);
  useEffect(() => { api.get("/student/deliverables").then((r) => setItems(r.data)).catch((e) => toast.error(formatErr(e))); }, []);
  if (!items) return <FullLoader />;
  const onSaved = (kind, latest) => setItems(items.map((i) => (i.kind === kind ? { ...i, latest, versions: i.versions + 1 } : i)));
  return (
    <div className="pt-10">
      <p className="text-xs font-bold tracking-widest text-amber-600">DELIVERABLES</p>
      <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl" data-testid="deliverables-title">最終成果物</h1>
      <p className="mt-2 text-sm text-slate-500">成果物のリンクまたはテキストを登録・更新できます。更新のたびに履歴として保存されます。</p>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {items.map((i) => <DeliverableCard key={i.kind} item={i} onSaved={onSaved} />)}
      </div>
    </div>
  );
}
