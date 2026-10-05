import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, Legend, ResponsiveContainer, Tooltip } from "recharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const COLORS = ["#d97706", "#0d9488", "#64748b"];
const shortDate = (v) => new Date(v).toLocaleDateString("ja-JP", { year: "numeric", month: "numeric", day: "numeric" });

export const AssessmentRadar = ({ competencies, history }) => {
  const recent = history.slice(-3).reverse();
  const data = competencies.map((c) => {
    const row = { name: c.name };
    recent.forEach((a, i) => { row[`a${i}`] = a.answers.find((x) => x.competency_id === c.id)?.level_order || 0; });
    return row;
  });
  return (
    <div className="h-[360px] w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:h-[420px]" data-testid="assessment-radar">
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="70%">
          <PolarGrid stroke="#e2e8f0" />
          <PolarAngleAxis dataKey="name" tick={{ fontSize: 11, fill: "#334155", fontWeight: 700 }} />
          <PolarRadiusAxis domain={[0, 6]} tickCount={7} tick={{ fontSize: 9, fill: "#94a3b8" }} />
          {recent.map((a, i) => (
            <Radar key={a.id} name={`${shortDate(a.created_at)}${i === 0 ? "（最新）" : ""}`} dataKey={`a${i}`} stroke={COLORS[i]} fill={COLORS[i]} fillOpacity={i === 0 ? 0.3 : 0.08} strokeWidth={2} />
          ))}
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Tooltip />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const AssessmentTable = ({ competencies, history }) => (
  <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
    <Table data-testid="assessment-table">
      <TableHeader>
        <TableRow>
          <TableHead className="min-w-[140px]">コンピテンシー</TableHead>
          {history.map((a) => <TableHead key={a.id} className="whitespace-nowrap">{shortDate(a.created_at)}</TableHead>)}
        </TableRow>
      </TableHeader>
      <TableBody>
        {competencies.map((c) => (
          <TableRow key={c.id}>
            <TableCell className="font-bold">{c.name}</TableCell>
            {history.map((a) => {
              const ans = a.answers.find((x) => x.competency_id === c.id);
              return <TableCell key={a.id} className="whitespace-nowrap text-xs">{ans ? `${ans.level_order}. ${ans.level_name}` : "—"}</TableCell>;
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);
