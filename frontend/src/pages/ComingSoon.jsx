import { Hammer } from "lucide-react";

export default function ComingSoon({ title, phase }) {
  return (
    <div className="mx-auto max-w-3xl pt-16 text-center" data-testid="coming-soon">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700"><Hammer className="h-6 w-6" /></span>
      <h1 className="mt-4 text-2xl font-extrabold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-500">この画面は Phase {phase} で実装予定です。</p>
    </div>
  );
}
