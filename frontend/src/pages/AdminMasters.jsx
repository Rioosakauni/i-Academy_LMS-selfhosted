import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { FullLoader } from "@/components/RequireAuth";
import { PageTitle } from "@/pages/TeacherReflections";
import { api, formatErr } from "@/lib/api";

const save = async (fn, msg = "保存しました") => {
  try {
    const r = await fn();
    toast.success(msg);
    return r.data;
  } catch (e) {
    toast.error(formatErr(e));
    return null;
  }
};

const SaveBtn = ({ onClick, testId }) => (
  <button type="button" onClick={onClick} className="shrink-0 rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white" data-testid={testId}>保存</button>
);

const PersonaRow = ({ p, onSaved }) => {
  const [f, setF] = useState(p);
  return (
    <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3 md:grid-cols-[60px_1fr_1fr_auto_auto]" data-testid={`persona-row-${p.id}`}>
      <span className="self-center text-xs font-bold text-slate-400">{p.id}</span>
      <Input value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} data-testid={`persona-text-${p.id}`} />
      <Input value={f.description || ""} placeholder="説明（学習コンテクストの既定文）" onChange={(e) => setF({ ...f, description: e.target.value })} data-testid={`persona-desc-${p.id}`} />
      <label className="flex items-center gap-1.5 text-xs font-bold"><Checkbox checked={f.active !== false} onCheckedChange={(v) => setF({ ...f, active: !!v })} data-testid={`persona-active-${p.id}`} /> 表示</label>
      <SaveBtn testId={`persona-save-${p.id}`} onClick={async () => {
        const d = await save(() => api.put(`/admin/personas/${p.id}`, { text: f.text, description: f.description || "", phase: f.phase || "pre", active: f.active !== false }));
        if (d) onSaved(d);
      }} />
    </div>
  );
};

const CompetencyCard = ({ c, levels }) => {
  const [f, setF] = useState({ name: c.name, active: c.active !== false, descriptors: levels.map((l) => c.descriptors.find((d) => d.level_id === l.id)?.text || "") });
  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" data-testid={`competency-card-${c.id}`}>
      <div className="flex gap-2">
        <Input value={f.name} className="font-bold" onChange={(e) => setF({ ...f, name: e.target.value })} data-testid={`competency-name-${c.id}`} />
        <SaveBtn testId={`competency-save-${c.id}`} onClick={() => save(() => api.put(`/admin/competencies/${c.id}`, f))} />
      </div>
      {levels.map((l, i) => (
        <label key={l.id} className="flex items-center gap-2 text-xs">
          <span className="w-20 shrink-0 font-bold text-slate-500">{l.order}. {l.name}</span>
          <Input value={f.descriptors[i]} onChange={(e) => setF({ ...f, descriptors: f.descriptors.map((d, j) => (j === i ? e.target.value : d)) })} data-testid={`competency-desc-${c.id}-${l.id}`} />
        </label>
      ))}
    </div>
  );
};

const LevelRow = ({ l }) => {
  const [name, setName] = useState(l.name);
  return (
    <div className="flex items-center gap-2" data-testid={`level-row-${l.id}`}>
      <span className="w-6 text-xs font-bold text-slate-400">{l.order}</span>
      <Input value={name} onChange={(e) => setName(e.target.value)} className="w-40" data-testid={`level-name-${l.id}`} />
      <SaveBtn testId={`level-save-${l.id}`} onClick={() => save(() => api.put(`/admin/rubric-levels/${l.id}`, { name }))} />
    </div>
  );
};

export default function AdminMasters() {
  const [m, setM] = useState(null);
  useEffect(() => {
    Promise.all([api.get("/admin/personas"), api.get("/admin/competencies"), api.get("/masters/rubric-levels")])
      .then(([p, c, l]) => setM({ personas: p.data, comps: c.data, levels: l.data })).catch((e) => toast.error(formatErr(e)));
  }, []);
  if (!m) return <FullLoader />;

  const addPersona = async () => {
    const d = await save(() => api.post("/admin/personas", { text: "新しい現在地", description: "", phase: "pre", active: false }), "追加しました（非表示）");
    if (d) setM({ ...m, personas: [...m.personas, d] });
  };

  return (
    <div className="pt-10">
      <PageTitle eyebrow="ADMIN" title="マスタの編集" desc="現在地・コンピテンシーとルーブリックをコードを書き換えずに更新できます。" testId="admin-masters-title" />
      <section className="mt-8">
        <h2 className="text-base font-extrabold md:text-lg">現在地（ペルソナ）</h2>
        <div className="mt-3 space-y-2">{m.personas.map((p) => <PersonaRow key={p.id} p={p} onSaved={(d) => setM({ ...m, personas: m.personas.map((x) => (x.id === d.id ? d : x)) })} />)}</div>
        <button onClick={addPersona} className="mt-2 flex items-center gap-1 text-sm font-bold text-amber-700" data-testid="persona-add"><Plus className="h-4 w-4" /> 現在地を追加</button>
      </section>
      <section className="mt-10">
        <h2 className="text-base font-extrabold md:text-lg">発達段階の名称</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{m.levels.map((l) => <LevelRow key={l.id} l={l} />)}</div>
      </section>
      <section className="mt-10">
        <h2 className="text-base font-extrabold md:text-lg">コンピテンシーとルーブリック</h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">{m.comps.map((c) => <CompetencyCard key={c.id} c={c} levels={m.levels} />)}</div>
      </section>
    </div>
  );
}
