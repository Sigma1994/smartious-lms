import { wordsForError } from '../lib/errorWords.js'
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react'
import axios from 'axios'
import { viaSite, markViaSite, hasSecondRoad } from '../lib/apiBase.js'
// ── API ───────────────────────────────────────────────────
// Some networks cannot reach the server's own address; once that has been
// seen, requests go through this website instead (lib/apiBase.js).
const BASE = import.meta.env.VITE_API_URL && !viaSite()
  ? `${import.meta.env.VITE_API_URL}/api` 
  : window.location.hostname === 'localhost' 
    ? 'http://localhost:5000/api' 
    : '/api'
const api = axios.create({ baseURL: BASE })

// Track when the app mounted to prevent logout-on-mount race conditions
const APP_START_TIME = Date.now()

// ── Defensive cleanup of corrupt tokens on module load ────
// A token stored as the literal string "undefined" or "null"
// (which happens when login response shape mismatches expectations
// after a deploy) breaks every subsequent API call. Clean it up
// before the request interceptor runs.
;(function cleanupCorruptTokens() {
  try {
    const t = localStorage.getItem('sm_token')
    if (t === 'undefined' || t === 'null' || t === '') {
      localStorage.removeItem('sm_token')
      localStorage.removeItem('sm_user')
      console.warn('[auth] Cleared corrupt token from localStorage')
    }
    const u = localStorage.getItem('sm_user')
    if (u === 'undefined' || u === 'null') {
      localStorage.removeItem('sm_user')
    }
  } catch {}
})()

api.interceptors.request.use(cfg => {
  const t = localStorage.getItem('sm_token')
  // Extra guard: never send "Bearer undefined" or "Bearer null"
  if (t && t !== 'undefined' && t !== 'null') {
    cfg.headers.Authorization = `Bearer ${t}`
  }
  // Teaching mode: a staff account that also teaches (e.g. an accountant)
  // works in the teacher portal as a teacher (backend middleware/auth.js).
  try { if (sessionStorage.getItem('smartious.actAs') === 'teacher') cfg.headers['X-Act-As'] = 'teacher' } catch (e) { /* private mode */ }
  return cfg
})

