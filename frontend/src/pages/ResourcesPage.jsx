import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PageTitle } from "@/pages/TeacherReflections";
import { RESOURCE_KINDS, ResourceCard } from "@/components/resources/ResourceCard";
import { selectCls } from "@/components/forum/ForumComposer";
import { api, formatErr } from "@/lib/api";

const chip = (active) => `rounded-full px-4 py-1.5 text-sm font-bold transition-colors ${active ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600 hover:text-slate-900"}`;

export default function ResourcesPage() {
  const [kind, setKind] = useState("");
  const [sort, setSort] = useState("deadline");
  const [rows, setRows] = useState(null);

  useEffect(() => {
    setRows(null);
    api.get("/resources", { params: { sort, ...(kind ? { kind } : {}) } }).then((r) => setRows(r.data)).catch((e) => { toast.error(formatErr(e)); setRows([]); });
  }, [kind, sort]);

  return (
    <div className="pt-10">
      <PageTitle eyebrow="RESOURCES" title="リソース" desc="イベント・関連講義・自治体プログラム・ファンド・コンテストの情報です。締切を過ぎたものは「終了」と表示されます。" testId="resources-title" />
      <div className="mt-6 flex flex-wrap items-center gap-2" data-testid="resource-filters">
        <button className={chip(!kind)} onClick={() => setKind("")} data-testid="resource-filter-all">すべて</button>
        {Object.entries(RESOURCE_KINDS).map(([k, v]) => (
          <button key={k} className={chip(kind === k)} onClick={() => setKind(k)} data-testid={`resource-filter-${k}`}>{v.label}</button>
        ))}
        <select value={sort} onChange={(e) => setSort(e.target.value)} className={`${selectCls} ml-auto`} data-testid="resource-sort-select">
          <option value="deadline">締切が近い順</option><option value="new">新着順</option>
        </select>
      </div>
      {!rows ? <Loader2 className="mt-8 h-5 w-5 animate-spin text-slate-400" /> : !rows.length ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-white/60 p-5 text-sm text-slate-400" data-testid="resources-empty">該当するリソースはありません</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="resource-list">
          {rows.map((r) => <ResourceCard key={r.id} r={r} />)}
        </div>
      )}
    </div>
  );
}
