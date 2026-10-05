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
import AdminEvents from "@/pages/AdminEvents";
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
  if (location.hash?.includes("session_id=")) return <AuthCallback />;
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/welcome" element={<RequireAuth><Welcome /></RequireAuth>} />
      <Route element={<RequireAuth roles={["student"]}><AppShell mode="student" /></RequireAuth>}>
        <Route path="/student/profile" element={<StudentProfile />} />
      </Route>
      <Route element={<RequireAuth roles={["student"]} needProfile><AppShell mode="student" /></RequireAuth>}>
        <Route path="/student/courses" element={<StudentCourses />} />
        <Route path="/student/courses/:courseId" element={<CourseDetail />} />
        <Route path="/student/assessment" element={<AssessmentPage />} />
        <Route path="/student/deliverables" element={<DeliverablesPage />} />
        <Route path="/student/forum" element={<ForumPage />} />
      </Route>
      <Route element={<RequireAuth roles={["teacher", "admin"]}><AppShell mode="teacher" /></RequireAuth>}>
        <Route path="/teacher" element={<TeacherStudents />} />
        <Route path="/teacher/students/:userId" element={<TeacherStudentDetail />} />
        <Route path="/teacher/reflections" element={<TeacherReflections />} />
        <Route path="/teacher/ratings" element={<TeacherRatings />} />
        <Route path="/teacher/consultations" element={<TeacherConsultations />} />
        <Route path="/teacher/forum" element={<ForumPage />} />
      </Route>
      <Route element={<RequireAuth roles={["admin"]}><AppShell mode="admin" /></RequireAuth>}>
        <Route path="/admin" element={<AdminStaff />} />
        <Route path="/admin/events" element={<AdminEvents />} />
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
