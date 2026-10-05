import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { homeFor } from "@/lib/api";

export const FullLoader = () => (
  <div className="flex min-h-screen items-center justify-center" data-testid="page-loading">
    <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
  </div>
);

export const RequireAuth = ({ roles, needProfile, children }) => {
  const { me } = useAuth();
  if (me === null) return <FullLoader />;
  if (!me) return <Navigate to="/" replace />;
  if (roles && !roles.some((r) => me.roles.includes(r))) return <Navigate to={homeFor(me)} replace />;
  if (needProfile && !me.profile_complete) return <Navigate to="/student/profile" replace />;
  return children;
};
