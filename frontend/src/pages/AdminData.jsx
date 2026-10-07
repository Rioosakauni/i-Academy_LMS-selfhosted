import { useEffect, useState } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { PageTitle } from "@/pages/TeacherReflections";
import { api, formatErr } from "@/lib/api";

const downloadCsv = async (name) => {
  try {
    const { data } = await api.get(`/admin/exports/${name}.csv`, { responseType: "blob" });
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    toast.error("CSVの出力に失敗しました");
  }
};

const AiPrompt = () => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get("/admin/ai-prompt").then((r) => setText(r.data?.system_prompt || "")).catch(() => {}); }, []);
  const save = async () => {
    if (!text.trim()) return toast.error("プロンプトを入力してください");
    setBusy(true);
    await api.put("/admin/ai-prompt", { system_prompt: text }).then(() => toast.success("保存しました（変更前の版は履歴に保存）")).catch((e) => toast.error(formatErr(e)));
    setBusy(false);
  };
  return (
    <section className="mt-8" data-testid="ai-prompt-section">
      <h2 className="text-base font-extrabold md:text-lg">AIフィードバックの共通プロンプト</h2>
      <p className="mt-1 text-xs text-slate-500">全講座共通の指示です。講座ごとの追加指示は「講座」タブで設定できます。</p>
      <Textarea rows={10} className="mt-3 bg-white" value={text} onChange={(e) => setText(e.target.value)} data-testid="ai-prompt-input" />
      <button onClick={save} disabled={busy} className="mt-3 flex items-center gap-2 rounded-full bg-slate-900 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60" data-testid="ai-prompt-save">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} 保存する
      </button>
    </section>
  );
};

const Exports = () => {
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get("/admin/exports").then((r) => setRows(r.data)).catch(() => {}); }, []);
  return (
    <section className="mt-10" data-testid="exports-section">
      <h2 className="text-base font-extrabold md:text-lg">CSVバックアップ</h2>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <button key={r.name} onClick={() => downloadCsv(r.name)} data-testid={`export-${r.name}`}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 text-left text-sm font-bold hover:border-slate-400">
            <Download className="h-4 w-4 text-slate-400" /> {r.label} <span className="ml-auto text-xs text-slate-400">{r.count}件</span>
          </button>
        ))}
      </div>
    </section>
  );
};

const Purge = () => {
  const [names, setNames] = useState("");
  const [incl, setIncl] = useState(false);
  const [targets, setTargets] = useState(null);
  const body = { names: names.split(/[,、\n]/).map((s) => s.trim()).filter(Boolean), include_test_accounts: incl };
  const preview = () => api.post("/admin/test-data/preview", body).then((r) => setTargets(r.data)).catch((e) => toast.error(formatErr(e)));
  const purge = async () => {
    if (!window.confirm(`${targets.length}人分のアカウントと関連データをすべて削除します。元に戻せません。よろしいですか？`)) return;
    await api.post("/admin/test-data/purge", body).then((r) => { toast.success(`${r.data.users}人分を削除しました`); setTargets(null); }).catch((e) => toast.error(formatErr(e)));
  };
  return (
    <section className="mt-10 rounded-2xl border border-red-200 bg-red-50/40 p-5" data-testid="purge-section">
      <h2 className="text-base font-extrabold text-red-800 md:text-lg">テストデータの削除</h2>
      <p className="mt-1 text-xs text-slate-600">名前が完全一致するメンバー（例：最終確認, ddd）や、テスト用アカウントを関連データごと削除します。マスタや初期管理者は削除されません。</p>
      <Input className="mt-3 bg-white" placeholder="削除するメンバー名（カンマ区切り）例：最終確認, ddd" value={names} onChange={(e) => { setNames(e.target.value); setTargets(null); }} data-testid="purge-names-input" />
      <label className="mt-3 flex items-center gap-2 text-sm font-bold"><Checkbox checked={incl} onCheckedChange={(v) => { setIncl(!!v); setTargets(null); }} data-testid="purge-include-test" /> テスト用アカウント（test.〜@example.com）も含める</label>
      <button onClick={preview} className="mt-3 rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-bold" data-testid="purge-preview-button">対象を確認</button>
      {targets && (
        <div className="mt-4" data-testid="purge-targets">
          <p className="text-sm font-bold">対象：{targets.length}人</p>
          <ul className="mt-1 text-xs text-slate-600">{targets.map((t) => <li key={t.id}>{t.name || "（プロフィールなし）"} / {t.email}</li>)}</ul>
          {targets.length > 0 && (
            <button onClick={purge} className="mt-3 flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2 text-sm font-bold text-white" data-testid="purge-confirm-button"><Trash2 className="h-4 w-4" /> 削除する</button>
          )}
        </div>
      )}
    </section>
  );
};

export default function AdminData() {
  return (
    <div className="pt-10">
      <PageTitle eyebrow="ADMIN" title="AI・データ管理" desc="AIプロンプトの編集、メンバーデータのCSVバックアップ、テストデータの削除を行います。" testId="admin-data-title" />
      <AiPrompt />
      <Exports />
      <Purge />
    </div>
  );
}
