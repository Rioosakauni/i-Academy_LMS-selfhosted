import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { FullLoader } from "@/components/RequireAuth";
import { ForumComposer, POST_KINDS, selectCls } from "@/components/forum/ForumComposer";
import { PostCard } from "@/components/forum/PostCard";
import { api, formatErr } from "@/lib/api";

export default function ForumPage() {
  const [courses, setCourses] = useState([]);
  const [posts, setPosts] = useState(null);
  const [filter, setFilter] = useState({ kind: "", course_id: "" });

  const load = useCallback(() => {
    const params = Object.fromEntries(Object.entries(filter).filter(([, v]) => v));
    api.get("/forum/posts", { params }).then((r) => setPosts(r.data)).catch((e) => toast.error(formatErr(e)));
  }, [filter]);

  useEffect(() => { api.get("/courses").then((r) => setCourses(r.data)).catch(() => {}); }, []);
  useEffect(() => { load(); }, [load]);

  const chip = (k, label) => (
    <button key={k || "all"} onClick={() => setFilter({ ...filter, kind: k })} aria-pressed={filter.kind === k} data-testid={`forum-filter-${k || "all"}`}
      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${filter.kind === k ? "bg-slate-900 text-white" : "bg-white text-slate-600 hover:text-slate-900"}`}>
      {label}
    </button>
  );

  return (
    <div className="pt-10">
      <p className="text-xs font-bold tracking-widest text-amber-600">FORUM</p>
      <h1 className="mt-1 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl" data-testid="forum-title">コメントフォーラム</h1>
      <p className="mt-2 text-sm text-slate-500">学んだこと、i-challenge、ビジネスアイデアを共有し、メンバーとメンターで語り合いましょう。</p>
      <div className="mt-8 grid gap-8 lg:grid-cols-[340px_1fr]">
        <div className="lg:sticky lg:top-24 lg:self-start"><ForumComposer courses={courses} onPosted={() => load()} /></div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {chip("", "すべて")}
            {POST_KINDS.map(([k, label]) => chip(k, label))}
            <select value={filter.course_id} onChange={(e) => setFilter({ ...filter, course_id: e.target.value })} className={`${selectCls} max-w-full`} data-testid="forum-course-filter">
              <option value="">すべての講座</option>
              {courses.map((c) => <option key={c.id} value={c.id}>#{c.title}</option>)}
            </select>
          </div>
          {!posts ? <FullLoader /> : (
            <div className="mt-4 space-y-4" data-testid="forum-post-list">
              {posts.length === 0 && <p className="rounded-2xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-sm text-slate-400" data-testid="forum-empty">まだ投稿はありません</p>}
              {posts.map((p) => <PostCard key={p.id} post={p} />)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
