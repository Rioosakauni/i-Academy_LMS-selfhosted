import { useState } from "react";
import { Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from "recharts";
import { fmtDate } from "@/lib/api";
import { KINDS } from "@/components/teacher/StudentSections";

const SELF = { key: "self", color: "#d97706" };
const TEACHER_STYLES = { portfolio: { color: "#1d4ed8", dash: "6 4" }, pitch_slide: { color: "#be185d", dash: "2 3" }, project_progress: { color: "#047857", dash: "10 4 2 4" } };

const buildSeries = (selfLatest, evaluations) => {
  const series = [];
  if (selfLatest) series.push({ ...SELF, name: "メンバーの自己アセスメント（最新）", sub: fmtDate(selfLatest.created_at), answers: selfLatest.answers });
  KINDS.forEach(([kind, label]) => {
    const t = evaluations.find((e) => e.deliverable_kind === kind);
    if (t) series.push({ key: kind, ...TEACHER_STYLES[kind], name: `メンター評価：${label}`, sub: `${t.teacher_name}・${fmtDate(t.created_at)}`, answers: t.answers });
  });
  return series;
};

const WrapTick = ({ x, y, textAnchor, payload }) => {
  const v = payload.value;
  const lines = /^[\x20-\x7e]+$/.test(v) ? [v] : v.match(/.{1,6}/g) || [];
  return (
    <text x={x} y={y - (lines.length - 1) * 6} textAnchor={textAnchor} fontSize={11} fontWeight={700} fill="#334155">
      {lines.map((l, i) => <tspan key={i} x={x} dy={i ? 13 : 0}>{l}</tspan>)}
    </text>
  );
};

const CompareTooltip = ({ active, payload, label, series }) => {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="max-w-[280px] rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg" data-testid="compare-radar-tooltip">
      <p className="mb-1.5 font-extrabold text-slate-900">{label}</p>
      {series.map((s) => (
        <div key={s.key} className="mb-1 flex gap-2">
          <span className="mt-1 h-2 w-3 shrink-0 rounded-sm" style={{ background: s.color }} />
          <div><p className="font-bold" style={{ color: s.color }}>{s.name}</p><p className="text-slate-500">{s.sub}</p><p className="font-bold text-slate-800">{row[`${s.key}_label`] || "未評価"}</p></div>
        </div>
      ))}
    </div>
  );
};

export const CompareRadar = ({ competencies, selfLatest, evaluations }) => {
  const [focus, setFocus] = useState(null);
  const series = buildSeries(selfLatest, evaluations);
  const data = competencies.map((c) => {
    const row = { name: c.name };
    series.forEach((s) => {
      const a = s.answers.find((x) => x.competency_id === c.id);
      row[s.key] = a?.level_order || 0;
      row[`${s.key}_label`] = a ? `${a.level_order}. ${a.level_name}` : "";
    });
    return row;
  });
  const dim = (k) => focus && focus !== k;
  return (
    <div className="h-[400px] w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:h-[460px]" data-testid="compare-radar">
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="62%">
          <PolarGrid stroke="#e2e8f0" />
          <PolarAngleAxis dataKey="name" tick={<WrapTick />} />
          <PolarRadiusAxis domain={[0, 6]} tickCount={7} tick={{ fontSize: 9, fill: "#94a3b8" }} />
          {series.map((s) => (
            <Radar key={s.key} name={s.name} dataKey={s.key} stroke={s.color} strokeDasharray={s.dash} strokeWidth={focus === s.key ? 3.5 : 2.5}
              strokeOpacity={dim(s.key) ? 0.15 : 1} fill={s.color} fillOpacity={s.key === "self" ? (dim(s.key) ? 0.04 : 0.18) : 0}
              dot={{ r: 3, fillOpacity: dim(s.key) ? 0.15 : 1 }} isAnimationActive={false} />
          ))}
          <Legend wrapperStyle={{ fontSize: 12, cursor: "pointer" }} onMouseEnter={(e) => setFocus(e.dataKey)} onMouseLeave={() => setFocus(null)} />
          <Tooltip content={<CompareTooltip series={series} />} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
};