api.interceptors.response.use(r => {
  // Sliding session: the backend sends a fresh token when the current
  // one nears expiry. Swap it in silently so active users never hit
  // the 7-day cliff (which used to log teachers out mid-class).
  try {
    const renewed = r.headers && r.headers['x-renew-token']
    if (renewed) localStorage.setItem('sm_token', renewed)
  } catch (e) { /* best effort */ }
  return r
}, err => {
  // No reply at all from the server's own address: try once through this
  // website, and keep using that road if it works.
  const first = err.config
  if (!err.response && first && !first._viaSite && err.code !== 'ERR_CANCELED' && hasSecondRoad() && api.defaults.baseURL !== '/api') {
    // Any reply, even "wrong password", proves this road reaches the server.
    const keep = () => { markViaSite(); api.defaults.baseURL = '/api' }
    return api.request({ ...first, baseURL: '/api', _viaSite: true }).then(
      r => { keep(); return r },
      e => { if (e.response) keep(); throw e })
  }
  const status = err.response?.status
  const url = err.config?.url || ''
  // Plain words, never "Request failed with status code 401": whatever a
  // screen shows from err.message now reads as a sentence (lib/errorWords.js).
  try { err.message = wordsForError(err) } catch (e) { /* keep the original message */ }
  // The server could not check the session for a moment (a database
  // blip): 503 AUTH_UNAVAILABLE. It is not a sign-out; retry once.
  const cfg = err.config
  if (status === 503 && cfg && !cfg._smRetried) {
    cfg._smRetried = true
    const wait = Math.min(5000, 1000 * (Number(err.response?.headers?.['retry-after']) || 2))
    return new Promise(r => setTimeout(r, wait)).then(() => api(cfg))
  }
  // ── Paused account gate ──────────────────────────────────
  // A paused student / parent is rejected everywhere with
  // code ACCOUNT_PAUSED. Route them to the branded paused
  // screen instead of a logout or silent failure.
  if (status === 403 && err.response?.data?.code === 'ACCOUNT_PAUSED') {
    try { sessionStorage.setItem('sm_paused', JSON.stringify(err.response.data.pause || {})) } catch {}
    if (window.location.pathname !== '/paused') window.location.href = '/paused'
    return Promise.reject(err)
  }
  if (status === 401 || status === 403) {
    // Only auto-logout for genuine auth endpoint failures.
    // Random endpoints (e.g. /users/stats, /allocations/pending-count) returning
    // 401/403 should NOT kick the user out — they may be permission issues, stale
    // backend state, or transient hiccups. Components handle their own errors.
    const isAuthEndpoint =
      url.includes('/auth/me') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/verify') ||
      url.endsWith('/auth/login')
    // Also: ignore 401/403s that happen in the first 3 seconds after app mount.
    // These are usually race conditions where API calls fire before the token
    // is ready in the request interceptor.
    const elapsed = Date.now() - APP_START_TIME
    const isStartupRace = elapsed < 3000
    if (isAuthEndpoint && !isStartupRace) {
      const serverMsg = err.response?.data?.message
      if (status === 403 && serverMsg) {
        try { sessionStorage.setItem('sm_logout_reason', serverMsg) } catch {}
      }
      localStorage.removeItem('sm_token')
      localStorage.removeItem('sm_user')
      window.location.href = '/login'
    } else {
      // Log for debugging but don't logout
      console.warn('[api] Suppressed auto-logout on ' + status + ':', url, 'elapsed:', elapsed + 'ms')
    }
  }
  return Promise.reject(err)
})
export { api }
// ── AUTH ──────────────────────────────────────────────────
const AuthCtx = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser]     = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    // Step 1: hydrate from localStorage immediately so the UI doesn't flash
    // an unauthenticated state for users with valid sessions
    const t = localStorage.getItem('sm_token')
    const u = localStorage.getItem('sm_user')
    if (t && u && t !== 'undefined' && u !== 'undefined') {
      try { setUser(JSON.parse(u)) } catch {}
    }

    // Step 2: in the background, verify the token against the backend.
    // If the token is stale (rotated secret, expired, user deactivated,
    // schema change), the backend returns 401 and we clear localStorage
    // so the user is forced to re-login instead of getting stuck with
    // "unauthorised" on every module.
    //
    // Uses a separate axios call (not the global api instance) so we can
    // handle the response without triggering the auto-logout interceptor
    // during the first 3-second startup race window.
    const verifyToken = async () => {
      if (!t || t === 'undefined' || t === 'null') {
        setLoading(false)
        return
      }
      try {
        const res = await axios.get(`${BASE}/auth/me`, {
          headers: { Authorization: `Bearer ${t}` },
          timeout: 8000,
        })
        const fresh = res.data?.user || res.data
        if (fresh && (fresh._id || fresh.id || fresh.email)) {
          // Token still valid — refresh cached user in case fields changed
          // server-side (e.g. admin updated their grade, curriculum, role)
          setUser(fresh)
          localStorage.setItem('sm_user', JSON.stringify(fresh))
          // Record the browser's time zone so lesson emails can show the
          // family's own time (e.g. a student in London).
          try {
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
            if (tz && fresh.timezone !== tz) {
              axios.patch(`${BASE}/auth/me/timezone`, { timezone: tz }, { headers: { Authorization: `Bearer ${t}` }, timeout: 8000 }).catch(() => {})
            }
          } catch {}
        } else {
          // Endpoint exists but returned no user — treat as expired
          localStorage.removeItem('sm_token')
          localStorage.removeItem('sm_user')
          setUser(null)
        }
      } catch (e) {
        const status = e?.response?.status
        const serverMsg = e?.response?.data?.message
        // 401 → token genuinely rejected (expired, signature mismatch, etc.)
        // 403 → token valid but user account deactivated
        // Either way: clear local session and require re-login.
        if (status === 401 || status === 403) {
          localStorage.removeItem('sm_token')
          localStorage.removeItem('sm_user')
          setUser(null)
          // Persist the reason so the login page can show a clear message.
          // Cleared after the login page reads it.
          if (status === 403) {
            try { sessionStorage.setItem('sm_logout_reason', serverMsg || 'Your account has been deactivated. Please contact support.') } catch {}
          }
          console.warn('[auth] Session cleared. status=' + status + ' msg=' + (serverMsg || 'n/a'))
        } else {
          // Network error, 404 (endpoint missing), 500 — DON'T clear the token.
          // The user may have a perfectly valid session and the backend is
          // just temporarily unreachable. Better to leave them logged in than
          // to forcibly log out a real user because Render is cold-starting.
          console.warn('[auth] Token verification failed but not 401/403:', status || e.message)
        }
      } finally {
        setLoading(false)
      }
    }
    verifyToken()
  }, [])

  const login = useCallback(async (email, password) => {
    // Purge any stale auth state BEFORE attempting the new login.
    // Fixes the "credentials wrong even when typed correctly" bug
    // where a leftover token from a previous build interferes.
    const STALE_KEYS = [
      'sm_token', 'sm_user', 'sm_auth',
      'sm_refresh_token', 'sm_role',
      'token', 'user', 'authToken', // legacy keys from earlier builds
    ]
    for (const k of STALE_KEYS) {
      try { localStorage.removeItem(k) } catch {}
    }

    const { data } = await api.post('/auth/login', { email, password })

    // Defensive: refuse to store an undefined/null token. If the backend
    // returned an unexpected shape, surface a clear error instead of
    // silently breaking every future API call.
    if (!data?.token || typeof data.token !== 'string') {
      throw new Error('Login failed — server returned an unexpected response. Please contact support.')
    }
    if (!data?.user) {
      throw new Error('Login failed — no user information returned.')
    }

    // PHASE 3-5: Detect requirePasswordChange or mustChangePassword flag and force redirect to /reset-password
    if (data.user?.mustChangePassword || data.user?.requirePasswordChange) {
      localStorage.setItem('sm_token', data.token)
      localStorage.setItem('sm_user', JSON.stringify(data.user))
      window.location.href = '/reset-password'
      return null
    }

    localStorage.setItem('sm_token', data.token)
    localStorage.setItem('sm_user', JSON.stringify(data.user))
    setUser(data.user)
    return data.user
  }, [])
  const logout = useCallback(() => {
    localStorage.removeItem('sm_token')
    localStorage.removeItem('sm_user')
    setUser(null)
  }, [])
  // Merge fresh profile fields (a new photo, a changed name) into the
  // signed-in user, so the header and every portal show them at once.
  const updateUser = useCallback((patch) => {
    setUser(u => {
      const next = { ...(u || {}), ...(patch || {}) }
      try { localStorage.setItem('sm_user', JSON.stringify(next)) } catch {}
      return next
    })
  }, [])
  return <AuthCtx.Provider value={{ user, loading, login, logout, updateUser }}>{children}</AuthCtx.Provider>
}
export const useAuth = () => useContext(AuthCtx)
// ── TOAST ─────────────────────────────────────────────────
const ToastCtx = createContext(null)
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const toast = useCallback((msg, type = 'info', dur = 3500) => {
    const id = Date.now()
    setToasts(p => [...p, { id, msg, type }])
    setTimeout(() => setToasts(p => p.filter(t => t.id !== id)), dur)
  }, [])
  // Stable identity: components list `toast` in effect dependencies, and a
  // fresh object on every toast show/hide would re-run those effects.
  const t = useMemo(() => ({ ok: m => toast(m, 'ok'), error: m => toast(m, 'error'), info: m => toast(m, 'info') }), [toast])
  const dotCol = { ok: 'var(--g500)', error: 'var(--r500)', info: 'var(--crimson, #7D1025)' }
  return (
    <ToastCtx.Provider value={t}>
      {children}
      <div className="toast-wrap">
        {toasts.map(x => (
          <div key={x.id} className={`toast ${x.type}`}>
            <div className="toast-dot" style={{ background: dotCol[x.type] }} />
            {x.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)
// ── STORE ─────────────────────────────────────────────────
// Cross-portal shared state — articles, resources, messages,
// exam results, site config, fees, curricula, announcements.
// Persisted to localStorage so data survives page refresh.
function ls(key, fb) {
  try { const v = localStorage.getItem('sm2_' + key); return v ? JSON.parse(v) : fb } catch { return fb }
}
function ss(key, v) { try { localStorage.setItem('sm2_' + key, JSON.stringify(v)) } catch {} }
// ── Default fees (editable by admin) ─────────────────────
const DEFAULT_FEES = {
  individual_basic:    1499,
  individual_premium:  2999,
  individual_igcse:    3999,
  group_basic:          499,
  group_premium:        999,
  group_igcse:         1499,
  assessment:           2000,
  tuition_online:       1000,
  tuition_home:         1500,
  currency:            'KES',
}
// ── Default site config ───────────────────────────────────
const DEFAULT_SITE = {
  schoolName:    'Smartious Homeschool',
  headline:      'World-Class Education, Delivered to Your Home',
  subheadline:   'IGCSE · IB · British · CBC · American curricula. Individual and group learning. Live classes, AI tutoring.',
  cta1:          'Enrol Now — Free Assessment',
  cta2:          'View Pricing',
  stat1:         '2,418+ Students',
  stat2:         '127 Teachers',
  stat3:         '6 Curricula',
  stat4:         'Kenya · UAE · UK',
  footerCopy:    '© 2026 Smartious E-School Ltd. Nairobi, Kenya. All rights reserved.',
  footerEmail:   'info@smartious.ac.ke',
  footerPhone:   '+254 745 021 212',
  footerAddress: 'Diamond Plaza I Parklands Annex, 3rd Floor, Nairobi, Kenya',
  phone2:        '+254 733 456 789',
  whatsapp:      '+254 745 021 212',
  heroVideo:     '',
  aboutText:     'Smartious is an online school founded in Nairobi in 2018, offering both individual and group learning pathways across 6 international curricula.',
}
// ── Default curricula ─────────────────────────────────────
const DEFAULT_CURRICULA = [
  { id:'cur-001', name:'IGCSE', org:'Cambridge / Pearson Edexcel', students:894, subjects:12, status:'Active', grades:'Form 1–4', description:'International General Certificate of Secondary Education. Globally recognised, exam-focused.' },
  { id:'cur-002', name:'British Curriculum', org:'UK National Curriculum', students:612, subjects:10, status:'Active', grades:'Year 1–13', description:'Full UK national curriculum from primary through sixth form.' },
  { id:'cur-003', name:'IB Diploma', org:'International Baccalaureate', students:387, subjects:8, status:'Active', grades:'Years 11–12', description:'Rigorous two-year pre-university programme recognised worldwide.' },
  { id:'cur-004', name:'CBC / KCSE', org:'KNEC Kenya', students:341, subjects:9, status:'Active', grades:'Grade 1–12', description:'Kenya Competency-Based Curriculum and Kenya Certificate of Secondary Education.' },
  { id:'cur-005', name:'American Curriculum', org:'College Board / SAT', students:184, subjects:8, status:'Active', grades:'K–12', description:'US-aligned curriculum with SAT/ACT preparation.' },
  { id:'cur-006', name:'IB Primary Years', org:'IBO — PYP', students:0, subjects:6, status:'Draft', grades:'Ages 3–12', description:'International Baccalaureate Primary Years Programme.' },
]
// ── Seed data ─────────────────────────────────────────────
const SEED_ARTICLES = [
  { id:'art-001', title:'5 Ways to Make Quadratic Equations Fun', slug:'5-ways-quadratic', body:'Quadratic equations are one of the most important topics in IGCSE Mathematics...', subject:'Mathematics', author:'Mr. James Muthomi', authorInit:'JM', authorCol:'#3B82F6', date:'Feb 28, 2026', reads:1847, earnings:5541, status:'Published', cat:'igcse', img:'linear-gradient(135deg,#0D1525,#1B3060)', url:'/blog/5-ways-quadratic' },
  { id:'art-002', title:'Why Pythagoras Appears in Every IGCSE Exam', slug:'pythagoras-igcse', body:'Pythagoras Theorem underpins geometry, trigonometry and algebra...', subject:'Mathematics', author:'Mr. James Muthomi', authorInit:'JM', authorCol:'#3B82F6', date:'Feb 14, 2026', reads:3204, earnings:9612, status:'Published', cat:'igcse', img:'linear-gradient(135deg,#1A0500,#3D1200)', url:'/blog/pythagoras-igcse' },
]
const SEED_RESOURCES = [
  { id:'res-001', title:'Pythagoras Theorem Worksheet', type:'PDF', subject:'Mathematics', grade:'Form 3', size:'1.2 MB', downloads:34, addedBy:'Mr. Muthomi', date:'Mar 1, 2026', url:'#' },
  { id:'res-002', title:'Cambridge Past Papers 2018–2023', type:'PDF', subject:'Mathematics', grade:'Form 4', size:'18.3 MB', downloads:67, addedBy:'Mr. Muthomi', date:'Feb 20, 2026', url:'#' },
  { id:'res-003', title:'Biology Cell Division Notes', type:'PDF', subject:'Biology', grade:'Form 3', size:'2.1 MB', downloads:29, addedBy:'Dr. Ouma', date:'Feb 15, 2026', url:'#' },
  { id:'res-004', title:'Chemistry Periodic Table Reference', type:'PDF', subject:'Chemistry', grade:'Form 3', size:'0.9 MB', downloads:41, addedBy:'Dr. Ouma', date:'Feb 10, 2026', url:'#' },
  { id:'res-005', title:'Khan Academy — Pythagoras', type:'Link', subject:'Mathematics', grade:'All', size:'—', downloads:15, addedBy:'Mr. Muthomi', date:'Jan 30, 2026', url:'https://www.khanacademy.org' },
]
const SEED_LESSONS = [
  { id:'les-001', title:'Pythagoras Theorem — Full IGCSE Lesson', subject:'Mathematics', grade:'Form 3', youtubeUrl:'https://www.youtube.com/embed/aa6bs6Gl1Dw', description:'Complete IGCSE lesson with worked examples and exam tips.', addedBy:'Mr. Muthomi', date:'Mar 1, 2026', topic:'Pythagoras & Geometry' },
  { id:'les-002', title:'Quadratic Equations — Factorising', subject:'Mathematics', grade:'Form 3', youtubeUrl:'https://www.youtube.com/embed/2ZzuZvz33X0', description:'Step-by-step factorising for IGCSE.', addedBy:'Mr. Muthomi', date:'Feb 20, 2026', topic:'Algebra' },
  { id:'les-003', title:'Cell Structure and Function', subject:'Biology', grade:'Form 3', youtubeUrl:'https://www.youtube.com/embed/8IlzKri08kk', description:'Plant vs animal cells, organelles. IGCSE Biology.', addedBy:'Dr. Ouma', date:'Feb 15, 2026', topic:'Cell Structure' },
]
const SEED_MESSAGES = [
  { id:'msg-001', from:'Dr. Sarah Kimani', fromRole:'tutor', to:'Janet Osei', toRole:'parent', avatar:'SK', avatarCol:'#3B82F6', subject:"Amara's Progress Update", body:'Good morning Mrs. Osei. Amara scored 18/20 on the Pythagoras quiz!', time:'9:14 AM', date:'Today', read:false, thread:'t-001' },
  { id:'msg-002', from:'Mr. James Muthomi', fromRole:'teacher', to:'Janet Osei', toRole:'parent', avatar:'JM', avatarCol:'#22C55E', subject:"Mathematics Progress", body:"Amara's algebra scores have improved by 12% this term.", time:'Yesterday', date:'Yesterday', read:false, thread:'t-002' },
]
const SEED_RESULTS = [
  { id:'rx-001', student:'Amara Osei', exam:'Pythagoras Theorem Mock', subject:'Mathematics', score:72, total:100, grade:'B', date:'Mar 15, 2026', feedback:'Good grasp. Work on 3D applications.', status:'Released' },
  { id:'rx-002', student:'Amara Osei', exam:'Algebra Mid-Term', subject:'Mathematics', score:85, total:100, grade:'A', date:'Mar 1, 2026', feedback:'Excellent factorisation.', status:'Released' },
]
const SEED_ANNOUNCEMENTS = [
  { id:'ann-001', title:'Term 2 Schedule Now Available', body:'Term 2 timetable uploaded. All classes start Monday 7 April.', date:'Mar 20, 2026', type:'info', audience:['student','parent'] },
]
const SEED_PAYMENTS = [
  { id:'pay-001', desc:'Individual Premium — March 2026', amount:'KES 2,999', date:'Mar 15, 2026', method:'M-Pesa', status:'Paid', ref:'MPE240315001' },
  { id:'pay-002', desc:'Individual Premium — February 2026', amount:'KES 2,999', date:'Feb 15, 2026', method:'M-Pesa', status:'Paid', ref:'MPE240215001' },
]
// ── Group class rooms ─────────────────────────────────────
// Each class can have unlimited rooms, max 10 students per room
const SEED_GROUP_ROOMS = [
  { id:'room-001', name:'Mathematics A', subject:'Mathematics', curriculum:'IGCSE', grade:'Form 3', teacher:'Mr. James Muthomi', schedule:'Mon/Wed 9:00–10:00 AM', capacity:10, enrolled:6, students:['Amara Osei','Kofi Mensah','Faith Wanjiru','Brian Otieno','Zara Kamau','Peter Kamau'], status:'Active' },
  { id:'room-002', name:'Mathematics B', subject:'Mathematics', curriculum:'IGCSE', grade:'Form 3', teacher:'Mr. James Muthomi', schedule:'Mon/Wed 10:00–11:00 AM', capacity:10, enrolled:4, students:['Lydia Achieng','David Mwangi','Grace Mutua','Samuel Omondi'], status:'Active' },
  { id:'room-003', name:'Biology A', subject:'Biology', curriculum:'IGCSE', grade:'Form 3', teacher:'Dr. Achieng Ouma', schedule:'Tue/Thu 2:00–3:00 PM', capacity:10, enrolled:7, students:['Amara Osei','Faith Wanjiru','Kofi Mensah','Brian Otieno','Zara Kamau','Lydia Achieng','Peter Kamau'], status:'Active' },
]
const StoreCtx = createContext(null)
export function StoreProvider({ children }) {
   const [siteConfig,    setSiteConfig]    = useState(() => ls('site',          DEFAULT_SITE))
   const [fees,          setFees]          = useState(() => ls('fees',          DEFAULT_FEES))
   const [curricula,     setCurricula]     = useState(() => ls('curricula',     DEFAULT_CURRICULA))
   const [articles,      setArticles]      = useState(() => ls('articles',      SEED_ARTICLES))
   const [resources,     setResources]     = useState(() => ls('resources',     SEED_RESOURCES))
   const [lessons,       setLessons]       = useState(() => ls('lessons',       SEED_LESSONS))
   const [messages,      setMessages]      = useState(() => ls('messages',      SEED_MESSAGES))
   const [results,       setResults]       = useState(() => ls('results',       SEED_RESULTS))
   const [announcements, setAnnouncements] = useState(() => ls('announcements', SEED_ANNOUNCEMENTS))
   const [payments,      setPayments]      = useState(() => ls('payments',      SEED_PAYMENTS))
   const [groupRooms,    setGroupRooms]    = useState(() => ls('grouprooms',    SEED_GROUP_ROOMS))
   const [allocations,   setAllocations]   = useState(() => ls('allocations',   []))
   useEffect(() => { ss('site',          siteConfig)    }, [siteConfig])
   useEffect(() => { ss('fees',          fees)          }, [fees])
   useEffect(() => { ss('curricula',     curricula)     }, [curricula])
   useEffect(() => { ss('articles',      articles)      }, [articles])
   useEffect(() => { ss('resources',     resources)     }, [resources])
   useEffect(() => { ss('lessons',       lessons)       }, [lessons])
   useEffect(() => { ss('messages',      messages)      }, [messages])
   useEffect(() => { ss('results',       results)       }, [results])
   useEffect(() => { ss('announcements', announcements) }, [announcements])
   useEffect(() => { ss('payments',      payments)      }, [payments])
   useEffect(() => { ss('grouprooms',    groupRooms)    }, [groupRooms])
   useEffect(() => { ss('allocations',   allocations)   }, [allocations])
  // Announcements helper — must be defined before functions that call it
  function addAnnouncement(ann) {
    const a = { id: 'ann-' + Date.now(), date: new Date().toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }), ...ann }
    setAnnouncements(p => [a, ...p])
    return a
  }
  function getAnnouncements(role) { return announcements.filter(a => !a.audience || a.audience.includes(role)) }
  // ── Site config ────────────────────────────────────────
  function updateSiteConfig(changes) { setSiteConfig(p => ({ ...p, ...changes })) }
  // ── Fees ──────────────────────────────────────────────
  function updateFees(changes) {
    setFees(p => ({ ...p, ...changes }))
    addAnnouncement({ title: 'Fee update', body: 'Admin updated the fee schedule. Please check the Payments page.', type: 'info', audience: ['student', 'parent'] })
  }
  function getFee(key) { return fees[key] || 0 }
  function fmtFee(key) { return (fees.currency || 'KES') + ' ' + (fees[key] || 0).toLocaleString() }
  // ── Curricula ──────────────────────────────────────────
  function addCurriculum(cur) {
    const c = { id: 'cur-' + Date.now(), students: 0, status: 'Active', ...cur }
    setCurricula(p => [...p, c])
    return c
  }
  function updateCurriculum(id, changes) { setCurricula(p => p.map(c => c.id === id ? { ...c, ...changes } : c)) }
  function deleteCurriculum(id) { setCurricula(p => p.filter(c => c.id !== id)) }
  // ── Articles ───────────────────────────────────────────
  function slugify(t) { return t.toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').slice(0, 60) }
  function publishArticle(draft) {
    const slug = slugify(draft.title)
    const article = { id: 'art-' + Date.now(), slug, url: '/blog/' + slug, reads: 0, earnings: 0, status: 'Published', date: new Date().toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }), authorInit: 'JM', authorCol: '#3B82F6', img: 'linear-gradient(135deg,#0D1525,#1B3060)', cat: 'igcse', ...draft }
    setArticles(p => [article, ...p])
    addAnnouncement({ title: 'New Article: ' + draft.title, body: (draft.author || 'A teacher') + ' published a new article.', type: 'article', audience: ['student', 'parent'] })
    return article
  }
  function saveDraft(draft) {
    const article = { id: 'art-' + Date.now(), slug: slugify(draft.title), url: '', reads: 0, earnings: 0, status: 'Draft', date: 'Draft', authorInit: 'JM', authorCol: '#3B82F6', img: 'linear-gradient(135deg,#0D1525,#1B3060)', cat: 'igcse', ...draft }
    setArticles(p => [article, ...p])
    return article
  }
  function updateArticle(id, changes) { setArticles(p => p.map(a => a.id === id ? { ...a, ...changes } : a)) }
  function deleteArticle(id) { setArticles(p => p.filter(a => a.id !== id)) }
  // ── Resources ──────────────────────────────────────────
  function addResource(r) {
    const res = { id: 'res-' + Date.now(), downloads: 0, date: new Date().toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }), url: '#', ...r }
    setResources(p => [res, ...p])
    addAnnouncement({ title: 'New Resource: ' + r.title, body: (r.addedBy || 'Your teacher') + ' uploaded a new resource.', type: 'resource', audience: ['student', 'parent'] })
    return res
  }
  function deleteResource(id) { setResources(p => p.filter(r => r.id !== id)) }
  function downloadResource(resource) {
    if (resource.type === 'Link') { window.open(resource.url || '#', '_blank'); return }
    const txt = ['SMARTIOUS HOMESCHOOL', '='.repeat(40), '', resource.title, '-'.repeat(Math.min(resource.title.length, 40)), '', 'Subject: ' + (resource.subject || ''), 'Grade: ' + (resource.grade || ''), 'Added by: ' + (resource.addedBy || ''), '', '='.repeat(40), 'SAMPLE CONTENT', '='.repeat(40), '', 'This is a sample resource from Smartious Homeschool.', 'In production this would be the actual ' + (resource.type || 'PDF') + ' file.', '', 'Practice Questions:', '1. Define the key concept.', '2. Give two real-world examples.', '3. Show a worked calculation.', '4. What is the exam approach?', '', '='.repeat(40), '[www.smartioushomeschool.com](https://www.smartioushomeschool.com)', '© 2026 Smartious E-School Ltd.'].join('\n')
    const blob = new Blob([txt], { type: 'text/plain' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url
    a.download = (resource.title || 'resource').replace(/[^a-z0-9]/gi, '_') + '.txt'
    document.body.appendChild(a); a.click(); document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }
  // ── Lessons ────────────────────────────────────────────
  function addLesson(lesson) {
    const l = { id: 'les-' + Date.now(), date: new Date().toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }), ...lesson }
    setLessons(p => [l, ...p])
    addAnnouncement({ title: 'New Lesson: ' + lesson.title, body: (lesson.addedBy || 'Your teacher') + ' uploaded a video lesson.', type: 'resource', audience: ['student', 'parent'] })
    return l
  }
  // ── Messages ───────────────────────────────────────────
  function sendMessage(msg) {
    const m = { id: 'msg-' + Date.now(), time: new Date().toLocaleTimeString('en-GB', { hour:'2-digit', minute:'2-digit' }), date: 'Today', read: false, thread: msg.thread || ('t-' + Date.now()), ...msg }
    setMessages(p => [m, ...p])
    return m
  }
  function markRead(id) { setMessages(p => p.map(m => m.id === id ? { ...m, read: true } : m)) }
  function getThreads(role, name) {
    const mine = messages.filter(m => m.from === name || m.to === name)
    const map = {}
    mine.forEach(m => {
      const tid = m.thread || m.id
      if (!map[tid]) map[tid] = { id: tid, messages: [], unread: 0 }
      map[tid].messages.push(m)
      if (!m.read && m.to === name) map[tid].unread++
    })
    return Object.values(map).sort((a, b) => b.messages[0].id.localeCompare(a.messages[0].id))
  }
  function getUnreadCount(name) { return messages.filter(m => !m.read && m.to === name).length }
  // ── Exam results ───────────────────────────────────────
  function postResult(result) {
    const r = { id: 'rx-' + Date.now(), date: new Date().toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }), status: 'Released', ...result }
    setResults(p => [r, ...p])
    sendMessage({ from: result.teacher || 'Mr. James Muthomi', fromRole: 'teacher', to: result.studentParent || 'Janet Osei', toRole: 'parent', avatar: 'JM', avatarCol: '#22C55E', subject: result.exam + ' — Results', body: result.student + ' scored ' + result.score + '/' + result.total + ' (' + result.grade + '). Feedback: ' + result.feedback, thread: 'tresult-' + Date.now() })
    return r
  }
  function getStudentResults(name) { return results.filter(r => r.student === name) }
  // ── Payments ───────────────────────────────────────────
  function addPayment(p) {
    const pay = { id: 'pay-' + Date.now(), date: new Date().toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }), status: 'Paid', ref: (p.method === 'M-Pesa' ? 'MPE' : 'CRD') + Date.now().toString().slice(-9), ...p }
    setPayments(prev => [pay, ...prev])
    return pay
  }
   // ── Group rooms ────────────────────────────────────────
   function addGroupRoom(room) {
     const r = { id: 'room-' + Date.now(), enrolled: 0, students: [], status: 'Active', capacity: 10, ...room }
     setGroupRooms(p => [...p, r])
     return r
   }
   function updateGroupRoom(id, changes) { setGroupRooms(p => p.map(r => r.id === id ? { ...r, ...changes } : r)) }
   function deleteGroupRoom(id) { setGroupRooms(p => p.filter(r => r.id !== id)) }
   function joinGroupRoom(roomId, studentName) {
     setGroupRooms(p => p.map(r => {
       if (r.id !== roomId) return r
       if (r.enrolled >= r.capacity) return r
       if (r.students.includes(studentName)) return r
       return { ...r, enrolled: r.enrolled + 1, students: [...r.students, studentName] }
     }))
   }
   function getRoomsForSubject(subject) { return groupRooms.filter(r => r.subject === subject) }
   function getAvailableRooms() { return groupRooms.filter(r => r.enrolled < r.capacity) }
   // ── Allocations ────────────────────────────────────────
   const getAllocations = useCallback(async () => {
     try {
       const { data } = await api.get('/allocations')
       // Sort by enrollment date (newest first)
       const sorted = data.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
       setAllocations(sorted)
       return sorted
     } catch (err) {
       console.error('Error fetching allocations:', err)
       return []
     }
   }, [])
   function updateAllocation(id, changes) { setAllocations(p => p.map(a => a.id === id ? { ...a, ...changes } : a)) }
   function deleteAllocation(id) { setAllocations(p => p.filter(a => a.id !== id)) }
   const value = {
     // Site
     siteConfig, updateSiteConfig,
     // Fees (admin-controlled, read everywhere)
     fees, updateFees, getFee, fmtFee,
     // Curricula
     curricula, addCurriculum, updateCurriculum, deleteCurriculum,
     // Articles
     articles, publishArticle, saveDraft, updateArticle, deleteArticle,
     // Resources
     resources, addResource, deleteResource, downloadResource,
     // Lessons
     lessons, addLesson,
     // Messages
     messages, sendMessage, markRead, getThreads, getUnreadCount,
     // Results
     results, postResult, getStudentResults,
     // Announcements
     announcements, addAnnouncement, getAnnouncements,
     // Payments
     payments, addPayment,
     // Group rooms
     groupRooms, addGroupRoom, updateGroupRoom, deleteGroupRoom, joinGroupRoom, getRoomsForSubject, getAvailableRooms,
     // Allocations
     allocations, getAllocations, updateAllocation, deleteAllocation,
   }
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}
export const useStore = () => {
  const ctx = useContext(StoreCtx)
  if (!ctx) throw new Error('useStore must be used within StoreProvider')
  return ctx
}
