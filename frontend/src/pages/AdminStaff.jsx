import { useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/context/AuthContext";
import { api, fmtDate, formatErr } from "@/lib/api";

const ROLE_LABEL = { mentor: "メンター", admin: "管理者" };

const StaffForm = ({ onSaved }) => {
  const [form, setForm] = useState({ email: "", roles: ["mentor"], note: "" });
  const [busy, setBusy] = useState(false);
  const toggle = (r) => setForm((f) => ({ ...f, roles: f.roles.includes(r) ? f.roles.filter((x) => x !== r) : [...f.roles, r] }));
  const submit = async (e) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) return toast.error("メールアドレスの形式が正しくありません");
    if (!form.roles.length) return toast.error("ロールを1つ以上選択してください");
    setBusy(true);
    try {
      await api.post("/admin/staff", form);
      toast.success("登録しました");
      setForm({ email: "", roles: ["mentor"], note: "" });
      onSaved();
    } catch (err) {
      toast.error(formatErr(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} noValidate className="mt-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:flex-row md:items-center" data-testid="staff-form">
      <Input placeholder="mentor@osaka-u.ac.jp" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="md:max-w-xs" data-testid="staff-email-input" />
      <div className="flex gap-4">
        {Object.entries(ROLE_LABEL).map(([r, label]) => (
          <label key={r} className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm font-semibold">
            <Checkbox checked={form.roles.includes(r)} onCheckedChange={() => toggle(r)} data-testid={`staff-role-${r}`} /> {label}
          </label>
        ))}
      </div>
      <Input placeholder="メモ（任意）" value={form.note} maxLength={200} onChange={(e) => setForm({ ...form, note: e.target.value })} data-testid="staff-note-input" />
      <button type="submit" disabled={busy} data-testid="staff-submit-button"
        className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-slate-900 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} 登録・更新
      </button>
    </form>
  );
};

export default function AdminStaff() {
  const { me } = useAuth();
  const [rows, setRows] = useState([]);
  const load = () => api.get("/admin/staff").then((r) => setRows(r.data)).catch((e) => toast.error(formatErr(e)));
  useEffect(() => { load(); }, []);

  const remove = async (email) => {
    if (!window.confirm(`${email} の登録を削除しますか？`)) return;
    try {
      await api.delete(`/admin/staff/${encodeURIComponent(email)}`);
      toast.success("削除しました");
      load();
    } catch (e) {
      toast.error(formatErr(e));
    }
  };

  return (
    <div className="pt-10">
      <p className="text-xs font-bold tracking-widest text-amber-600">ADMIN</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">メンター・管理者の登録</h1>
      <p className="mt-2 text-sm text-slate-500">ここに登録したメールアドレスでログインすると、メンター・管理者の権限が付与されます。</p>
      <StaffForm onSaved={load} />
      <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <Table data-testid="staff-table">
          <TableHeader>
            <TableRow><TableHead>メールアドレス</TableHead><TableHead>ロール</TableHead><TableHead>メモ</TableHead><TableHead>更新日時</TableHead><TableHead /></TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.email} data-testid={`staff-row-${r.email}`}>
                <TableCell className="font-semibold">{r.email}</TableCell>
                <TableCell>{r.roles.map((x) => ROLE_LABEL[x]).join("・")}</TableCell>
                <TableCell className="text-xs text-slate-500">{r.note}</TableCell>
                <TableCell className="whitespace-nowrap text-xs">{fmtDate(r.updated_at)}</TableCell>
                <TableCell className="text-right">
                  {r.email !== me.email && (
                    <button onClick={() => remove(r.email)} className="rounded-full p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" data-testid={`staff-delete-${r.email}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
