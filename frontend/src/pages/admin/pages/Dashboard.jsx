import React, { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import BirthdayBanner from '../../../components/BirthdayBanner.jsx'
import SuggestionBox from '../../../components/SuggestionBox.jsx'
import { useToast, useAuth, api } from '../../../context/ctx.jsx'
import Modal from '../../../components/ui/Modal.jsx'
import { TOKENS } from './shared/tokens.js'
import { ModuleIcon } from './shared/ui.jsx'
import { MODULES } from './shared/modulesMeta.js'
import { DashboardModule, AnalyticsModule } from './modules/HomeModules.jsx'
import UsersModule, { UserFormFields } from './modules/UsersModule.jsx'
import TeachersModule from './modules/TeachersModule.jsx'
import DocumentsModule from './modules/DocumentsModule.jsx'
import { QAOverviewModule, TeamProfilesModule, TDPModule, AccreditationsModule } from './modules/QAModules.jsx'
import StaffFile from '../../../components/StaffFile.jsx'
import AdmissionDocsModule from './modules/AdmissionDocsModule.jsx'
import MyProfileModule, { Avatar as ProfileAvatar } from './modules/MyProfileModule.jsx'
import MyPayslipsModule from './modules/MyPayslipsModule.jsx'
import FrontDeskModule from './modules/FrontDeskModule.jsx'
import CareersModule from './modules/CareersModule.jsx'
import IbModule from './modules/IbModule.jsx'
import SchoolReviewsModule from './modules/SchoolReviewsModule.jsx'
import PartnershipsModule from './modules/PartnershipsModule.jsx'
import AssessmentModule from './modules/AssessmentModule.jsx'
import CRMModule, { SalesPerformanceModule } from './modules/CRMModule.jsx'
import { DOSAnalyticsModule, DOSExamsModule, DOSHomeworkModule, DOSAttendanceModule, DOSTimetableModule, DOSBreakModule } from './modules/DOSModules.jsx'
import ReportsModule from './modules/ReportsModule.jsx'
import CommunicationModule from './modules/CommunicationModule.jsx'
import StudentsManagementModule from './modules/AllocationsModule.jsx'
import QuestionBankModule from './modules/QuestionBankModule.jsx'
import { COOReportOverviewModule, TeacherRatingsModule } from './modules/RatingsModule.jsx'
import PayrollModule from './modules/PayrollModule.jsx'
import StudentSessionsModule from './modules/StudentSessionsModule.jsx'
import UsersLogsModule from './modules/UsersLogsModule.jsx'
import SupportModule from './modules/SupportModule.jsx'
import MessagesOversightModule from './modules/MessagesOversightModule.jsx'
import InventoryModule from './modules/InventoryModule.jsx'
import NotificationsBell from '../../../components/NotificationsBell.jsx'
import CurriculumModule from './modules/CurriculumModule.jsx'
import BillingModule, { FeeCollectionModule } from './modules/BillingModule.jsx'
import CommunityModule from './modules/CommunityModule.jsx'
import LiveClassesModule from './modules/LiveClassesModule.jsx'
import LiveNowStrip from './modules/LiveNowStrip.jsx'
import MasteryModule from './modules/MasteryModule.jsx'
import DOSPerformanceModule from './modules/DOSPerformanceModule.jsx'
import CentreRegisterModule from './modules/CentreRegisterModule.jsx'
import MarksEntryModule from './modules/MarksEntryModule.jsx'
import AcademicOversightModule from './modules/AcademicOversightModule.jsx'
import TeacherRegisterModule from './modules/TeacherRegisterModule.jsx'
import Hub from './shared/Hub.jsx'
import CommandModule from './modules/CommandModule.jsx'
import ClubsModule from './modules/ClubsModule.jsx'
import AnnouncementsModule from './modules/AnnouncementsModule.jsx'
import StudioModule from './modules/StudioModule.jsx'
import LeadsModule from './modules/LeadsModule.jsx'
import DownloadsModule from './modules/DownloadsModule.jsx'
import SettingsModule from './modules/SettingsModule.jsx'
import { LeaveModule, ProgrammesModule, GroupRoomsModule, WebsiteModule, MshauriModule, SuggestionsModule } from './modules/MiscModules.jsx'

// ═══════════════════════════════════════════════════════════
// SMARTIOUS ADMIN DASHBOARD — PREMIUM REDESIGN
// ═══════════════════════════════════════════════════════════
// Design language: Apple Numbers / Calendar — warm, refined, generous whitespace
// Brand: Crimson #7D1025, Gold #C9A030, Cream #FBFAF5
// Module accent colors layered on top of brand
// Illustrated SVG icons for each module category
// Hybrid navigation: top nav + collapsible left rail + tile grid landings


const DEFAULT_USER_FORM = {
  firstName: '', lastName: '', email: '', phone: '', role: 'student',
  programme: 'Homeschool', deliveryMode: 'Virtual',
  curriculum: '', grade: '', plan: 'Basic',
  subjects: [], teachingSpecialties: [],
  bio: '', linkedStudents: [],
  _id: null,
}

const resetForm = () => ({ ...DEFAULT_USER_FORM })

// ─────────────────────────────────────────────────────────────────────
// THE single source of navigation truth. The sidebar renders from it
// and every dashboard guard derives its allowed pages from it, so a
// module shown is always a module that opens. (Two hand maintained
// copies of this list drifted once - modules appeared in the sidebar
// that the guard bounced back to the dashboard. Never again.)
// ─────────────────────────────────────────────────────────────────────
const NAV_SECTIONS = {
  admin: [
    { label: 'Overview',    items: ['command', 'dashboard', 'analytics'] },
    { label: 'People',      items: ['users', 'admissiondocs', 'teachers', 'careers', 'allocations', 'sessions', 'communication', 'support', 'dmoversight', 'community', 'announcements', 'teacherratings', 'schoolreviews'] },
    { label: 'Reports',     items: ['reports', 'dosanalytics'] },
    { label: 'Operations',  items: ['frontdesk', 'assessment', 'partnerships', 'documents', 'payroll', 'leave', 'programmes', 'inventory'] },
    { label: 'Teaching',    items: ['liveclasses', 'clubs', 'grouprooms', 'curriculum', 'oversight', 'dosattend', 'exams', 'ib', 'virtuallab'] },
    { label: 'Question Bank', items: ['questionbank'] },
    { label: 'Quality',     items: ['qaoverview', 'teacherprofiles', 'tdp', 'accreditations'] },
    { label: 'Marketing',   items: ['leads', 'downloads', 'studio'] },
    { label: 'System',      items: ['userlogs', 'billing', 'website', 'settings', 'ai', 'suggestions'] },
    { label: 'Me',          items: ['myprofile', 'mypayslips', 'mystafffile'] },
  ],
  accountant: [
    { label: 'Overview',    items: ['dashboard', 'analytics'] },
    { label: 'Fee Management', items: ['feecollection', 'billing', 'documents', 'sessions'] },
    { label: 'Finance',     items: ['payroll', 'inventory'] },
    { label: 'System',      items: ['settings'] },
    { label: 'Me',          items: ['myprofile', 'mypayslips', 'mystafffile'] },
  ],
  sales: [
    { label: 'Overview',    items: ['dashboard', 'salesperf'] },
    { label: 'CRM',         items: ['crm', 'leads', 'downloads'] },
    { label: 'Billing',     items: ['billing'] },
    { label: 'Admissions',  items: ['assessment', 'frontdesk', 'communication'] },
    { label: 'Content',     items: ['documents'] },
    { label: 'System',      items: ['settings'] },
    { label: 'Me',          items: ['myprofile', 'mypayslips', 'mystafffile'] },
  ],
  qa: [
    { label: 'Overview',  items: ['dashboard'] },
    { label: 'Our School', items: ['teacherprofiles', 'careers', 'tdp', 'accreditations', 'partnerships'] },
    { label: 'Academics', items: ['curriculum', 'questionbank', 'exams', 'ib'] },
    { label: 'Quality & Reports', items: ['reports', 'dosanalytics', 'dosattend'] },
    { label: 'Me',          items: ['myprofile', 'mypayslips', 'mystafffile'] },
  ],
  // Dean & Operations: one merged role. The Dean of Studies and the
  // Operations Manager accounts share this portal and its access.
  ops_manager: [
    // Overview is the Command page: KPIs that open their reports.
    { label: 'Overview',    items: ['dashboard'] },
    { label: 'Academics',   items: ['oversight', 'dosattend', 'liveclasses', 'clubs', 'exams', 'ib', 'doshomework', 'dostimetable', 'questionbank', 'virtuallab'] },
    { label: 'Students',    items: ['admissiondocs', 'sessions'] },
    { label: 'People',      items: ['users', 'teachers', 'careers', 'allocations', 'communication', 'teacherratings', 'schoolreviews'] },
    { label: 'Support',     items: ['support', 'dmoversight'] },
    // CRM, Front Desk and Group Rooms stay out of Operations per policy.
    // Invoices and receipts (Documents) are Finance's, not Dean & Operations'.
    { label: 'Operations',  items: ['partnerships', 'leave', 'programmes', 'inventory'] },
    { label: 'Reports',     items: ['reports', 'dosanalytics'] },
    { label: 'System',      items: ['userlogs', 'settings', 'ai'] },
    { label: 'Me',          items: ['myprofile', 'mypayslips', 'mystafffile'] },
  ],
}

NAV_SECTIONS.dos = NAV_SECTIONS.ops_manager

// Merged modules: an old menu key opens its hub on the right tab, so links
// and bookmarks to the separate pages keep working.
const HUB_ALIAS = {
  dosperformance: ['dosanalytics', 'evidence'], mastery: ['dosanalytics', 'mastery'],
  centreregister: ['dosattend', 'centre'], dosbreaks: ['dosattend', 'breaks'],
  marksentry: ['oversight', 'marks'], cooreports: ['reports', 'weekly'],
  command: ['dashboard'], analytics: ['dashboard'], checkin: ['dosattend', 'teachers'],
}
function resolvePage(page, allowed) {
  if (allowed.includes(page)) return [page, null]
  const a = HUB_ALIAS[page]
  return a && allowed.includes(a[0]) ? a : [page, null]
}

// Sections for a signed-in person: their role's menu, plus Quality when
// their account also holds Quality Assurance (additionalRoles).
const QUALITY_SECTION = { label: 'Quality', items: ['qaoverview', 'teacherprofiles', 'tdp', 'accreditations'] }
// An account that also teaches (additionalRoles 'teacher', e.g. an
// accountant) gets a Teaching section that opens the teacher portal.
const TEACHING_SECTION = { label: 'Teaching', items: ['teaching'] }
function navFor(role, user) {
  let base = NAV_SECTIONS[role] || NAV_SECTIONS.admin
  const extra = (user?.additionalRoles || [])
  const add = (sec) => { const i = base.findIndex(x => x.label === 'Me'); base = i < 0 ? [...base, sec] : [...base.slice(0, i), sec, ...base.slice(i)] }
  if (extra.includes('qa') && !base.some(sec => sec.items.includes('teacherprofiles'))) add(QUALITY_SECTION)
  if (extra.includes('teacher') && role !== 'teacher') add(TEACHING_SECTION)
  return base
}

function PNavigation({ page, setPage, adminFirst, onLogout, forcedRole }) {
  const [railOpen, setRailOpen] = useState(true)
  const auth = useAuth()

  // Group modules into nav sections
  // Role-based module access — each role sees only its permitted modules
  const role = forcedRole || auth?.user?.role || 'admin'

  // Portal identity per role — shown in the top nav bar
  const PORTAL_META = {
    admin:       { label: 'Admin Portal',      color: TOKENS.crimson },
    accountant:  { label: 'Accounts Portal',   color: TOKENS.accentEmerald },
    dos:         { label: 'Dean & Operations', color: TOKENS.accentNavy },
    sales:       { label: 'Sales Portal',      color: TOKENS.accentNavy },
    ops_manager: { label: 'Dean & Operations', color: TOKENS.accentNavy },
    qa:          { label: 'QA Portal',         color: TOKENS.gold },
  }
  const portalMeta = PORTAL_META[role] || PORTAL_META.admin

  const SECTIONS = navFor(role, auth?.user)

  // Guard: if the current page is not in this role's allowed modules, fall back to dashboard
  const allowedPages = navFor(role, auth?.user).flatMap(s => s.items)
  const shownPage = resolvePage(page, allowedPages)[0]
  const safePage = allowedPages.includes(shownPage) ? shownPage : 'dashboard'
  const currentMod = MODULES[safePage] || MODULES.dashboard

  return (
    <>
      {/* TOP NAV BAR */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 50,
        background: 'rgba(255, 255, 255, 0.85)',
        backdropFilter: 'saturate(180%) blur(20px)',
        WebkitBackdropFilter: 'saturate(180%) blur(20px)',
        borderBottom: '1px solid ' + TOKENS.s100,
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 16,
          padding: '12px 28px', maxWidth: 1600, margin: '0 auto',
        }}>
          {/* Sidebar toggle */}
          <button onClick={() => setRailOpen(v => !v)} style={{
            background: 'transparent', border: 'none', cursor: 'pointer',
            padding: 8, borderRadius: 8, color: TOKENS.s700,
            display: 'flex', alignItems: 'center',
          }} title={railOpen ? 'Collapse sidebar' : 'Expand sidebar'}>
            <svg width="22" height="22" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6"/>
              <line x1="3" y1="12" x2="21" y2="12"/>
              <line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>

          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 32, height: 32, borderRadius: 10,
              background: 'linear-gradient(135deg, ' + TOKENS.crimson + ' 0%, ' + TOKENS.crimsonDeep + ' 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 2px 8px ' + TOKENS.crimson + '40',
            }}>
              <span style={{ color: TOKENS.goldLight, fontSize: 16, fontWeight: 800, fontFamily: "'Source Serif 4',Georgia,serif" }}>S</span>
            </div>
            <div style={{
              fontFamily: "'Source Serif 4',Georgia,serif",
              fontSize: 20, fontWeight: 600, color: TOKENS.s900,
              letterSpacing: '-.01em',
            }}>
              Smart<em style={{ color: TOKENS.gold, fontStyle: 'italic', fontWeight: 500 }}>ious</em>
            </div>
          </div>

          {/* Current module breadcrumb */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '6px 14px', borderRadius: 99,
            background: currentMod.accent + '10',
            border: '1px solid ' + currentMod.accent + '20',
          }}>
            <ModuleIcon kind={currentMod.icon} size={20} accent={currentMod.accent}/>
            <span style={{ fontSize: 13, fontWeight: 600, color: currentMod.accent }}>
              {currentMod.label}
            </span>
          </div>

          {/* Spacer */}
          <div style={{ flex: 1 }}/>

          {/* Right: admin info + logout */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button onClick={() => setPage('myprofile')} title="My profile"
              style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: 'inherit' }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: TOKENS.s900 }}>{adminFirst}</div>
              <div style={{ fontSize: 10, color: TOKENS.s500, letterSpacing: '.06em', textTransform: 'uppercase' }}>
                {{
                  admin:       'Principal',
                  dos:         (auth?.user?.additionalRoles || []).includes('qa') ? 'Dean & Quality Assurance' : 'Dean & Operations',
                  accountant:  'Accountant',
                  sales:       'Sales & Front Desk',
                  ops_manager: (auth?.user?.additionalRoles || []).includes('qa') ? 'Dean & Quality Assurance' : 'Dean & Operations',
                  qa:          'Quality Assurance',
                }[role] || 'Principal'}
              </div>
            </div>
            <ProfileAvatar user={auth?.user} size={34} />
            </button>
            <NotificationsBell onNavigate={(mod) => { const map = { support: 'support', userlogs: 'userlogs' }; if (map[mod]) setPage(map[mod]) }} />
            <button onClick={onLogout} title="Sign out" style={{
              width: 36, height: 36, borderRadius: 10,
              background: TOKENS.s50, border: '1px solid ' + TOKENS.s200,
              cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: TOKENS.s700,
            }}>
              <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
                <polyline points="16 17 21 12 16 7"/>
                <line x1="21" y1="12" x2="9" y2="12"/>
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* SIDE RAIL */}
      <div style={{
        position: 'fixed', top: 60, left: 0, bottom: 0,
        width: railOpen ? 240 : 0,
        background: TOKENS.cream,
        borderRight: railOpen ? '1px solid ' + TOKENS.s100 : 'none',
        overflow: 'hidden',
        transition: 'width 0.25s cubic-bezier(.4,0,.2,1)',
        zIndex: 40,
      }}>
        <div style={{ width: 240, padding: '20px 12px', overflowY: 'auto', height: '100%' }}>
          {SECTIONS.map(section => (
            <div key={section.label} style={{ marginBottom: 18 }}>
              <div style={{
                fontSize: 10, fontWeight: 800, letterSpacing: '.14em',
                textTransform: 'uppercase', color: TOKENS.s400,
                padding: '0 12px', marginBottom: 8,
              }}>{section.label}</div>
              {section.items.map(modKey => {
                const mod = MODULES[modKey]
                const active = page === modKey
                return (
                  <button
                    key={modKey}
                    onClick={() => setPage(modKey)}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', gap: 10,
                      padding: '8px 12px', borderRadius: 10,
                      background: active ? TOKENS.white : 'transparent',
                      border: 'none', cursor: 'pointer',
                      color: active ? mod.accent : TOKENS.s700,
                      fontWeight: active ? 700 : 500, fontSize: 13.5,
                      textAlign: 'left', marginBottom: 2,
                      boxShadow: active ? '0 1px 3px rgba(0,0,0,.04), 0 0 0 1px ' + mod.accent + '20' : 'none',
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={e => { if (!active) e.currentTarget.style.background = 'rgba(255,255,255,.6)' }}
                    onMouseLeave={e => { if (!active) e.currentTarget.style.background = 'transparent' }}
                  >
                    <ModuleIcon kind={mod.icon} size={22} accent={active ? mod.accent : TOKENS.s500}/>
                    <span>{mod.label}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

export default function AdminDashboard({ page, setPage, userStats, pendingAllocations, refreshKey, onUserSaved, forcedRole = undefined }) {
  const toast = useToast()
  const auth = useAuth()
  // Back in their own portal: requests go as their own role again.
  useEffect(() => { try { sessionStorage.removeItem('smartious.actAs') } catch (e) { /* private mode */ } }, [])

  const [userModal, setUserModal] = useState(false)
  const [userForm, setUserForm] = useState(resetForm())
  const [credentialsOverlay, setCredentialsOverlay] = useState(null)

  const openAddUser = (defaultRole = 'student') => {
    setUserForm({ ...resetForm(), role: defaultRole })
    setUserModal(true)
  }

  const closeUserModal = () => {
    setUserModal(false)
    setUserForm(resetForm())
  }

  const saveUser = async () => {
    if (!userForm.firstName.trim() || !userForm.lastName.trim() || !userForm.email.trim()) {
      toast.error('First name, last name, and email are required')
      return
    }
    if (!/\S+@\S+\.\S+/.test(userForm.email)) {
      toast.error('Please enter a valid email address')
      return
    }

    try {
      const payload = {
        firstName: userForm.firstName.trim(),
        lastName: userForm.lastName.trim(),
        email: userForm.email.trim().toLowerCase(),
        phone: userForm.phone || '',
        role: userForm.role,
        isActive: true,
      }

      if (userForm.role === 'student') {
        const ACADEMIC = ['Homeschool', 'Tuition', 'IUFP']
        payload.programme = userForm.programme || 'Homeschool'
        payload.deliveryMode = userForm.deliveryMode || 'Virtual'
        // Advisory programmes (Study Abroad, Pre-University) carry no
        // curriculum / subjects — only academic programmes do.
        const isAcademic = ACADEMIC.includes(payload.programme)
        payload.curriculum = isAcademic ? (userForm.curriculum || null) : null
        payload.gradeLevel = isAcademic ? (userForm.grade || null) : null
        payload.plan = userForm.plan || 'Basic'
        payload.subjects = isAcademic ? (userForm.subjects || []) : []
        payload.dateOfBirth = userForm.dateOfBirth || null
        payload.homeAddress = userForm.homeAddress || ''
        payload.medicalNotes = userForm.medicalNotes || ''
        payload.avatar = userForm.avatar || ''
      } else if (userForm.role === 'teacher') {
        payload.curriculum = Array.isArray(userForm.curriculum) ? userForm.curriculum.filter(Boolean) : (userForm.curriculum ? [userForm.curriculum] : [])
        // subjects must be plain strings — backend Teacher record stores them as strings
        const rawSubjects = userForm.subjects || []
        payload.subjects = rawSubjects.filter(s => typeof s === 'string' && s.trim())
        // Don't send teachingSpecialties — not needed, backend handles it
        payload.plan = 'Staff'
        payload.bio = userForm.bio || ''
        payload.qualifications = userForm.qualifications || []
        payload.certifications = userForm.certifications || []
        payload.specializations = userForm.specializations || []
        payload.yearsOfExperience = userForm.yearsOfExperience || 0
        payload.avatar = userForm.avatar || ''
      } else if (userForm.role === 'parent') {
        payload.bio = userForm.bio || ''
        payload.linkedStudents = userForm.linkedStudents || []
        payload.plan = 'Basic'
        payload.avatar = userForm.avatar || ''
      } else if (['admin','accountant','sales','ops_manager','dos'].includes(userForm.role)) {
        payload.plan = 'Staff'
      }

      if (userForm._id) {
        await api.patch('/users/' + userForm._id, payload)
        toast.ok(userForm.firstName + ' updated')
      } else {
        const res = await api.post('/users', payload)
        if (res.data.credentials) {
          setCredentialsOverlay(res.data.credentials)
        }
        toast.ok(userForm.firstName + ' created successfully')
      }

      closeUserModal()
      if (onUserSaved) onUserSaved()
    } catch (e) {
      const msg = e.response?.data?.message || e.message || 'Could not save user'
      toast.error('Save failed: ' + msg)
    }
  }

  const adminFirst = auth?.user?.firstName || 'Alfred'

  // Role-based page access — mirrors the logic inside PNavigation
  // (an admin viewing a sub-portal gets that portal's pages)
  const role = forcedRole || auth?.user?.role || 'admin'
  const allowedPages = navFor(role, auth?.user).flatMap(sec => sec.items).concat('dashboard')
  const [shownPage, hubTab] = resolvePage(page, allowedPages)
  const safePage = allowedPages.includes(shownPage) ? shownPage : 'dashboard'
  const deanPortal = forcedRole === 'dos' || forcedRole === 'ops_manager'

  return (
    <div style={{
      background: TOKENS.s50, minHeight: '100vh',
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, 'DM Sans',system-ui,sans-serif",
      color: TOKENS.s900,
    }}>
      <PNavigation page={page} setPage={setPage} adminFirst={adminFirst} forcedRole={forcedRole} onLogout={() => { localStorage.removeItem('sm_token'); localStorage.removeItem('sm_user'); window.location.href = '/login' }}/>

      <div style={{
        marginLeft: 240,
        padding: '40px 48px',
        maxWidth: 1400,
        transition: 'margin-left 0.25s',
      }}>
        <BirthdayBanner />
        <SuggestionBox />
        {safePage === 'dashboard'   && forcedRole === 'qa' && <QAOverviewModule toast={toast} setPage={setPage} />}
        {safePage === 'dashboard'   && (deanPortal || !forcedRole) && <LiveNowStrip title="Live classes now" />}
        {safePage === 'dashboard'   && deanPortal && <CommandModule toast={toast} role={forcedRole} />}
        {safePage === 'dashboard'   && forcedRole && forcedRole !== 'qa' && !deanPortal && <RoleOverview role={forcedRole} setPage={setPage} userStats={userStats} pendingAllocations={pendingAllocations} auth={auth} />}
        {safePage === 'qaoverview'  && <QAOverviewModule toast={toast} setPage={setPage} />}
        {safePage === 'dashboard'   && !forcedRole && <DashboardModule  setPage={setPage} userStats={userStats} pendingAllocations={pendingAllocations} refreshKey={refreshKey} auth={auth} toast={toast} openAddUser={openAddUser} adminFirst={adminFirst} />}
        {safePage === 'analytics'   && <AnalyticsModule  setPage={setPage} refreshKey={refreshKey} toast={toast} />}
        {safePage === 'users'       && <UsersModule      refreshKey={refreshKey} toast={toast} setUserForm={setUserForm} setUserModal={setUserModal} openAddUser={openAddUser} />}
        {safePage === 'teachers'    && <TeachersModule   refreshKey={refreshKey} toast={toast} openAddUser={openAddUser} />}
        {safePage === 'allocations' && <StudentsManagementModule refreshKey={refreshKey} toast={toast} />}
        {safePage === 'communication' && <CommunicationModule refreshKey={refreshKey} toast={toast} />}
        {safePage === 'community' && <CommunityModule refreshKey={refreshKey} toast={toast} />}
        {safePage === 'liveclasses' && <LiveClassesModule toast={toast} />}
        {safePage === 'command' && <CommandModule toast={toast} role={role} />}
        {safePage === 'clubs' && <ClubsModule toast={toast} />}
        {safePage === 'announcements' && <AnnouncementsModule toast={toast} />}
        {safePage === 'frontdesk' && <FrontDeskModule refreshKey={refreshKey} toast={toast} />}
        {safePage === 'careers' && <CareersModule toast={toast} />}
        {safePage === 'ib' && <IbModule toast={toast} />}
        {safePage === 'schoolreviews' && <SchoolReviewsModule toast={toast} />}
        {safePage === 'partnerships' && <PartnershipsModule toast={toast} />}
        {safePage === 'leads' && <LeadsModule toast={toast} />}
        {safePage === 'downloads' && <DownloadsModule toast={toast} />}
        {safePage === 'teaching' && <TeachingLauncher />}
        {safePage === 'documents' && <DocumentsModule toast={toast} />}
        {safePage === 'teacherprofiles' && <TeamProfilesModule toast={toast} />}
        {safePage === 'mystafffile' && <StaffFile toast={toast} showTeaching={false} />}
        {safePage === 'mypayslips' && <MyPayslipsModule toast={toast} />}
        {safePage === 'admissiondocs' && <AdmissionDocsModule toast={toast} />}
        {safePage === 'virtuallab' && <VirtualLabLauncher />}
        {safePage === 'myprofile' && <MyProfileModule toast={toast} setPage={setPage} />}
        {safePage === 'tdp' && <TDPModule toast={toast} />}
        {safePage === 'accreditations' && <AccreditationsModule toast={toast} />}
        {safePage === 'assessment' && <AssessmentModule refreshKey={refreshKey} toast={toast} />}
        {safePage === 'crm' && <CRMModule toast={toast} refreshKey={refreshKey}/>}
        {safePage === 'salesperf' && <SalesPerformanceModule toast={toast} refreshKey={refreshKey}/>}
        {safePage === 'reports'      && <Hub tab={hubTab} tabs={[
          ['term', 'Term reports', <ReportsModule toast={toast} refreshKey={refreshKey}/>],
          ['weekly', 'Weekly reports issued', <COOReportOverviewModule refreshKey={refreshKey} toast={toast}/>],
        ]} />}
        {safePage === 'dosanalytics'  && <Hub tab={hubTab} tabs={[
          ['analytics', 'Analytics', <DOSAnalyticsModule toast={toast} refreshKey={refreshKey}/>],
          ['evidence', 'By grade & teacher', <DOSPerformanceModule toast={toast} />],
          ['mastery', 'Mastery & early warning', <MasteryModule toast={toast} refreshKey={refreshKey} />],
        ]} />}
        {safePage === 'exams'         && <DOSExamsModule toast={toast} refreshKey={refreshKey}/>}
        {safePage === 'doshomework'   && <DOSHomeworkModule toast={toast} refreshKey={refreshKey}/>}
        {safePage === 'dosattend'     && <Hub tab={hubTab} tabs={[
          ['overview', 'Students', <DOSAttendanceModule toast={toast} refreshKey={refreshKey}/>],
          ['teachers', 'Teachers', <TeacherRegisterModule toast={toast} />],
          ['centre', 'Centre register', <CentreRegisterModule toast={toast} />],
          ['breaks', 'Breaks', <DOSBreakModule toast={toast} refreshKey={refreshKey}/>],
        ]} />}
        {safePage === 'oversight'     && <Hub tab={hubTab} tabs={[
          ['records', 'Student records', <AcademicOversightModule toast={toast} />],
          ['marks', 'Marks entry', <MarksEntryModule toast={toast} />],
        ]} />}
        {safePage === 'dostimetable'  && <DOSTimetableModule toast={toast} refreshKey={refreshKey}/>}
        {safePage === 'payroll'        && <PayrollModule         refreshKey={refreshKey} toast={toast}/>}
        {safePage === 'sessions'    && <StudentSessionsModule toast={toast} refreshKey={refreshKey} />}
        {safePage === 'suggestions' && <SuggestionsModule toast={toast} refreshKey={refreshKey} />}
        {safePage === 'questionbank'   && <QuestionBankModule   refreshKey={refreshKey} toast={toast}/>}
        {safePage === 'teacherratings'&& <TeacherRatingsModule    refreshKey={refreshKey} toast={toast}/>}
        {safePage === 'leave'       && <LeaveModule      refreshKey={refreshKey} toast={toast} />}
        {safePage === 'programmes'  && <ProgrammesModule refreshKey={refreshKey} toast={toast} showFees={role === 'admin' || role === 'accountant'} />}
        {safePage === 'grouprooms'  && <GroupRoomsModule refreshKey={refreshKey} toast={toast} />}
        {safePage === 'curriculum'  && <CurriculumModule refreshKey={refreshKey} toast={toast} />}
        {safePage === 'billing'        && <BillingModule       refreshKey={refreshKey} toast={toast}/>}
        {safePage === 'studio'         && <StudioModule        toast={toast}/>}
        {safePage === 'feecollection' && <FeeCollectionModule refreshKey={refreshKey} toast={toast}/>}
        {safePage === 'website'     && <WebsiteModule    refreshKey={refreshKey} toast={toast} />}
        {safePage === 'settings'    && <SettingsModule   refreshKey={refreshKey} toast={toast} />}
        {safePage === 'userlogs' && <UsersLogsModule toast={toast} />}
        {safePage === 'support' && <SupportModule toast={toast} />}
        {safePage === 'dmoversight' && <MessagesOversightModule toast={toast} />}
        {safePage === 'inventory' && <InventoryModule toast={toast} />}
        {safePage === 'ai'          && <MshauriModule    refreshKey={refreshKey} toast={toast} />}
      </div>

      {userModal && (
        <Modal
          open={userModal}
          onClose={closeUserModal}
          title={userForm._id ? 'Edit User' : 'Add New User'}
          size="lg"
          footer={
            <>
              <button className="btn btn-s" onClick={closeUserModal}>Cancel</button>
              <button className="btn btn-p" onClick={saveUser}>
                {userForm._id ? 'Update User' : 'Create User'}
              </button>
            </>
          }
        >
          <UserFormFields userForm={userForm} setUserForm={setUserForm} toast={toast} />
        </Modal>
      )}

      {credentialsOverlay && (
        <Modal
          open={!!credentialsOverlay}
          onClose={() => setCredentialsOverlay(null)}
          title="User Created — Login Credentials"
          size="md"
          footer={<button className="btn btn-p" onClick={() => setCredentialsOverlay(null)}>Done</button>}
        >
          <div style={{ padding: '4px 0' }}>
            <div style={{ background: TOKENS.goldPale, border: '1px solid ' + TOKENS.gold, padding: 14, borderRadius: 10, marginBottom: 14, fontSize: 13, color: TOKENS.s700, lineHeight: 1.6 }}>
              <strong>Important:</strong> Share these credentials. The user must change their password on first login. A welcome email has been sent automatically.
            </div>
            <div className="fg">
              <label className="fl">Email</label>
              <input className="fi mono" readOnly value={credentialsOverlay.email || ''} />
            </div>
            <div className="fg">
              <label className="fl">Temporary Password</label>
              <input className="fi mono" readOnly value={credentialsOverlay.tempPassword || credentialsOverlay.password || ''} />
            </div>
            <button
              className="btn btn-g btn-sm"
              onClick={() => {
                const pw = credentialsOverlay.tempPassword || credentialsOverlay.password || ''
                navigator.clipboard?.writeText('Email: ' + credentialsOverlay.email + '\nPassword: ' + pw)
                toast.ok('Copied to clipboard')
              }}
            >Copy Both</button>
          </div>
        </Modal>
      )}
    </div>
  )
}

// ── Role-specific overview dashboards for sub-admin portals ──
function RoleOverview({ role, setPage, userStats, pendingAllocations, auth }) {
  const META = {
    accountant: { title: 'Finance Overview', sub: 'Fees, billing and payroll at a glance.',
      tiles: [['feecollection','Fee Collection','Chase due and overdue fees'],['billing','Billing','Invoices, payments and revenue'],['sessions','Student Sessions','Fee holds and account pauses'],['payroll','Payroll','Staff salaries and payslips']] },
    sales: { title: 'Sales Overview', sub: 'Your pipeline from first enquiry to enrolment.',
      tiles: [['crm','CRM','Work your enquiry pipeline'],['assessment','Assessments','Move requests to paid and accepted'],['frontdesk','Front Desk','New leads and walk-ins'],['salesperf','My Performance','Your conversions and commissions']] },
    dos: { title: 'Academics Overview', sub: 'Teaching quality, assessment and student progress.',
      tiles: [['dosanalytics','Performance Analytics','School-wide academic trends'],['exams','Exams','Set and track assessments'],['sessions','Student Sessions','Holidays, breaks and report-backs'],['reports','Reports','Generate and publish term reports']] },
    ops_manager: { title: 'Operations Overview', sub: 'People, allocations and day-to-day running.',
      tiles: [['users','Users','Manage students, parents and staff'],['allocations','Manage Students','Match students with teachers'],['sessions','Student Sessions','Pause and restore student accounts'],['leave','Leave','Approve staff leave requests']] },
  }
  const meta = META[role] || META.ops_manager
  const kpis = [
    ['Students', userStats?.students ?? userStats?.byRole?.student ?? '—'],
    ['Teachers', userStats?.teachers ?? userStats?.byRole?.teacher ?? '—'],
    ['Parents', userStats?.parents ?? userStats?.byRole?.parent ?? '—'],
    ['Pending allocations', pendingAllocations ?? '—'],
  ]
  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: '"Source Serif 4",Georgia,serif', fontSize: 26, fontWeight: 700, color: TOKENS.ink || '#080C14' }}>{meta.title}</div>
        <div style={{ fontSize: 13.5, color: '#6B7280', marginTop: 4 }}>Welcome back, {auth?.user?.firstName || ''}. {meta.sub}</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12, marginBottom: 22 }}>
        {kpis.map(([l, v]) => (
          <div key={l} style={{ background: '#fff', border: '1px solid ' + TOKENS.line, borderRadius: 12, padding: '14px 18px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '.06em' }}>{l}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: TOKENS.crimson, marginTop: 4 }}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11, fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '.08em', marginBottom: 10 }}>Quick actions</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 14 }}>
        {meta.tiles.map(([id, label, desc]) => (
          <button key={id} onClick={() => setPage(id)}
            style={{ textAlign: 'left', background: '#fff', border: '1px solid ' + TOKENS.line, borderRadius: 14, padding: '18px 20px', cursor: 'pointer' }}>
            <div style={{ width: 34, height: 4, background: TOKENS.gold, borderRadius: 2, marginBottom: 12 }} />
            <div style={{ fontWeight: 800, fontSize: 15, color: TOKENS.ink || '#080C14' }}>{label}</div>
            <div style={{ fontSize: 12, color: '#6B7280', marginTop: 4, lineHeight: 1.5 }}>{desc}</div>
          </button>
        ))}
      </div>
    </div>
  )
}

// The Virtual Science Laboratory is its own app at /lab.
// Teaching: for a staff account that also teaches. Picks a teacher module
// and opens the teacher portal on it, in teaching mode (TeacherPortal.jsx).
const TEACHER_MODULES = [
  ['dashboard', 'Teaching dashboard', 'Today\'s classes, homework to mark and alerts'],
  ['myclasses', 'My Classes & timetable', 'Your weekly timetable, start and join live classes'],
  ['students', 'My Students', 'The students you teach, their progress and parents'],
  ['attendance', 'Attendance', 'Class registers'],
  ['managesubject', 'Manage My Subject', 'Lessons, notes and videos for your subject'],
  ['lessonplayer', 'Lesson Player', 'Your lessons as students see them'],
  ['library', 'Library', 'Coursebooks and past papers'],
  ['marking', 'Homework', 'Set and mark homework'],
  ['exambuilder', 'Exams', 'Build and mark exams'],
  ['questionbank', 'Question Bank', 'Questions for exams and practice'],
  ['reports', 'Weekly Reports', 'Weekly reports to parents'],
  ['communication', 'Messages', 'Messages with students and parents'],
]
function TeachingLauncher() {
  const nav = useNavigate()
  const [pick, setPick] = useState('dashboard')
  const open = (p) => { try { sessionStorage.setItem('smartious.actAs', 'teacher') } catch (e) { /* private mode */ } nav('/teacher?page=' + p) }
  const card = { textAlign: 'left', padding: 16, borderRadius: 12, border: '1px solid ' + TOKENS.s200, background: '#fff', color: TOKENS.s900, cursor: 'pointer' }
  return (
    <div>
      <h2 style={{ fontSize: 22, margin: '0 0 6px' }}>Teaching</h2>
      <p style={{ color: TOKENS.s500, margin: '0 0 16px', maxWidth: 680 }}>
        You also teach. Open the teacher portal on any module to run your classes, mark work and see your students, exactly as teachers do. A bar at the top of the teacher portal brings you back here.
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 18 }}>
        <select value={pick} onChange={e => setPick(e.target.value)}
          style={{ padding: '10px 12px', borderRadius: 8, border: '1px solid ' + TOKENS.s200, fontSize: 14, fontFamily: 'inherit', minWidth: 260 }}>
          {TEACHER_MODULES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button type="button" onClick={() => open(pick)}
          style={{ padding: '10px 18px', borderRadius: 8, border: 'none', background: TOKENS.crimson, color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
          Open in teacher portal →
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10, maxWidth: 980 }}>
        {TEACHER_MODULES.map(([k, l, d]) => (
          <button key={k} type="button" onClick={() => open(k)} style={card}>
            <b>{l}</b><div style={{ color: TOKENS.s500, fontSize: 13, marginTop: 3 }}>{d}</div>
          </button>
        ))}
      </div>
    </div>
  )
}

function VirtualLabLauncher() {
  const card = { display: 'block', padding: 20, borderRadius: 12, border: '1px solid ' + TOKENS.s200, background: '#fff', color: TOKENS.s900, textDecoration: 'none', marginBottom: 12, maxWidth: 560 }
  return (
    <div>
      <h2 style={{ fontSize: 22, margin: '0 0 6px' }}>Virtual Science Laboratory</h2>
      <p style={{ color: TOKENS.s500, margin: '0 0 16px', maxWidth: 640 }}>Simulated chemistry, physics and biology practicals. Experiments must be approved here before teachers can assign them, and published before every student can open them.</p>
      <Link to="/lab/content" style={card}><b>Content review</b><div style={{ color: TOKENS.s500, fontSize: 14 }}>Check, approve and publish experiments.</div></Link>
      <Link to="/lab/teach" style={card}><b>Teaching and marking</b><div style={{ color: TOKENS.s500, fontSize: 14 }}>Assign experiments, see submissions and marks, export class reports.</div></Link>
    </div>
  )
}
