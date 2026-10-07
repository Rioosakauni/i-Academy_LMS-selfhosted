import { ExternalLink, MessageCircleQuestion, RotateCcw, Users } from "lucide-react";

export const WorkshopCard = ({ url }) => (
  <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-teal-200 bg-teal-50/70 p-5 sm:flex-row sm:items-center sm:p-6" data-testid="workshop-card">
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white"><Users className="h-5 w-5" /></span>
    <div className="min-w-0 flex-1">
      <p className="font-extrabold text-slate-900">ワークショップ（オプション）</p>
      <p className="mt-1 text-sm text-slate-600">この講座には対面／オンラインのワークショップがあります。仲間と一緒に手を動かして学びを深めましょう。</p>
    </div>
    {url ? (
      <a href={url} target="_blank" rel="noopener noreferrer" data-testid="workshop-button"
        className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-teal-600 px-5 py-2.5 text-sm font-bold text-white transition-transform hover:scale-[1.03]">
        <Users className="h-4 w-4" /> ワークショップに参加する <ExternalLink className="h-3.5 w-3.5" />
      </a>
    ) : (
      <span className="shrink-0 rounded-full bg-white px-5 py-2.5 text-center text-sm font-bold text-teal-700/70" data-testid="workshop-pending">参加フォーム準備中</span>
    )}
  </div>
);

export const ConsultCard = ({ onClick }) => (
  <button onClick={onClick} data-testid="consult-button"
    className="mt-6 flex w-full items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-colors hover:border-slate-400 sm:p-6">
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700"><MessageCircleQuestion className="h-5 w-5" /></span>
    <span className="min-w-0 flex-1">
      <span className="block font-extrabold text-slate-900">相談する</span>
      <span className="mt-1 block text-sm text-slate-600">進め方に迷ったら、オンライン／対面でメンターに相談できます。</span>
    </span>
  </button>
);

export const ReflectButton = ({ onClick }) => (
  <button onClick={onClick} data-testid="open-reflection-button"
    className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-400 to-orange-500 px-6 py-4 text-base font-extrabold text-white shadow-lg shadow-orange-200 transition-transform hover:scale-[1.01]">
    <RotateCcw className="h-5 w-5" /> 振り返りをする
  </button>
);
