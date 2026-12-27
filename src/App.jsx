import { useState, useEffect, lazy, Suspense } from "react";
import { setCopyBlocked } from "./lib/copyGuard";
import { usePickupOn } from "./PickupTab";
import { useBrightPathOn } from "./lib/brightpathOn";
import { useSchoolLogo } from "./lib/schoolLogo";
import { LayoutDashboard, Users, BookOpen, ClipboardList, Megaphone, CheckSquare, ClipboardCheck, Settings as SettingsIcon, Calendar as CalendarIcon, UserCheck, Menu as MenuIcon, UserPlus, FileText, FileCheck, Percent, Briefcase, FolderOpen, Award, LogOut, Utensils, Bus, Banknote, NotebookPen, Clock3, Target, Baby, Handshake, MessageSquare, ScrollText, Gauge, HeartPulse as IncidentsIcon, CalendarOff as LeaveIcon, FolderLock as StaffFilesIcon, GraduationCap as PdIcon, ClipboardSignature as AppraisalsIcon, MapPin as CheckinIcon, DoorOpen as PickupIcon, Landmark as FinanceIcon, ReceiptText as PayslipIcon, HandCoins as AdvanceIcon, Milestone as BrightPathIcon, Shirt as UniformsIcon } from "lucide-react";
import { useAuth } from "./LoginGate";
import { supabase } from "./lib/supabaseClient";
import { useFeesAccess, useBusAccess, useUniformAccess, useFinanceAccess, useHasPayslips, staffDailyGrades, meetingGrades } from "./lib/access";
import { setErrorScreen } from "./lib/errorReporter";
import { LanguageProvider, useLanguage } from "./lib/i18n";
import { GRADES, DEFAULT_SETTINGS, ACTIVITY_AREA_LABELS } from "./data/constants";
import { useSchoolData } from "./data/useSchoolData";
import { uid } from "./lib/format";
import { Modal, TabErrorBoundary } from "./ui/common";
import { Dashboard } from "./screens/Dashboard";
import { StudentMessages, useUnreadNoticeCount, useUnreadThreads, NotificationBell } from "./screens/Messages";
import { resyncPush } from "./lib/push";
import { AttendanceTab } from "./screens/Attendance";
import { pending } from "./data/pending";
// Screens load the first time they are opened (Dec 2026 audit: the app was one 1.8 MB download).
// After an update the page reloads itself (errorReporter); meanwhile the old screen file is
// gone and `m` is empty, so show nothing instead of crashing (8 Dec 2026).
const lazyNamed = (load, name) => lazy(() => load().then((m) => ({ default: (m && m[name]) || (() => null) })));
const FeesTab = lazy(() => import("./FeesTab"));
const FinanceTab = lazy(() => import("./FinanceTab"));
const MyPayslips = lazyNamed(() => import("./PayrollSection"), "MyPayslips");
const SalaryAdvance = lazy(() => import("./SalaryAdvance"));
const BusTab = lazy(() => import("./BusTab"));
const UniformsTab = lazy(() => import("./UniformsTab"));
const PickupTab = lazy(() => import("./PickupTab"));
const BusLiveBanner = lazyNamed(() => import("./BusTab"), "BusLiveBanner");
const IncidentsTab = lazy(() => import("./IncidentsTab"));
const LeaveTab = lazy(() => import("./LeaveTab"));
const StaffFilesTab = lazy(() => import("./StaffFilesTab"));
const ProfessionalDevelopmentTab = lazy(() => import("./ProfessionalDevelopment"));
const AppraisalsTab = lazy(() => import("./Appraisals"));
const DailyLogTab = lazy(() => import("./DailyReport"));
const MeetingsTab = lazy(() => import("./Meetings"));
const StaffCheckinTab = lazy(() => import("./StaffCheckinTab"));
const CheckinBanner = lazyNamed(() => import("./StaffCheckinTab"), "CheckinBanner");
const SchoolGradebook = lazy(() => import("./SchoolGradebook"));
const SpecialistReportLevels = lazyNamed(() => import("./SchoolGradebook"), "SpecialistReportLevels");
const StudentsTab = lazyNamed(() => import("./screens/Students"), "StudentsTab");
const InboxTab = lazyNamed(() => import("./screens/Inbox"), "InboxTab");
const ParentMessagesTab = lazyNamed(() => import("./screens/Inbox"), "ParentMessagesTab");
const ClassesTab = lazyNamed(() => import("./screens/Classes"), "ClassesTab");
const PortfolioTab = lazyNamed(() => import("./screens/Portfolio"), "PortfolioTab");
const PlanningTab = lazyNamed(() => import("./screens/Planning"), "PlanningTab");
const UpdatesTab = lazyNamed(() => import("./screens/Updates"), "UpdatesTab");
const CalendarTab = lazyNamed(() => import("./screens/Calendar"), "CalendarTab");
const AdmissionsTab = lazyNamed(() => import("./screens/Admissions"), "AdmissionsTab");
const AssignmentsTab = lazyNamed(() => import("./screens/Assignments"), "AssignmentsTab");
const TimetableTab = lazyNamed(() => import("./screens/Timetable"), "TimetableTab");
const StandardsTab = lazyNamed(() => import("./screens/Standards"), "StandardsTab");
const ReportsTab = lazyNamed(() => import("./screens/Reports"), "ReportsTab");
const BehaviorTab = lazyNamed(() => import("./screens/Behavior"), "BehaviorTab");
const GradebookTab = lazyNamed(() => import("./screens/Gradebook"), "GradebookTab");
const StaffTab = lazyNamed(() => import("./screens/Staff"), "StaffTab");
const ResourcesTab = lazyNamed(() => import("./screens/Resources"), "ResourcesTab");
const AccreditationTab = lazyNamed(() => import("./screens/Accreditation"), "AccreditationTab");
const SettingsModal = lazyNamed(() => import("./screens/Settings"), "SettingsModal");
const ParentStudentView = lazyNamed(() => import("./screens/ParentStudentView"), "ParentStudentView");
const FamilyGradesTab = lazyNamed(() => import("./FamilyGrades"), "FamilyGradesTab");
const TermReportsStaff = lazyNamed(() => import("./TermReports"), "TermReportsStaff");
const Leadership = lazy(() => import("./screens/Leadership"));
const WeeklyUpdatesTab = lazy(() => import("./WeeklyUpdates"));
const CanteenTab = lazy(() => import("./CanteenTab"));
const BrightPathTab = lazy(() => import("./BrightPath"));
// The Hub's styles live in styles.css; they are added on the page below, in the same place as before.
import appStyles from "./styles.css?raw";

