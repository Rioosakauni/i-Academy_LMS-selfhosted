import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { PersonaPicker } from "@/components/PersonaPicker";
import { FullLoader } from "@/components/RequireAuth";
import { useAuth } from "@/context/AuthContext";
import { api, fmtDate, formatErr } from "@/lib/api";

const CONCERNS = [["career", "進路"], ["job", "就職"], ["research", "研究"], ["other", "その他"]];
const EMPTY = { name: "", affiliation: "", persona_id: "", concerns: [], concern_other: "" };

const Field = ({ label, error, children }) => (
  <div className="space-y-1.5">
    <Label className="text-sm font-bold text-slate-800">{label}</Label>
    {children}
    {error && <p className="text-xs font-medium text-red-600" data-testid={`error-${label}`}>{error}</p>}
  </div>
);

const ConsentBox = ({ doc, profile, agreed, setAgreed, error }) => {
  const done = profile?.consent_version === doc.version;
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4" data-testid="consent-box">
      <p className="text-sm font-bold text-slate-800">{doc.title}（第{doc.version}版）</p>
      <div className="mt-2 max-h-40 overflow-y-auto whitespace-pre-line text-xs leading-relaxed text-slate-600" data-testid="consent-text">{doc.text}</div>
      {done ? (
        <p className="mt-3 text-xs font-semibold text-teal-700" data-testid="consent-done">同意済み：{fmtDate(profile.consent_at)}（第{profile.consent_version}版）</p>
      ) : (
        <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800">
          <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(!!v)} data-testid="consent-checkbox" />
          上記のデータの取り扱いに同意します
        </label>
      )}
      {error && <p className="mt-2 text-xs font-medium text-red-600" data-testid="consent-error">{error}</p>}
    </div>
  );
};

const validate = (f, needConsent, agreed) => {
  const e = {};
  if (!f.name.trim()) e.name = "名前を入力してください";
  if (!f.affiliation.trim()) e.affiliation = "所属を入力してください";
  if (!f.persona_id) e.persona = "現在地を選択してください";
  if (f.concerns.includes("other") && !f.concern_other.trim()) e.other = "「その他」の内容を記入してください";
  if (needConsent && !agreed) e.consent = "同意しない限り進めません";
  return e;
};

export default function StudentProfile() {
  const { me, refresh } = useAuth();
  const navigate = useNavigate();
  const [masters, setMasters] = useState(null);
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all(["/masters/phases", "/masters/personas", "/courses", "/masters/consent", "/student/profile"].map((u) => api.get(u)))
      .then(([ph, pe, co, cs, pr]) => {
        setMasters({ phases: ph.data, personas: pe.data, courses: co.data, consent: cs.data });
        if (pr.data) {
          setProfile(pr.data);
          setForm({ ...EMPTY, ...pr.data });
        }
      })
      .catch((e) => toast.error(formatErr(e)));
  }, []);

  if (!masters) return <FullLoader />;
  const needConsent = profile?.consent_version !== masters.consent.version;
  const first = !me.profile_complete;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggleConcern = (id) => set("concerns", form.concerns.includes(id) ? form.concerns.filter((c) => c !== id) : [...form.concerns, id]);

  const submit = async (ev) => {
    ev.preventDefault();
    const e = validate(form, needConsent, agreed);
    setErrors(e);
    if (Object.keys(e).length) return toast.error("入力内容を確認してください");
    setBusy(true);
    try {
      const { data } = await api.put("/student/profile", {
        name: form.name, affiliation: form.affiliation, persona_id: form.persona_id,
        concerns: form.concerns, concern_other: form.concern_other, consent_agreed: agreed,
      });
      setProfile(data);
      setAgreed(false);
      await refresh();
      toast.success(first ? "プロフィールを登録しました" : "プロフィールを更新しました");
      if (first) navigate("/student/courses");
    } catch (err) {
      toast.error(formatErr(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl pt-10">
      <p className="text-xs font-bold tracking-widest text-amber-600">STEP 01</p>
      <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl" data-testid="profile-title">
        {first ? "プロフィール設定" : "プロフィール編集"}
      </h1>
      <p className="mt-2 text-sm text-slate-600 sm:text-base">あなたの状況を教えてください。いまの『現在地』に最も近いものを選ぶと、そこから学びを始められます。</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7" data-testid="profile-form">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="名前" error={errors.name}>
            <Input value={form.name} maxLength={50} placeholder="山田太郎" onChange={(e) => set("name", e.target.value)} data-testid="profile-name-input" />
          </Field>
          <Field label="所属" error={errors.affiliation}>
            <Input value={form.affiliation} maxLength={100} placeholder="〇〇大学経済学部" onChange={(e) => set("affiliation", e.target.value)} data-testid="profile-affiliation-input" />
          </Field>
        </div>
        <div>
          <p className="mb-3 text-sm font-bold text-slate-800">現在地 <span className="font-normal text-slate-400">— いまのあなたに一番近いのは？</span></p>
          <PersonaPicker phases={masters.phases} personas={masters.personas} courses={masters.courses} value={form.persona_id} onChange={(v) => set("persona_id", v)} />
          {errors.persona && <p className="mt-2 text-xs font-medium text-red-600" data-testid="error-persona">{errors.persona}</p>}
          {!first && <p className="mt-2 text-xs text-slate-400">現在地を変更すると、おすすめ講座が更新されます。</p>}
        </div>
        <div>
          <p className="mb-3 text-sm font-bold text-slate-800">悩んでいること・困っていること <span className="font-normal text-slate-400">（複数選択可）</span></p>
          <div className="flex flex-wrap gap-2">
            {CONCERNS.map(([id, label]) => {
              const on = form.concerns.includes(id);
              return (
                <button type="button" key={id} onClick={() => toggleConcern(id)} aria-pressed={on} data-testid={`concern-${id}`}
                  className={`rounded-full border px-4 py-2 text-sm font-bold transition-colors ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"}`}>
                  {label}
                </button>
              );
            })}
          </div>
          {form.concerns.includes("other") && (
            <Textarea className="mt-3" rows={3} maxLength={500} placeholder="具体的に教えてください" value={form.concern_other}
              onChange={(e) => set("concern_other", e.target.value)} data-testid="concern-other-input" />
          )}
          {errors.other && <p className="mt-2 text-xs font-medium text-red-600" data-testid="error-other">{errors.other}</p>}
        </div>
        <ConsentBox doc={masters.consent} profile={profile} agreed={agreed} setAgreed={setAgreed} error={errors.consent} />
        <button type="submit" disabled={busy || (needConsent && !agreed)} data-testid="profile-submit-button"
          className="flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-8 py-3.5 font-bold text-white transition-transform hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {first ? "はじめる" : "保存する"}
        </button>
      </form>
    </div>
  );
}
