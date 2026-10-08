import { useEffect, useState } from "react";
import { Block, Empty } from "@/components/teacher/StudentSections";
import { StatusSteps } from "@/components/eco/InternshipPanel";
import { api, fmtDate } from "@/lib/api";

const MATCH_LABEL = { active: "やりとり中", ended: "会話終了", blocked: "ブロック", stopped: "管理者が停止" };

export const MemberEcoStatus = ({ userId }) => {
  const [d, setD] = useState(null);
  useEffect(() => { api.get(`/mentor/members/${userId}/eco`).then((r) => setD(r.data)).catch(() => setD({ matches: [], pending_requests: 0 })); }, [userId]);
  return (
    <Block title="マッチ・インターン状況（メッセージ本文は表示されません）" testId="member-eco-status">
      {!d ? null : !d.matches.length ? <Empty>マッチはまだありません（未対応の「興味あり」：{d.pending_requests}件）</Empty> : (
        <div className="space-y-3">
          <p className="text-xs text-slate-500">未対応の「興味あり」：{d.pending_requests}件</p>
          {d.matches.map((m) => (
            <div key={m.id} className="rounded-2xl border border-slate-200 bg-white p-4" data-testid={`member-eco-match-${m.id}`}>
              <p className="font-bold">{m.org_name}<span className="ml-2 text-xs font-normal text-slate-500">マッチ {fmtDate(m.created_at)}・{MATCH_LABEL[m.status] || m.status}</span></p>
              {!m.internships.length && <p className="mt-1 text-xs text-slate-400">インターンの記録はありません</p>}
              {m.internships.map((i) => (
                <div key={i.id} className="mt-3 border-t border-slate-100 pt-3">
                  <StatusSteps status={i.status} history={i.history} />
                  {i.start_date && <p className="mt-1 text-xs text-slate-600">開始日 {i.start_date}・期間の目安 {i.period}</p>}
                  {["member", "startup"].map((s) => i.feedbacks[s] && (
                    <p key={s} className="mt-2 rounded-xl bg-slate-50 p-2 text-sm"><span className="text-[11px] font-bold text-slate-500">{s === "member" ? "メンバー" : "スタートアップ"}のコメント：</span>{i.feedbacks[s].comment || "（なし）"}</p>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </Block>
  );
};