export default function BrightStepsHub() {
  const { profile } = useAuth();
  return (
    <LanguageProvider role={profile?.role}>
      <BrightStepsHubInner />
    </LanguageProvider>
  );
}

function BrightStepsHubInner() {
  const { profile, signOut } = useAuth();
  const { data, persist: rawPersist, loaded, saving, loadError, saveError, retrySave, patchLocal } = useSchoolData();
  const { t, language, canSwitch, setLanguage } = useLanguage();
  const schoolLogo = useSchoolLogo();
  // Mr Christophe (viewer) only has Students (Myri, 17 Dec 2026), so he lands there.
  const [tab, setTab] = useState(profile?.role === "viewer" || profile?.role === "dsl" ? "students" : "dashboard");
  useEffect(() => { setErrorScreen(tab); }, [tab]);
  const [showSettings, setShowSettings] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const isParent = profile?.role === "parent";
  const isAdmin = profile?.role === "admin";
  const isLearningAssistant = profile?.role === "learning_assistant";
  const isAccountant = profile?.role === "accountant";
  // DSL account (Mr Patrick, 17 Dec 2026): number of students, incidents and safeguarding only.
  const isDsl = profile?.role === "dsl";
  const isViewer = profile?.role === "viewer";
  // Look only (Mr Patrick, 22 Dec 2026): opens the admin screens except Finance, School fees, HR and the Canteen,
  // and changes nothing. The database enforces both; this only keeps the screens tidy.
  const isLookOnly = profile?.look_only === true;
  setCopyBlocked(isLookOnly); // before the screens below draw their Print / Download buttons
  const isStudent = profile?.role === "student";
  // A Viewer can open and browse every screen in the app, but this makes it
  // impossible for anything they do to actually save, no matter which button,
  // form, or screen they're on. This is enforced once, centrally, rather than
  // trying to individually lock every Add/Edit/Delete control across the app.
  const persist = isViewer || isDsl || isLookOnly
    ? () => { window.alert("This account can look, but can't make any changes."); return Promise.resolve(false); }
    : (newData) => {
        const changedAreas = Object.keys(newData)
          .filter((key) => key !== "activityLog" && newData[key] !== data[key])
          .map((key) => ACTIVITY_AREA_LABELS[key] || key);
        if (changedAreas.length === 0) {
          return rawPersist(newData);
        }
        const entry = {
          id: uid(),
          timestamp: new Date().toISOString(),
          actorName: profile?.full_name || profile?.email || "Someone",
          actorRole: profile?.role || "unknown",
          areas: changedAreas
        };
        const existingLog = newData.activityLog || data.activityLog || [];
        return rawPersist({ ...newData, activityLog: [...existingLog, entry].slice(-500) });
      };
  const myLinkedStudent = isStudent ? data.students.find((s) => (profile.student_ids || [])[0] === s.id) : null;
  const isUpperStudent = !!myLinkedStudent && GRADES.indexOf(myLinkedStudent.grade) >= GRADES.indexOf("Grade 3");
  const PARENT_HIDDEN_TABS = ["pd", "appraisals", "reportcards", "daily", "conferences", "standards", "weekly", "checkin", "leave", "classes", "staff", "admissions", "behavior", "accreditation", "planning", "gradebook"]; // timetable shown to families from 24 Oct 2026 (Myri approved)
  const ADMIN_ONLY_TABS = ["accreditation","staff","admissions"];
  // A learning assistant supports specific grades day to day; they don't need
  // enrollment, staffing, or school-wide admin tools, just the classroom-facing ones.
  const LEARNING_ASSISTANT_ALLOWED_TABS = ["brightpath", "advance", "payslips", "pickup", "pd", "reportcards", "messages", "bus", "daily", "conferences", "weekly", "checkin", "leave", "gradebook", "dashboard", "students", "canteen", "attendance", "portfolio", "assessment", "classes", "calendar", "timetable", "standards", "assignments", "updates", "resources"];
  // An accountant only ever needs billing, nothing about students' academic
  // records, behavior, or staff information.
  // 17 Dec 2026 (Myri): Mr Kouamé only sees payroll, leave requests, absences and advance requests
  // (plus his own payslips). Finance opens on Payroll only for him.
  const ACCOUNTANT_ALLOWED_TABS = ["dashboard", "finance", "leave", "checkin", "advance", "payslips"];
  // 17 Dec 2026 (evening, Myri): Mr Patrick sees Students (read only) and Incidents as the DSL.
  const DSL_ALLOWED_TABS = ["students", "incidents"];
  const VIEWER_ALLOWED_TABS = ["students"];
  const LOOK_ONLY_HIDDEN_TABS = ["canteen", "finance", "fees", "staff", "checkin", "leave", "stafffiles", "pd", "payslips", "advance", "appraisals"];
  const RESTRICTED_TEACHER_TABS = ["brightpath", "advance", "payslips", "pickup", "pd", "reportcards", "messages", "bus", "daily", "conferences", "weekly", "checkin", "leave", "stafffiles", "dashboard", "students", "canteen", "attendance", "portfolio", "assessment", "planning", "assignments", "timetable", "standards", "reports", "calendar", "incidents", "updates", "resources"];
  // Set per teacher by the admin in the database (profiles.limited_access).
  const isRestrictedTeacher = profile?.role === "teacher" && profile?.limited_access === true;
  // Specialist teachers (swimming, PE, music...) don't write weekly updates (Myri, 4 Nov 2026).
  // Also anyone the admin marked as not writing weekly updates (profiles.weekly_exempt, e.g. Mr Jonathan).
  const hasOnlySubjects = profile?.role === "teacher" && Array.isArray(profile?.subjects) && profile.subjects.length > 0;
  const isSpecialist = (profile?.role === "teacher" && Array.isArray(profile?.subjects) && profile.subjects.length > 0) || profile?.weekly_exempt === true;
  // Pre-N through Grade 2: reflections only. Grade 3 and up: can also see (not edit)
  // their own attendance and grades.
  // BrightPath (20 Dec 2026): every student, once the admin opens it to families.
  const brightPathOn = useBrightPathOn();
  const STUDENT_ALLOWED_TABS = [...(isUpperStudent ? ["portfolio", "attendance", "gradebook", "assignments", "assessment", "messages"] : ["portfolio"]), ...(brightPathOn ? ["brightpath"] : [])];
  // Suspended for unpaid fees (27 Nov 2026): the database stops sending that child's
  // grades, reports, portfolio, attendance, etc. If every child is suspended, the
  // family keeps only Dashboard, My child (messages), School fees, Calendar,
  // Communication and Resources.
  const suspendedKids = isParent ? (data.students || []).filter((s) => s.feeSuspended) : [];
  const allSuspended = isParent && suspendedKids.length > 0 && suspendedKids.length === (data.students || []).length;
  const SUSPENDED_HIDDEN_TABS = ["attendance", "portfolio", "assessment", "assignments", "timetable", "canteen", "bus", "reports"];
  const unreadThreads = useUnreadThreads(profile, data);
  // School fees: only Myriam (office) and parents whose family account she has shared.
  const feesAccess = useFeesAccess(profile);
  const canSeeFees = !isLookOnly && (feesAccess.office || feesAccess.family);
  // Finance (Myri, 7 Dec 2026): Ms Myriam and Mr Kouamé only.
  const financeAccess = useFinanceAccess(profile);
  const canSeeFinance = !isLookOnly && financeAccess.office;
  // My payslips: anyone on staff with a paid payslip or statement.
  const canSeePayslips = useHasPayslips(profile);
  // School bus: the admin, and parents with a child switched on for the bus (6 Nov 2026).
  const busAccess = useBusAccess(profile);
  const canSeeBus = busAccess.office || busAccess.family || busAccess.helper;
  // Uniforms (23 Dec 2026): the admin, and parents with a uniform receipt.
  const uniformAccess = useUniformAccess(profile);
  const canSeeUniforms = !isLookOnly && (uniformAccess.office || uniformAccess.family);
  // Pick-up (7 Dec 2026): the admin always; families and all staff once the admin turns it on (planned Aug 2027).
  const pickupOn = usePickupOn();
  const canSeePickup = isAdmin || (pickupOn && !isStudent && !isViewer);
  // BrightPath: admin, teachers and assistants always; parents and students once the admin opens it.
  const canSeeBrightPath = isAdmin || profile?.role === "teacher" || isLearningAssistant || ((isParent || isStudent) && brightPathOn && !allSuspended);
  useEffect(() => {
    const go = (e) => { setTab(e.detail); setShowMenu(false); };
    window.addEventListener("bs-goto-tab", go);
    return () => window.removeEventListener("bs-goto-tab", go);
  }, []);
  // Phone notifications: re-confirm this phone with the server each time the Hub opens.
  useEffect(() => { if (profile?.id) resyncPush(); }, [profile?.id]);
  const unreadMessageCount = unreadThreads.reduce((n, t) => n + t.count, 0);
  const unreadNoticeCount = useUnreadNoticeCount(profile);
  const unreadCount = unreadMessageCount + unreadNoticeCount;

  useEffect(() => {
    if (isParent && PARENT_HIDDEN_TABS.includes(tab)) setTab("dashboard");
    if (allSuspended && SUSPENDED_HIDDEN_TABS.includes(tab)) setTab("dashboard");
    if (!isAdmin && !isViewer && ADMIN_ONLY_TABS.includes(tab)) setTab("dashboard");
    if (tab === "billing") setTab("dashboard"); // Billing tab removed 4 Nov 2026
    if (tab === "weekly" && isSpecialist) setTab("dashboard");
    if (isLearningAssistant && !LEARNING_ASSISTANT_ALLOWED_TABS.includes(tab)) setTab("dashboard");
    if (isAccountant && !ACCOUNTANT_ALLOWED_TABS.includes(tab)) setTab("dashboard");
    if (isDsl && !DSL_ALLOWED_TABS.includes(tab)) setTab("students");
    if (isViewer && !VIEWER_ALLOWED_TABS.includes(tab)) setTab("students");
    if (isRestrictedTeacher && !RESTRICTED_TEACHER_TABS.includes(tab)) setTab("dashboard");
    if (isStudent && !STUDENT_ALLOWED_TABS.includes(tab)) setTab("portfolio");
    if (!isStudent && !isParent && tab === "gradebook") setTab("assessment");
    if (tab === "daily" && staffDailyGrades(profile).length === 0) setTab("dashboard");
    if (tab === "conferences" && meetingGrades(profile).length === 0) setTab("dashboard");
    if (tab === "standards") setTab("planning"); // 15 Dec 2026: Standards now live in Curriculum
    if (tab === "reportcards" && (isAccountant || isStudent)) setTab("dashboard");
    if (tab === "stafffiles" && !isAdmin && !isAccountant) setTab("dashboard");
    if (tab === "appraisals" && !isAdmin && !isAccountant) setTab("dashboard");
    if (tab === "pd" && (isParent || isStudent)) setTab("dashboard");
    if (tab === "leadership" && !isAdmin) setTab("dashboard");
    if (tab === "fees" && !canSeeFees) setTab("dashboard");
    if (tab === "finance" && !canSeeFinance) setTab("dashboard");
    if (tab === "payslips" && !canSeePayslips) setTab("dashboard");
    if (tab === "bus" && !canSeeBus) setTab("dashboard");
    if (tab === "uniforms" && !canSeeUniforms) setTab("dashboard");
    if (tab === "pickup" && !canSeePickup) setTab("dashboard");
    if (tab === "brightpath" && !canSeeBrightPath) setTab("dashboard");
    if (isLookOnly && LOOK_ONLY_HIDDEN_TABS.includes(tab)) setTab("dashboard");
  }, [isParent, isAdmin, isLearningAssistant, isAccountant, isDsl, isViewer, isStudent, tab, profile, canSeeFees, canSeeBus, canSeeUniforms, canSeePickup, canSeeFinance, canSeePayslips, allSuspended, canSeeBrightPath, isLookOnly]);

  if (loadError) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", fontFamily: "system-ui, sans-serif" }}>
        <div style={{ maxWidth: 380 }}>
          <h2 style={{ color: "#801524" }}>{t("loadError.title")}</h2>
          <p style={{ color: "#3B4A4C" }}>
            {t("loadError.body")}
          </p>
          <button className="bsf-btn" onClick={() => window.location.reload()}>{t("loadError.reload")}</button>
        </div>
      </div>
    );
  }

  // While the school data is loading, show a simple loading screen instead of
  // an empty dashboard that looks like everything is missing.
  if (!loaded) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, background: "#FFFFFF", fontFamily: "'Work Sans', system-ui, sans-serif" }}>
        <style>{`@keyframes bshLogoIn { from { opacity: 0; transform: scale(.96); } to { opacity: 1; transform: none; } }
          @keyframes bshDots { 0%, 80%, 100% { opacity: .25; } 40% { opacity: 1; } }`}</style>
        <img src="/logo-mark-wide.png?v=3" alt="BrightSteps International School" style={{ height: 72, width: "auto", animation: "bshLogoIn .5s ease-out both" }} />
        <div aria-hidden="true" style={{ display: "flex", gap: 6, marginTop: 4 }}>
          {["#2E86C9", "#801524", "#E0A526"].map((c, i) => (
            <span key={c} style={{ width: 7, height: 7, borderRadius: "50%", background: c, animation: `bshDots 1.2s ${i * 0.2}s infinite ease-in-out` }} />
          ))}
        </div>
        <p style={{ color: "#5F6B6D", fontSize: 15, margin: 0 }}>{t("top.loading")}</p>
      </div>
    );
  }

  const branding = (data.settings || DEFAULT_SETTINGS).branding;

  const allSectionsRaw = [
    { id: "dashboard", label: "Dashboard", navKey: "nav.dashboard", icon: LayoutDashboard, category: "core" },
    // Leadership summary (Myri, 5 Dec 2026): the Director only.
    { id: "leadership", label: "Leadership", navKey: "nav.leadership", icon: Gauge, category: "core", hidden: !isAdmin },
    { id: "students", label: "Students", navKey: "nav.students", icon: Users, category: "classroom" },
    // Staff Messages inbox (Myri, 28 Nov 2026). Parents keep messages on their child's page.
    { id: "messages", label: "Messages", navKey: "nav.messages", icon: MessageSquare, category: "core", hidden: isStudent || isViewer }, // parents too from 28 Nov 2026; accountant from 7 Dec 2026 (private thread with the Director only)
    { id: "classes", label: "Classes", navKey: "nav.classes", icon: UserCheck, category: "classroom" },
    { id: "staff", label: "Staff", navKey: "nav.staff", icon: Briefcase, category: "hr" },
    { id: "checkin", label: "Staff check-in", navKey: "nav.checkin", icon: CheckinIcon, category: "hr" },
    { id: "leave", label: "Leave requests", navKey: "nav.leave", icon: LeaveIcon, category: "hr" },
    // Staff files (Myri, 20 Nov 2026): Director and HR only. Staff must not see or know about them.
    { id: "stafffiles", label: "Staff files", navKey: "nav.staffFiles", icon: StaffFilesIcon, category: "hr", hidden: !(isAdmin || isAccountant) },
    // Professional development (Myri, 2 Dec 2026): all staff. Appraisals: admins and the accountant only.
    { id: "pd", label: "Professional development", navKey: "nav.pd", icon: PdIcon, category: "hr", hidden: isParent || isStudent },
    { id: "payslips", label: "My payslips", navKey: "nav.payslips", icon: PayslipIcon, category: "hr", hidden: !canSeePayslips },
    // Salary advance requests (Myri, 10 Dec 2026): every staff member; the screen checks they are on the payroll.
    { id: "advance", label: "Salary advance", navKey: "nav.advance", icon: AdvanceIcon, category: "hr", hidden: isParent || isStudent || isViewer || profile?.role === "bus" },
    { id: "appraisals", label: "Appraisals", navKey: "nav.appraisals", icon: AppraisalsIcon, category: "hr", hidden: !(isAdmin || isAccountant) },
    { id: "attendance", label: "Attendance", navKey: "nav.attendance", icon: CheckSquare, category: "core" },
    { id: "portfolio", label: "Portfolio", navKey: "nav.portfolio", icon: BookOpen, category: "core" },
    { id: "gradebook", label: "Gradebook", navKey: "nav.gradebook", icon: Percent, category: "classroom" },
    { id: "planning", label: "Curriculum", navKey: "nav.planning", icon: ClipboardList, category: "classroom" },
    { id: "calendar", label: "Calendar", navKey: "nav.calendar", icon: CalendarIcon, category: "office" },
    { id: "timetable", label: "Timetable", navKey: "nav.timetable", icon: Clock3, category: "classroom" },
    { id: "standards", label: "Standards", navKey: "nav.standards", icon: Target, category: "classroom", hidden: true }, // hidden 30 Oct 2026: standards move into Assessment and Curriculum
    { id: "canteen", label: "Canteen", navKey: "nav.canteen", icon: Utensils, category: "office" },
    { id: "incidents", label: "Incidents", navKey: "nav.incidents", icon: IncidentsIcon, category: "classroom" },
    { id: "admissions", label: "Admissions", navKey: "nav.admissions", icon: UserPlus, category: "office" },
    { id: "assessment", label: "Assessment", navKey: "nav.assessment", icon: ClipboardCheck, category: "classroom" },
    // Report cards get their own tile (1 Dec 2026) so homeroom teachers find them quickly.
    // Specialists (music, PE, swimming, art) get the same tile, leading straight to their levels page (Myri, 3 Dec 2026).
    { id: "reportcards", label: "Report cards", navKey: "nav.reportCards", icon: ScrollText, category: "classroom", hidden: isParent || isStudent || isAccountant },
    { id: "weekly", label: "Weekly updates", navKey: "nav.weekly", icon: NotebookPen, category: "classroom" },
    // Pre-N daily log: only for the admin and staff of a class that uses it.
    { id: "conferences", label: "Conferences", navKey: "nav.conferences", icon: Handshake, category: "classroom", hidden: meetingGrades(profile).length === 0 },
    { id: "daily", label: "Pre-N Learning Journal", navKey: "nav.daily", icon: Baby, category: "classroom", hidden: staffDailyGrades(profile).length === 0 },
    { id: "assignments", label: "Assignments", navKey: "nav.assignments", icon: FileText, category: "classroom" },
    // BrightPath practice (Myri, 20 Dec 2026).
    { id: "brightpath", label: "BrightPath", navKey: "nav.brightpath", icon: BrightPathIcon, category: "classroom", hidden: !canSeeBrightPath },
    { id: "reports", label: "Reports", navKey: "nav.reports", icon: FileCheck, category: "compliance" },
    { id: "resources", label: "Resources", navKey: "nav.resources", icon: FolderOpen, category: "compliance" },
    { id: "accreditation", label: "Accreditation", navKey: "nav.accreditation", icon: Award, category: "compliance" },
    { id: "finance", label: "Finance", navKey: financeAccess.payrollOnly ? "nav.payroll" : "nav.finance", icon: FinanceIcon, category: "finance", hidden: !canSeeFinance },
    { id: "fees", label: "School fees", navKey: "nav.fees", icon: Banknote, category: "office" },
    { id: "bus", label: "School bus", navKey: "nav.bus", icon: Bus, category: "office" },
    { id: "uniforms", label: "Uniforms", navKey: "nav.uniforms", icon: UniformsIcon, category: "office", hidden: !canSeeUniforms },
    { id: "pickup", label: "Pick-up", navKey: "nav.pickup", icon: PickupIcon, category: "office", hidden: !canSeePickup },
    { id: "updates", label: "Communication", navKey: "nav.updates", icon: Megaphone, category: "office" }
  ];
  const allSections = allSectionsRaw
    .filter((s) => !s.hidden)
    // Staff use one Assessment tab (gradebook inside); upper students keep their own Gradebook view.
    .filter((s) => s.id !== "gradebook" || isStudent)
    .filter((s) => !isParent || !PARENT_HIDDEN_TABS.includes(s.id))
    .filter((s) => !allSuspended || !SUSPENDED_HIDDEN_TABS.includes(s.id))
    .filter((s) => isAdmin || isViewer || !ADMIN_ONLY_TABS.includes(s.id))
    .filter((s) => s.id !== "fees" || canSeeFees)
    .filter((s) => s.id !== "bus" || canSeeBus)
    .filter((s) => s.id !== "weekly" || !isSpecialist)
    .filter((s) => !isLearningAssistant || LEARNING_ASSISTANT_ALLOWED_TABS.includes(s.id))
    .filter((s) => !isAccountant || ACCOUNTANT_ALLOWED_TABS.includes(s.id))
    .filter((s) => !isDsl || DSL_ALLOWED_TABS.includes(s.id))
    .filter((s) => !isViewer || VIEWER_ALLOWED_TABS.includes(s.id))
    .filter((s) => !isLookOnly || !LOOK_ONLY_HIDDEN_TABS.includes(s.id))
    .filter((s) => !isRestrictedTeacher || RESTRICTED_TEACHER_TABS.includes(s.id))
    .filter((s) => !isStudent || STUDENT_ALLOWED_TABS.includes(s.id));

  const canInbox = !isStudent && !isAccountant && !isViewer && !isDsl;
  const primaryIds = isStudent
    ? STUDENT_ALLOWED_TABS.filter((id) => id !== "messages")
    : isAccountant
    ? ["dashboard", "finance", "leave", "checkin"] // 17 Dec 2026: payroll, leave, absences; advances in the menu
    : isDsl
    ? ["students", "incidents"]
    : isViewer
    ? ["students"]
    : allSuspended
    ? ["dashboard", "students", "fees"]
    : isParent
    ? ["dashboard", "attendance", "portfolio", "messages"] // Parents (Myri, 28 Nov 2026): 5 buttons like staff, with More
    : !canInbox
    ? ["dashboard", "attendance", "portfolio", "assessment"]
    : ["dashboard", "students", "attendance", "messages"]; // Staff bottom bar (Myri, 28 Nov 2026): Portfolio and Assessment move to the menu
  const bottomTabs = primaryIds.map((id) => allSections.find((s) => s.id === id)).filter(Boolean);
  if (isStudent && isUpperStudent) {
    bottomTabs.push({ id: "messages", label: "Messages", icon: Megaphone });
  }

  const goTo = (id) => {
    setTab(id);
    setShowMenu(false);
  };

  // Where "go to" on a bell notice leads (Dec 2026: by kind of notice; before, every
  // staff notice said "Go to attendance", so a PD notice opened Attendance).
  // Parents still go to their child's page.
  const noticeTarget = (n) => {
    if (isStudent) return null;
    if (isParent && n?.kind === "health") return { label: language === "fr" ? "Remplir le formulaire" : "Fill in the form", go: () => goTo("dashboard") };
    if (isParent) return { label: language === "fr" ? "Voir mon enfant" : "See my child", go: () => goTo("students") };
    const k = (n && n.kind) || "";
    const to = (tab, label, before) => ({ label, go: () => { if (before) before(); goTo(tab); } });
    if (k === "hub_errors" || k === "attendance_alert") return isAdmin ? to("leadership", "Open Leadership") : null;
    if (k.startsWith("pd")) return to("pd", "Open professional development");
    if (k === "appraisal") return isAdmin || isAccountant
      ? to("appraisals", "Open appraisals")
      : to("pd", "Open my appraisal", () => { pending.pdSection = "appraisal"; });
    if (k === "leave_request" || k === "absence_explanation") return to("leave", "Open leave requests");
    if (k === "weekly_reminder") return isSpecialist ? null : to("weekly", "Open weekly updates");
    if (k === "diary_comment") return staffDailyGrades(profile).length > 0 ? to("daily", "Open the Learning Journal") : null;
    if (k === "staff_file") return isAdmin || isAccountant ? to("stafffiles", "Open staff files") : null;
    if (k === "admissions") return isAdmin ? to("admissions", "Open admissions") : null;
    if (k === "bus") return canSeeBus ? to("bus", "Open the school bus") : null;
    if (k === "finance") return canSeeFinance ? to("finance", "Open Finance") : null;
    if (k === "payslip") return to("payslips", "Open my payslips");
    if (k === "staff_deadline" || k === "announcement") return to("dashboard", "Go to the Dashboard");
    if (k.includes("absence") || k.includes("attendance")) return to("attendance", "Go to attendance");
    return null;
  };

  return (
    <div className="bsf-app" style={{ "--teal": branding.primaryColor, "--gold": branding.primaryColor }}>
      <style>{appStyles}</style>

      <div className="bsf-topbar">
        <div className="bsf-brand">
          {/* Small spot: the B·I·S blocks only, so the logo stays readable (Myri, 2 Dec 2026). */}
          <img src="/logo-mark-wide.png?v=3" alt="BrightSteps International School" className="bsf-topbar-logo" />
          <div>
            <span className="bsf-wordmark">BrightSteps Hub</span>
            {branding.slogan && <div className="bsf-slogan">{branding.slogan}</div>}
          </div>
        </div>
        <div className="bsf-topbar-actions">
          {saveError && !saving ? (
            <button className="bsf-savefail" onClick={retrySave} title={t("top.notSavedHint")}>
              {t("top.notSaved")}
            </button>
          ) : (
            <span className="bsf-savestate">{saving ? t("top.saving") : loaded ? t("top.saved") : t("top.loading")}</span>
          )}
          {canSwitch && (
            <button
              className="bsf-iconbtn bsf-settingsbtn"
              onClick={() => setLanguage(language === "en" ? "fr" : "en")}
              aria-label={t("top.language")}
              title={t("top.language")}
            >
              {language === "en" ? "FR" : "EN"}
            </button>
          )}
          {(!isStudent || isUpperStudent) && (
            <NotificationBell
              profile={profile}
              unreadThreads={isDsl || isViewer ? [] : isLearningAssistant || isAccountant ? unreadThreads.filter((t) => t.staff) : unreadThreads}
              unreadNoticeCount={unreadNoticeCount}
              onOpenThread={(studentId) => {
                if (isStudent) { goTo("messages"); return; }
                pending.messageStudentId = studentId;
                goTo("messages");
                window.dispatchEvent(new CustomEvent("bs-open-thread", { detail: studentId }));
              }}
              onOpenNotice={noticeTarget}
            />
          )}
          {!isStudent && (
            <button className="bsf-iconbtn bsf-settingsbtn bsf-topmenu" onClick={() => setShowMenu(true)} aria-label={t("top.menu")}>
              <MenuIcon size={19} />
            </button>
          )}
          <button className="bsf-iconbtn bsf-settingsbtn" onClick={() => setShowSettings(true)} aria-label={t("top.settings")}>
            <SettingsIcon size={18} />
          </button>
          {/* Sign out lives in Settings (15 Dec 2026), so "BrightSteps Hub" fits on a phone. Kept here on wide screens. */}
          <button className="bsf-iconbtn bsf-settingsbtn bsf-topsignout" onClick={() => signOut()} aria-label={t("settings.signOut")} title={t("settings.signOut")}>
            <LogOut size={18} />
          </button>
        </div>
      </div>

      <TabErrorBoundary key={tab} language={language} screen={tab}>
      <Suspense fallback={<p className="bsf-muted" style={{ padding: 24 }}>Loading…</p>}>
      {isLookOnly && <p className="bsf-muted" style={{ margin: 0, padding: "8px 16px", textAlign: "center", background: "#E6F1FA", color: "#1F6FAF" }}>Look only: you can open and read, but changes are not saved.</p>}
      {suspendedKids.length > 0 && <FeeSuspendedBanner kids={suspendedKids} language={language} canSeeFees={canSeeFees} onFees={() => goTo("fees")} />}
      {isParent && busAccess.family && tab !== "bus" && !allSuspended && <Suspense fallback={null}><BusLiveBanner onOpen={() => goTo("bus")} style={{ padding: "12px 16px 0", maxWidth: 960, marginLeft: "auto", marginRight: "auto" }} /></Suspense>}
      {tab === "dashboard" && !isParent && !isStudent && !isDsl && !isLookOnly && <Suspense fallback={null}><CheckinBanner profile={profile} onOpen={() => goTo("checkin")} /></Suspense>}
      {tab === "leadership" && isAdmin && <Leadership onNavigate={goTo} />}
      {tab === "dashboard" && (isDsl || isAccountant
        ? <LimitedHome profile={profile} isDsl={isDsl} sections={allSections.filter((s) => s.id !== "dashboard")} onNavigate={goTo} t={t} language={language} />
        : <Dashboard data={data} profile={profile} persist={persist} onNavigate={goTo} />)}
      {tab === "students" && (isParent ? <ParentStudentView data={data} persist={persist} profile={profile} /> : <StudentsTab data={data} persist={persist} profile={profile} />)}
      {tab === "classes" && !isParent && <ClassesTab data={data} persist={persist} profile={profile} />}
      {tab === "staff" && !isParent && !isLearningAssistant && <StaffTab data={data} persist={persist} />}
      {tab === "attendance" && <AttendanceTab data={data} patchLocal={patchLocal} profile={profile} />}
      {tab === "portfolio" && <PortfolioTab data={data} persist={persist} profile={profile} />}
      {tab === "messages" && !isStudent && !isParent && <InboxTab data={data} profile={profile} />}
      {tab === "messages" && isParent && <ParentMessagesTab data={data} profile={profile} />}
      {tab === "messages" && isStudent && myLinkedStudent && (
        <div className="bsf-screen">
          <div className="bsf-hero">
            <p className="bsf-eyebrow">Messages</p>
            <h1>Talk with your teachers</h1>
          </div>
          <section className="bsf-card">
            <StudentMessages student={myLinkedStudent} data={data} persist={persist} />
          </section>
        </div>
      )}
      {tab === "assessment" && (isParent || isStudent
        ? <FamilyGradesTab data={data} profile={profile} />
        : <SchoolGradebook profile={profile} data={data} persist={persist} />)}
      {tab === "reportcards" && hasOnlySubjects && <SpecialistReportLevels profile={profile} />}
      {tab === "reportcards" && !isParent && !isStudent && !isAccountant && !hasOnlySubjects && (
        <div style={{ padding: "16px 16px 90px", maxWidth: 960, margin: "0 auto" }}>
          <ReportCardSteps />
          <TermReportsStaff profile={profile} data={data} />
        </div>
      )}
      {tab === "gradebook" && isStudent && isUpperStudent && <GradebookTab data={data} persist={persist} profile={profile} onNavigate={goTo} />}
      {tab === "planning" && !isParent && !isLearningAssistant && <PlanningTab data={data} persist={persist} profile={profile} />}
      {tab === "calendar" && <CalendarTab data={data} persist={persist} profile={profile} />}
      {tab === "canteen" && <CanteenTab profile={profile} />}
      {tab === "brightpath" && canSeeBrightPath && <BrightPathTab profile={profile} data={data} />}
      {tab === "finance" && canSeeFinance && <FinanceTab approver={financeAccess.approver} payrollOnly={financeAccess.payrollOnly} />}
      {tab === "payslips" && canSeePayslips && <MyPayslips profile={profile} />}
      {tab === "advance" && !isParent && !isStudent && <SalaryAdvance />}
      {tab === "fees" && canSeeFees && <FeesTab office={feesAccess.office} readOnly={!!feesAccess.readOnly} />}
      {tab === "bus" && canSeeBus && <BusTab office={busAccess.office} helper={busAccess.helper} />}
      {tab === "uniforms" && canSeeUniforms && <UniformsTab office={uniformAccess.office} />}
      {tab === "pickup" && canSeePickup && <PickupTab profile={profile} />}
      {tab === "incidents" && <IncidentsTab profile={profile} />}
      {tab === "leave" && <LeaveTab profile={profile} />}
      {tab === "stafffiles" && (isAdmin || isAccountant) && <StaffFilesTab profile={profile} />}
      {tab === "pd" && !isParent && !isStudent && <ProfessionalDevelopmentTab profile={profile} />}
      {tab === "appraisals" && (isAdmin || isAccountant) && <AppraisalsTab profile={profile} />}
      {tab === "weekly" && !isParent && !isStudent && !isSpecialist && <WeeklyUpdatesTab profile={profile} data={data} />}
      {tab === "daily" && staffDailyGrades(profile).length > 0 && <DailyLogTab profile={profile} />}
      {tab === "conferences" && meetingGrades(profile).length > 0 && <MeetingsTab profile={profile} />}
      {tab === "checkin" && !isParent && !isStudent && <StaffCheckinTab profile={profile} />}
      {tab === "admissions" && !isParent && !isLearningAssistant && <AdmissionsTab data={data} persist={persist} />}
      {tab === "assignments" && <AssignmentsTab data={data} persist={persist} profile={profile} />}
      {tab === "timetable" && <TimetableTab data={data} profile={profile} />}
      {tab === "standards" && !isParent && !isStudent && !isAccountant && <StandardsTab profile={profile} />}
      {tab === "reports" && !isLearningAssistant && <ReportsTab data={data} persist={persist} profile={profile} />}
      {tab === "behavior" && !isParent && !isLearningAssistant && <BehaviorTab data={data} persist={persist} profile={profile} />}
      {tab === "resources" && <ResourcesTab data={data} persist={persist} profile={profile} />}
      {tab === "accreditation" && (isAdmin || isViewer) && <AccreditationTab data={data} persist={persist} />}
      {tab === "updates" && <UpdatesTab data={data} persist={persist} />}
      </Suspense>
      </TabErrorBoundary>

      {showSettings && <Suspense fallback={null}><SettingsModal data={data} persist={persist} onClose={() => setShowSettings(false)} /></Suspense>}

      {showMenu && (
        <Modal title={t("nav.allSections")} onClose={() => setShowMenu(false)}>
          {["classroom", "office", "hr", "finance", "compliance"]
            .map((cat) => ({
              cat,
              items: allSections.filter((s) => s.category === cat && (!primaryIds.includes(s.id) || (s.id === "assessment" && !isParent && !isStudent)))
            }))
            .filter(({ items }) => items.length > 0)
            .map(({ cat, items }) => (
              <div key={cat} style={{ marginBottom: 18 }}>
                <p className="bsf-group-label">
                  {t(`menu.${cat}`)}
                </p>
                <div className="bsf-tilegrid">
                  {items.map(({ id, navKey, icon: Icon }) => (
                    <button key={id} className={`bsf-navtile ${tab === id ? "active" : ""}`} onClick={() => goTo(id)}>
                      <span className="bsf-tile-icon"><Icon size={19} /></span>
                      <span>{t(navKey)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
        </Modal>
      )}

      <nav className="bsf-tabbar">
        {bottomTabs.map(({ id, navKey, label, icon: Icon }) => (
          <button key={id} className={`bsf-tab ${tab === id ? "active" : ""}`} onClick={() => setTab(id)} style={{ position: "relative" }}>
            <Icon size={19} />
            {id === "messages" && !isStudent && unreadMessageCount > 0 && (
              <span style={{ position: "absolute", top: 2, left: "calc(50% + 6px)", background: "#801524", color: "#fff", borderRadius: 100, fontSize: 10, lineHeight: "16px", minWidth: 16, height: 16, padding: "0 4px", fontWeight: 600, textAlign: "center" }}>
                {unreadMessageCount > 9 ? "9+" : unreadMessageCount}
              </span>
            )}
            {navKey ? t(navKey) : label}
          </button>
        ))}
        {!isStudent && (
          <button className="bsf-tab" onClick={() => setShowMenu(true)}>
            <MenuIcon size={19} />
            {t("nav.more")}
          </button>
        )}
      </nav>
    </div>
  );
}

// Home screen for limited accounts (17 Dec 2026): the DSL account sees only the number
// of students (no names); the accountant gets shortcuts to his sections.
function LimitedHome({ profile, isDsl, sections, onNavigate, t, language }) {
  const [counts, setCounts] = useState(null);
  useEffect(() => {
    if (!isDsl) return;
    let live = true;
    supabase.rpc("hub_student_counts").then(({ data }) => { if (live) setCounts(data || []); });
    return () => { live = false; };
  }, [isDsl]);
  const fr = language === "fr";
  const firstName = (profile?.full_name || "").split(" ")[0];
  const total = (counts || []).reduce((n, c) => n + (c.students || 0), 0);
  const byGrade = [...(counts || [])].sort((a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade));
  return (
    <div className="bsf-screen">
      <div className="bsf-welcome">
        <div className="bsf-welcome-glow" />
        <div className="bsf-welcome-row">
          <div>
            <h1 className="bsf-welcome-title">{fr ? "Bonjour" : "Hello"}{firstName ? `, ${firstName}` : ""}</h1>
          </div>
        </div>
      </div>
      {isDsl && (
        <section className="bsf-card">
          <p className="bsf-tile-label"><Users size={14} /> Students</p>
          <p className="bsf-tile-number">{counts ? total : "…"}</p>
          {byGrade.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 8, marginTop: 10 }}>
              {byGrade.map((c) => (
                <div key={c.grade} style={{ border: "1px solid #E6E1DC", borderRadius: 12, padding: "8px 12px" }}>
                  <div style={{ fontSize: 13, color: "#5F6B6D" }}>{c.grade}</div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{c.students}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      <div className="bsf-tilegrid" style={{ marginTop: 14 }}>
        {sections.map(({ id, navKey, icon: Icon }) => (
          <button key={id} className="bsf-navtile" onClick={() => onNavigate(id)}>
            <span className="bsf-tile-icon"><Icon size={19} /></span>
            <span>{t(navKey)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Shown to a parent whose child is suspended for unpaid fees (27 Nov 2026).
function FeeSuspendedBanner({ kids, language, canSeeFees, onFees }) {
  const fr = language === "fr";
  const names = kids.map((k) => k.firstName || (k.name || "").split(" ")[0]).filter(Boolean);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} ${fr ? "et" : "and"} ${names[names.length - 1]}` : names[0] || "";
  return (
    <div style={{ padding: "12px 16px 0", maxWidth: 960, margin: "0 auto" }}>
      <div role="status" style={{ background: "#FCE8E8", color: "#8E2626", borderRadius: 14, padding: "14px 16px", fontSize: 14, lineHeight: 1.5 }}>
        <strong style={{ display: "block", marginBottom: 4 }}>{fr ? "Accès au Hub limité" : "Hub access limited"}</strong>
        {fr
          ? `L'accès au Hub est limité pour ${list} tant que les frais de scolarité sont en retard. Vous pouvez toujours consulter vos frais, imprimer vos reçus et écrire à l'école. L'accès complet est rétabli dès que le paiement est enregistré.`
          : `Hub access is limited for ${list} while school fees are overdue. You can still view your fees, print your receipts and message the school. Full access returns as soon as the payment is recorded.`}
        {canSeeFees && (
          <div style={{ marginTop: 10 }}>
            <button className="bsf-btn" onClick={onFees} style={{ minHeight: 40 }}>{fr ? "Voir mes frais de scolarité" : "View my school fees"}</button>
          </div>
        )}
      </div>
    </div>
  );
}

// Three steps shown above the report cards (staff screen, English only).
function ReportCardSteps() {
  const steps = [
    ["Grades", "Make sure every mark for the term is in Assessment (Gradebook, Levels or Early years), plus ATL · SEL · Life skills."],
    ["Drafts", "Pick your class and the term, then tap \u201cMake drafts\u201d or \u201cRefresh drafts from the Gradebook\u201d so the latest marks are pulled in."],
    ["Comments", "Tap each child's name and write your homeroom comment. It is saved on the report card. Ms Myriam reviews and publishes."]
  ];
  return (
    <section style={{ background: "#fff", border: "1px solid #E6E1DC", borderRadius: 14, padding: "14px 16px", marginBottom: 14 }}>
      <p style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 700 }}>How to complete your report cards</p>
      <ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6, fontSize: 14, lineHeight: 1.5 }}>
        {steps.map(([title, text]) => <li key={title}><strong>{title}.</strong> {text}</li>)}
      </ol>
      <button className="bsf-btn" style={{ marginTop: 12, minHeight: 40 }}
        onClick={() => window.dispatchEvent(new CustomEvent("bs-goto-tab", { detail: "assessment" }))}>
        Go to Assessment to enter grades
      </button>
    </section>
  );
}
