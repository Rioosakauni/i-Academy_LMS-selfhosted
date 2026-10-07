import { useEffect, useState } from "react";
import { Hash, Loader2, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { api, fmtDate, formatErr } from "@/lib/api";

const Author = ({ name, role, at }) => (
  <div className="flex flex-wrap items-center gap-2 text-xs">
    <span className="font-bold text-slate-900">{name}</span>
    {role === "mentor" && <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white">メンター</span>}
    <span className="text-slate-400">{fmtDate(at)}</span>
  </div>
);

const Comments = ({ postId, onAdded }) => {
  const [items, setItems] = useState(null);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.get(`/forum/posts/${postId}/comments`).then((r) => setItems(r.data)).catch((e) => { toast.error(formatErr(e)); setItems([]); });
  }, [postId]);
  if (items === null) return <Loader2 className="mt-3 h-4 w-4 animate-spin text-slate-400" />;
  const send = async (e) => {
    e.preventDefault();
    if (!body.trim()) return toast.error("返信を入力してください");
    setBusy(true);
    try {
      const { data } = await api.post(`/forum/posts/${postId}/comments`, { body });
      setItems([...items, data]);
      setBody("");
      onAdded();
    } catch (err) {
      toast.error(formatErr(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4" data-testid={`comments-${postId}`}>
      {items.map((c) => (
        <div key={c.id} className="rounded-xl bg-slate-50 p-3" data-testid={`comment-${c.id}`}>
          <Author name={c.author_name} role={c.author_role} at={c.created_at} />
          <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{c.body}</p>
        </div>
      ))}
      <form onSubmit={send} className="flex gap-2">
        <Input value={body} maxLength={2000} placeholder="返信する" onChange={(e) => setBody(e.target.value)} data-testid={`comment-input-${postId}`} />
        <button type="submit" disabled={busy} className="shrink-0 rounded-full bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-60" data-testid={`comment-submit-${postId}`}>送信</button>
      </form>
    </div>
  );
};

export const PostCard = ({ post }) => {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(post.comment_count);
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" data-testid={`post-${post.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">{post.kind_label}</span>
        {post.course_title && <span className="flex items-center gap-0.5 text-xs font-bold text-teal-700"><Hash className="h-3 w-3" />{post.course_title}</span>}
      </div>
      <div className="mt-3"><Author name={post.author_name} role={post.author_role} at={post.created_at} /></div>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">{post.body}</p>
      <button onClick={() => setOpen(!open)} className="mt-3 flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900" data-testid={`post-comments-toggle-${post.id}`}>
        <MessageSquare className="h-3.5 w-3.5" /> 返信 {count}件
      </button>
      {open && <Comments postId={post.id} onAdded={() => setCount((c) => c + 1)} />}
    </article>
  );
};
