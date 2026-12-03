import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { RequireAuth } from "@/components/RequireAuth";
import { AppShell } from "@/components/AppShell";
import { homeFor } from "@/lib/api";
import Landing from "@/pages/Landing";
import AuthCallback from "@/pages/AuthCallback";
import Welcome from "@/pages/Welcome";
import StudentProfile from "@/pages/StudentProfile";
import StudentCourses from "@/pages/StudentCourses";
import CourseDetail from "@/pages/CourseDetail";
import ForumPage from "@/pages/ForumPage";
import AssessmentPage from "@/pages/AssessmentPage";
import DeliverablesPage from "@/pages/DeliverablesPage";
import TeacherStudents from "@/pages/TeacherStudents";
import AdminStaff from "@/pages/AdminStaff";
import TeacherStudentDetail from "@/pages/TeacherStudentDetail";
import TeacherReflections from "@/pages/TeacherReflections";
import TeacherRatings from "@/pages/TeacherRatings";
import TeacherConsultations from "@/pages/TeacherConsultations";
import ResourceManager from "@/pages/AdminEvents";
import ResourcesPage from "@/pages/ResourcesPage";
import PublicProfilePage from "@/pages/PublicProfilePage";
import StartupsPage from "@/pages/StartupsPage";
import MatchesPage from "@/pages/MatchesPage";
import RatingsPage from "@/pages/RatingsPage";
import StartupHome from "@/pages/StartupHome";
import StartupMembers from "@/pages/StartupMembers";
import AdminStartups from "@/pages/AdminStartups";
import AdminTags from "@/pages/AdminTags";
import MentorMemberRatings from "@/pages/MentorMemberRatings";
import AdminCourses from "@/pages/AdminCourses";
import AdminMasters from "@/pages/AdminMasters";
import AdminData from "@/pages/AdminData";

const Dashboard = () => {
  const { me } = useAuth();
  if (me === null) return null;
  return <Navigate to={homeFor(me)} replace />;
};

function AppRouter() {
  const location = useLocation();
  if (/(^|[#&])(login|login_error)=/.test(location.hash || "")) return <AuthCallback />;
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/welcome" element={<RequireAuth><Welcome /></RequireAuth>} />
      <Route element={<RequireAuth roles={["member"]}><AppShell mode="member" /></RequireAuth>}>
        <Route path="/member/profile" element={<StudentProfile />} />
      </Route>
      <Route element={<RequireAuth roles={["member"]} needProfile><AppShell mode="member" /></RequireAuth>}>
        <Route path="/member/courses" element={<StudentCourses />} />
        <Route path="/member/courses/:courseId" element={<CourseDetail />} />
        <Route path="/member/resources" element={<ResourcesPage />} />
        <Route path="/member/assessment" element={<AssessmentPage />} />
        <Route path="/member/deliverables" element={<DeliverablesPage />} />
        <Route path="/member/forum" element={<ForumPage />} />
        <Route path="/member/public-profile" element={<PublicProfilePage />} />
        <Route path="/member/startups" element={<StartupsPage />} />
        <Route path="/member/matches" element={<MatchesPage side="member" />} />
        <Route path="/member/ratings" element={<RatingsPage />} />
      </Route>
      <Route element={<RequireAuth><AppShell mode="startup" /></RequireAuth>}>
        <Route path="/startup" element={<StartupHome />} />
      </Route>
      <Route element={<RequireAuth roles={["startup"]}><AppShell mode="startup" /></RequireAuth>}>
        <Route path="/startup/members" element={<StartupMembers />} />
        <Route path="/startup/matches" element={<MatchesPage side="startup" />} />
      </Route>
      <Route element={<RequireAuth roles={["mentor", "admin"]}><AppShell mode="mentor" /></RequireAuth>}>
        <Route path="/mentor" element={<TeacherStudents />} />
        <Route path="/mentor/members/:userId" element={<TeacherStudentDetail />} />
        <Route path="/mentor/reflections" element={<TeacherReflections />} />
        <Route path="/mentor/ratings" element={<TeacherRatings />} />
        <Route path="/mentor/consultations" element={<TeacherConsultations />} />
        <Route path="/mentor/resources" element={<ResourceManager />} />
        <Route path="/mentor/forum" element={<ForumPage />} />
        <Route path="/mentor/member-ratings" element={<MentorMemberRatings />} />
      </Route>
      <Route element={<RequireAuth roles={["admin"]}><AppShell mode="admin" /></RequireAuth>}>
        <Route path="/admin" element={<AdminStaff />} />
        <Route path="/admin/resources" element={<ResourceManager />} />
        <Route path="/admin/startups" element={<AdminStartups />} />
        <Route path="/admin/tags" element={<AdminTags />} />
        <Route path="/admin/courses" element={<AdminCourses />} />
        <Route path="/admin/masters" element={<AdminMasters />} />
        <Route path="/admin/data" element={<AdminData />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <div className="App grain-overlay">
      <BrowserRouter>
        <AuthProvider>
          <AppRouter />
          <Toaster position="top-center" richColors />
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}
