import { useEffect, useState } from "react";
import { AlertTriangle, Eye, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { selectCls } from "@/components/forum/ForumComposer";
import { PageTitle } from "@/pages/TeacherReflections";
import { MediationNotice, Section, TagPicker, findPii } from "@/components/eco/EcoUI";
import { api, fmtDate, formatErr } from "@/lib/api";

export const URL_WARNING = "URL先の資料に氏名・大学名・所属が含まれていないか、Google Driveの所有者表示やプロフィール画像などで個人が特定されないか確認してください";
const PII_ERROR = "個人が特定される情報は入力できません";

const ConsentDialog = ({ open, onOpenChange, consent, modeLabel, onAgree }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto rounded-2xl" data-testid="visibility-consent-dialog">
      <DialogHeader>
        <DialogTitle>「{modeLabel}」に変更します</DialogTitle>
        <DialogDescription>公開すると、スタートアップに次の情報だけが共有されます（同意文書 第{consent.version}版）。</DialogDescription>
      </DialogHeader>
      <div className="rounded-xl bg-emerald-50 p-4" data-testid="consent-shared-list">
        <p className="text-sm font-extrabold text-emerald-800">共有される情報（4項目）</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-emerald-900">{consent.shared.map((s) => <li key={s}>{s}</li>)}</ul>
      </div>
      <div className="rounded-xl bg-slate-50 p-4" data-testid="consent-not-shared-list">
        <p className="text-sm font-extrabold text-slate-800">共有されない情報</p>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">{consent.not_shared.join("、")}</p>
      </div>
      <button onClick={onAgree} className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white" data-testid="visibility-consent-agree">同意して公開する</button>
    </DialogContent>
  </Dialog>
);

const ProfileForm = ({ data, onSaved }) => {
  const [f, setF] = useState({ interests: data.interests, internship_wish: data.internship_wish, intro: data.intro, portfolio_type: data.portfolio_type, portfolio: data.portfolio });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (findPii(f.intro, data.pii_terms) || findPii(f.portfolio, data.pii_terms)) return setErr(PII_ERROR);
    setErr(""); setBusy(true);
    try { onSaved((await api.put("/member/public-profile", f)).data); toast.success("保存しました"); } catch (e) { setErr(formatErr(e)); } finally { setBusy(false); }
  };
  return (
    <Section title="公開プロフィール" desc={`匿名ID：${data.anon_id}（内部のユーザーIDとは無関係のランダムな番号です）`} testId="public-profile-form">
      <p className="text-xs font-bold text-slate-500">興味分野（タグ）</p>
      <div className="mt-2"><TagPicker value={f.interests} onChange={(v) => setF({ ...f, interests: v })} testId="interest-tag" /></div>
      <label className="mt-5 block text-xs font-bold text-slate-500">インターン希望
        <select value={f.internship_wish} onChange={(e) => setF({ ...f, internship_wish: e.target.value })} className={`${selectCls} mt-1 block`} data-testid="internship-wish-select">
          {Object.entries(data.wish_labels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <p className="mt-5 text-xs font-bold text-slate-500">自己紹介（氏名・大学名・所属は書かないでください）</p>
      <Textarea rows={4} maxLength={2000} value={f.intro} onChange={(e) => setF({ ...f, intro: e.target.value })} className="mt-1" data-testid="intro-input" />
      <div className="mt-5 flex items-center gap-3">
        <p className="text-xs font-bold text-slate-500">portfolio</p>
        {["url", "text"].map((t) => (
          <button key={t} type="button" onClick={() => setF({ ...f, portfolio_type: t })} data-testid={`portfolio-type-${t}`}
            className={`rounded-full px-3 py-1 text-xs font-bold ${f.portfolio_type === t ? "bg-slate-900 text-white" : "border border-slate-200 text-slate-600"}`}>{t === "url" ? "URL" : "テキスト"}</button>
        ))}
      </div>
      {f.portfolio_type === "url" ? <>
        <Input className="mt-2" placeholder="https://" value={f.portfolio} maxLength={1000} onChange={(e) => setF({ ...f, portfolio: e.target.value })} data-testid="portfolio-url-input" />
        <p className="mt-2 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800" data-testid="portfolio-url-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {URL_WARNING}</p>
      </> : <Textarea rows={4} maxLength={5000} className="mt-2" value={f.portfolio} onChange={(e) => setF({ ...f, portfolio: e.target.value })} data-testid="portfolio-text-input" />}
      {err && <p className="mt-3 text-sm font-bold text-red-600" data-testid="public-profile-error">{err}</p>}
      <button onClick={save} disabled={busy} className="mt-5 flex items-center gap-2 rounded-full bg-slate-900 px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60" data-testid="public-profile-save">
        {busy && <Loader2 className="h-4 w-4 animate-spin" />} 保存する
      </button>
    </Section>
  );
};

const VisibilityForm = ({ data, onChanged }) => {
  const [mode, setMode] = useState(data.visibility.mode);
  const [allowed, setAllowed] = useState(data.visibility.allowed_startup_ids);
  const [pending, setPending] = useState(null);
  const apply = async (m, ids, consent) => {
    try {
      await api.put("/member/visibility", { mode: m, allowed_startup_ids: ids, consent });
      setMode(m); setPending(null); onChanged();
      toast.success(`公開設定を「${data.visibility_labels[m]}」にしました`);
    } catch (e) { toast.error(formatErr(e)); }
  };
  const choose = (m) => (m === "private" ? apply("private", [], false) : setPending({ mode: m, ids: m === "selected" ? allowed : [] }));
  return (
    <Section title="公開設定" desc={`変更はすぐに反映されます。${data.visibility.consented_at ? `最終同意：${fmtDate(data.visibility.consented_at)}（第${data.visibility.consent_version}版）` : ""}`} testId="visibility-form">
      <div className="space-y-2">
        {Object.entries(data.visibility_labels).map(([k, v]) => (
          <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm font-bold ${mode === k ? "border-slate-900 bg-slate-50" : "border-slate-200"}`}>
            <input type="radio" name="visibility" checked={mode === k} onChange={() => choose(k)} data-testid={`visibility-${k}`} /> {v}
          </label>
        ))}
      </div>
      {mode === "selected" && (
        <div className="mt-4 rounded-xl border border-slate-200 p-4" data-testid="allowed-startups">
          <p className="text-xs font-bold text-slate-500">公開してよいスタートアップを選んでください</p>
          {!data.startups.length && <p className="mt-2 text-sm text-slate-400">承認済みのスタートアップはまだありません</p>}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {data.startups.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={allowed.includes(s.id)} data-testid={`allowed-startup-${s.id}`}
                  onCheckedChange={() => setAllowed(allowed.includes(s.id) ? allowed.filter((x) => x !== s.id) : [...allowed, s.id])} /> {s.org_name}
              </label>
            ))}
          </div>
          <button onClick={() => setPending({ mode: "selected", ids: allowed })} className="mt-3 rounded-full bg-slate-900 px-5 py-2 text-xs font-bold text-white" data-testid="allowed-startups-save">公開先を保存</button>
        </div>
      )}
      {pending && <ConsentDialog open onOpenChange={(o) => !o && setPending(null)} consent={data.consent} modeLabel={data.visibility_labels[pending.mode]}
        onAgree={() => apply(pending.mode, pending.ids, true)} />}
    </Section>
  );
};

const ViewLogs = () => {
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get("/member/profile-views").then((r) => setRows(r.data)).catch(() => {}); }, []);
  return (
    <Section title="あなたのportfolioを見たスタートアップ" testId="profile-views">
      {!rows.length ? <p className="text-sm text-slate-400">まだ閲覧はありません</p> : rows.map((v) => (
        <div key={v.startup_id} className="flex items-center gap-3 border-b border-slate-100 py-2 text-sm last:border-0" data-testid={`profile-view-${v.startup_id}`}>
          <Eye className="h-4 w-4 text-slate-400" /><span className="flex-1 font-bold">{v.org_name}</span>
          <span className="text-xs text-slate-500">{v.count}回・最終 {fmtDate(v.last_viewed_at)}</span>
        </div>
      ))}
    </Section>
  );
};

export default function PublicProfilePage() {
  const [data, setData] = useState(null);
  const load = () => api.get("/member/public-profile").then((r) => setData(r.data)).catch((e) => toast.error(formatErr(e)));
  useEffect(() => { load(); }, []);
  if (!data) return <Loader2 className="mt-10 h-5 w-5 animate-spin text-slate-400" />;
  return (
    <div className="pt-10">
      <PageTitle eyebrow="PUBLIC PROFILE" title="公開プロフィール" testId="public-profile-title"
        desc="スタートアップに見せるのは、匿名ID・興味分野・自己紹介・portfolioの4項目だけです。初期設定は非公開です。" />
      <MediationNotice />
      <ProfileForm data={data} onSaved={setData} />
      <VisibilityForm key={data.visibility.mode} data={data} onChanged={load} />
      <ViewLogs />
    </div>
  );
}
