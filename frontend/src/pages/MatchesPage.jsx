import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { PageTitle } from "@/pages/TeacherReflections";
import { MatchingBoard } from "@/components/eco/MatchingBoard";
import { MediationNotice } from "@/components/eco/EcoUI";
import { api } from "@/lib/api";

export default function MatchesPage({ side }) {
  const [terms, setTerms] = useState(side === "startup" ? [] : null);
  useEffect(() => {
    if (side === "member") api.get("/member/public-profile").then((r) => setTerms(r.data.pii_terms)).catch(() => setTerms([]));
  }, [side]);
  return (
    <div className="pt-10">
      <PageTitle eyebrow="MATCHING" title="マッチング" testId="matches-title"
        desc={side === "member" ? "スタートアップには匿名ID・興味分野・自己紹介・portfolioだけが表示されます。" : "メンバーは匿名IDで表示されます。連絡先はアプリから開示されません。"} />
      <MediationNotice />
      {terms === null ? <Loader2 className="mt-8 h-5 w-5 animate-spin text-slate-400" /> : <MatchingBoard side={side} piiTerms={side === "member" ? terms : null} />}
    </div>
  );
}
