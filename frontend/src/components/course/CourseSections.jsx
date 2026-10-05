import { Download, ExternalLink, FileText, PlayCircle } from "lucide-react";
import { fmtDate } from "@/lib/api";
import { toEmbed } from "@/lib/media";
import { Stars } from "@/components/course/ReflectionDialog";

export const Section = ({ title, icon: Icon, iconClass = "text-slate-500", children, testId }) => (
  <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" data-testid={testId}>
    <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 md:text-lg">{Icon && <Icon className={`h-5 w-5 ${iconClass}`} />} {title}</h2>
    <div className="mt-4">{children}</div>
  </section>
);

const Empty = ({ children, testId }) => (
  <p className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-5 text-sm text-slate-400" data-testid={testId}>{children}</p>
);

export const Videos = ({ urls }) => !urls?.length ? null : (
  <Section title="動画" icon={PlayCircle} testId="videos-section">
    {!urls?.length ? <Empty testId="videos-empty">動画はまだ登録されていません</Empty> : (
      <div className="grid gap-4">
        {urls.map((url) => {
          const embed = toEmbed(url);
          return embed ? (
            <div key={url} className="aspect-video overflow-hidden rounded-2xl bg-slate-900 shadow-sm">
              <iframe src={embed} title="講座動画" className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen />
            </div>
          ) : (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm font-bold text-teal-700 underline">{url} <ExternalLink className="h-4 w-4" /></a>
          );
        })}
      </div>
    )}
  </Section>
);

export const Materials = ({ items }) => (
  <Section title="補足資料" icon={FileText} testId="materials-section">
    {!items.length ? <Empty testId="materials-empty">補足資料はまだ登録されていません</Empty> : (
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((m) => (
          <a key={m.id} href={m.url} target="_blank" rel="noopener noreferrer" data-testid={`material-${m.id}`}
            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition-colors hover:border-slate-400">
            <FileText className="h-5 w-5 shrink-0 text-slate-400" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-slate-800">{m.title}</span>
              <span className="block text-xs text-slate-400">{m.kind === "file" ? "ファイル" : "リンク"}</span>
            </span>
            {m.kind === "file" ? <Download className="h-4 w-4 shrink-0 text-slate-400" /> : <ExternalLink className="h-4 w-4 shrink-0 text-slate-400" />}
          </a>
        ))}
      </div>
    )}
  </Section>
);

export const ReflectionHistory = ({ items }) => (
  <Section title={`振り返りの履歴（${items.length}件）`} testId="reflection-history">
    {!items.length ? <Empty testId="reflection-history-empty">まだ振り返りはありません</Empty> : (
      <ol className="space-y-3">
        {items.map((r) => (
          <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" data-testid={`reflection-item-${r.id}`}>
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500">
              <span>{fmtDate(r.created_at)}</span>
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-white">{r.level_label}</span>
              {r.rating && <Stars value={r.rating} size="h-3.5 w-3.5" />}
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{r.summary}</p>
          </li>
        ))}
      </ol>
    )}
  </Section>
);
