import axios from "axios";

export const api = axios.create({
  baseURL: `${process.env.REACT_APP_BACKEND_URL}/api`,
  withCredentials: true,
});

export function formatErr(e) {
  const detail = e?.response?.data?.detail;
  if (detail == null) return e?.message ? "通信エラーが発生しました" : "エラーが発生しました";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail.map((d) => (typeof d?.msg === "string" ? d.msg.replace(/^Value error, /, "") : "入力内容を確認してください")).join(" / ");
  return String(detail);
}

export const fmtDate = (v) => (v ? new Date(v).toLocaleString("ja-JP", { dateStyle: "medium", timeStyle: "short" }) : "—");

export const homeFor = (me) => {
  if (!me) return "/";
  if (me.roles.includes("startup")) return "/startup";
  if (me.roles.includes("mentor")) return "/mentor";
  if (me.roles.includes("admin")) return "/admin";
  if (me.roles.includes("member")) return me.profile_complete ? "/member/courses" : "/member/profile";
  return "/welcome";
};
