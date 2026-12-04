import PredictedGradesCard from '../../components/PredictedGradesCard.jsx'
import { useState, useEffect, useCallback, Component } from 'react'
import IbWorkspace from '../../components/ib/IbWorkspace.jsx'
import ReviewPrompt from '../../components/ReviewPrompt.jsx'
import StoryVideos from '../../components/StoryVideos.jsx'
import CommunityChatView from '../../components/CommunityChat.jsx'
import AnnouncementsStrip from '../../components/AnnouncementsStrip.jsx'
import { LessonPlan } from '../../components/lessons/LessonPlan.jsx'
import { UpcomingClosures } from '../../components/lessons/SchoolCalendar.jsx'
import MessagesHub from '../../components/MessagesHub.jsx'
import AdmissionDocuments from '../../components/AdmissionDocuments.jsx'
import { api } from '../../context/ctx.jsx'
import MobileTabBar, { MORE_TAB, useIsPhone, useBackHandler } from '../../components/ui/MobileTabBar.jsx'
import { joinClassroom } from '../../lib/joinClassroom.js'

// ── Tokens matching admin/student/teacher portals ──────────
const C = {
  crimson:'#7D1025', crimsonD:'#5A0B1B', gold:'#C9A030', goldPale:'#FBF6E3',
  cream:'#FBFAF5', ink:'#1A0F0E', s900:'#231715', s700:'#564844', s500:'#857973',
  s400:'#A89E99', s200:'#E8E1DC', s100:'#F4EFEB', line:'#E8E2D6', white:'#fff',
}

const money  = (n,cur='USD') => ({USD:'$',KES:'KES ',GBP:'£',EUR:'€',AED:'AED '}[cur]||'')+(n||0).toLocaleString()
const fmtD   = d => d?new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'—'
const fmtT   = hhmm => { if(!hhmm)return ''; const[h,m]=hhmm.split(':').map(Number); const mer=h>=12?'PM':'AM'; let hr=h%12; if(!hr)hr=12; return `${hr}${m?':'+String(m).padStart(2,'0'):''} ${mer}` }
const gc     = s => s>=80?'#065F46':s>=70?'#1E40AF':s>=60?'#92400E':s>=50?'#6B21A8':'#991B1B'

// ── Shared section header ──────────────────────────────────
function PSection({ tag, title, em, sub }) {
  return (
    <div style={{ marginBottom:20 }}>
      {tag&&<div style={{ fontSize:10, fontWeight:700, color:C.crimson, textTransform:'uppercase', letterSpacing:'.14em', marginBottom:4 }}>{tag}</div>}
      <h2 style={{ fontFamily:"'Source Serif 4',Georgia,serif", fontSize:26, fontWeight:400, color:C.ink, margin:'4px 0 6px', lineHeight:1.15 }}>
        {title}{em&&<em style={{ fontStyle:'italic', color:C.crimson }}> {em}</em>}
      </h2>
      {sub&&<div style={{ fontSize:13, color:C.s500, lineHeight:1.55 }}>{sub}</div>}
    </div>
  )
}

// ── NAV items ──────────────────────────────────────────────
const NAV_SECTIONS = [
  { section:'Child Overview', items:[
    { id:'dashboard',  label:'Dashboard',         icon:'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z' },
    { id:'reports',    label:'Academic Reports',  icon:'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' },
    { id:'homework',   label:'Homework',          icon:'M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z' },
    { id:'ib',         label:'IB Projects',       icon:'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' },
    { id:'results',    label:'Results',           icon:'M18 20V10M12 20V4M6 20v-6' },
    { id:'attendance', label:'Attendance',        icon:'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' },
    { id:'timetable',  label:'Timetable',         icon:'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z' },
    { id:'lessonplan', label:'Lesson Plan',       icon:'M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11' },
    { id:'lessons',    label:'Live Lessons',      icon:'M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14M3 8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8z', live:true },
    { id:'messages',   label:'Messages',          icon:'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' },
    { id:'settings',   label:'Settings',          icon:'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' },
    { id:'community',  label:'Community',         icon:'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
    { id:'story',      label:'Share Your Story',  icon:'M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14M3 8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8z' },
  ]},
  { section:'Finance', items:[
    { id:'rateteacher',label:'Rate Teachers',    icon:'M12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' },
    { id:'fees',       label:'Fees & Invoices',   icon:'M2 5h20v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5zM2 10h20' },
    { id:'documents',  label:'Admission Documents', icon:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 15l2 2 4-4' },
  ]},
  { section:'More', items:[
    { id:'programme',  label:'Programme Details', icon:'M22 10v6M2 10l10-5 10 5-10 5zM6 12v5c3 3 9 3 12 0v-5' },
    { id:'tutor',      label:'Tutor & Advisor',   icon:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z' },
  ]},
]

const PAGE_TITLES = {
  ib: 'IB Projects',
  ...Object.fromEntries(NAV_SECTIONS.flatMap(s => s.items).map(i => [i.id, i.label])),
  dashboard:'Dashboard', reports:'Academic Reports', timetable:'Timetable',
  lessons:'Live Lessons', messages:'Messages', community:'Community', fees:'Fees & Invoices',
  programme:'Programme Details', tutor:'Tutor & Advisor',
}

// Phone layout: the sidebar becomes a slide-in drawer, a tab bar holds
// the five most-used pages, and "More" opens the drawer for the rest.
const PARENT_TABS = [
  { id:'dashboard', label:'Home',     icon:'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
  { id:'results',   label:'Results',  icon:'M18 20V10|M12 20V4|M6 20v-6' },
  { id:'messages',  label:'Messages', icon:'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' },
  { id:'fees',      label:'Fees',     icon:'M2 5h20v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5z|M2 10h20' },
  MORE_TAB,
]

// ══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ══════════════════════════════════════════════════════════════

export default function ParentPortal() {
  const isMobile = useIsPhone()
  const [drawer, setDrawer] = useState(false)
  const [page,            setPage]            = useState('dashboard')
  const [user,            setUser]            = useState(null)
  const [children,        setChildren]        = useState([])
  const [selectedChild,   setSelectedChild]   = useState(null)
  const [collapsedRaw,    setCollapsed]       = useState(false)
  const collapsed = collapsedRaw && !isMobile
  const [linkModal,       setLinkModal]       = useState(false)
  const [linkAdm,         setLinkAdm]         = useState('')
  const [linking,         setLinking]         = useState(false)
  const [toast,           setToast]           = useState(null)
  const [kidsError,       setKidsError]       = useState('')   // the children list failed to load

  const showToast = (msg, type='ok') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3500)
  }

  useEffect(() => {
    const raw = localStorage.getItem('sm_user')
    if (raw) { try { setUser(JSON.parse(raw)) } catch {} }
    loadChildren()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Empty entries are dropped (a link to a deleted account), and a failed
  // load says so with a retry, instead of looking like "no child linked".
  function loadChildren() {
    setKidsError('')
    api.get('/parent/children')
      .then(r => {
        const kids = (r.data?.data?.children || []).filter(k => k && k._id)
        setChildren(kids)
        setSelectedChild(prev => kids.find(k => prev && String(k._id) === String(prev._id)) || kids[0] || null)
      })
      .catch(e => setKidsError(e?.response?.data?.message || 'Could not load your children\'s details. Check your connection and try again.'))
  }

  const linkStudent = async () => {
    if (!linkAdm.trim()) return
    setLinking(true)
    try {
      const r = await api.post('/parent/link', { admissionNo: linkAdm.trim() })
      showToast(r.data?.message || 'Student linked!')
      setLinkModal(false); setLinkAdm('')
      const r2 = await api.get('/parent/children')
      const kids = (r2.data?.data?.children || []).filter(k => k && k._id)
      setChildren(kids)
      if (kids.length > 0 && !selectedChild) setSelectedChild(kids[0])
    } catch(e) { showToast(e?.response?.data?.message || 'Failed to link student.', 'err') }
    finally { setLinking(false) }
  }

  useBackHandler(() => {
    if (drawer) { setDrawer(false); return true }
    if (page !== 'dashboard') { setPage('dashboard'); return true }
    return false
  })
  const go = (id) => { setPage(id); setDrawer(false) }

  const parentName = user ? `${user.firstName||''} ${user.lastName||''}`.trim() : 'Parent'
  const initials   = user ? ((user.firstName?.[0]||'')+(user.lastName?.[0]||'')).toUpperCase() : 'P'

  return (
    <div style={{ display:'flex', height:isMobile?'100dvh':'100vh', overflow:'hidden', background:C.cream, fontFamily:"'DM Sans',system-ui,sans-serif", color:C.ink }}>

      {/* ══ SIDEBAR ══ */}
      <aside style={{ width:collapsed?76:252, flexShrink:0, background:C.cream, borderRight:`1px solid ${C.s100}`, display:'flex', flexDirection:'column', height:'100vh', overflowY:'auto', overflowX:'hidden', transition:'width .25s cubic-bezier(.22,.61,.36,1)', position:'relative', zIndex:50, scrollbarWidth:'none' ,
        ...(isMobile ? { position:'fixed', top:0, left:0, bottom:0, height:'100dvh', width:'min(84vw, 300px)', zIndex:120,
          paddingTop:'env(safe-area-inset-top)', transform: drawer ? 'none' : 'translateX(-105%)',
          transition:'transform .32s cubic-bezier(.2,.8,.2,1)', boxShadow: drawer ? '0 24px 60px rgba(26,15,14,.28)' : 'none' } : {}) }}>

        {/* Logo */}
        <div style={{ display:'flex', alignItems:'center', gap:12, padding:collapsed?'20px 0':'20px 22px', justifyContent:collapsed?'center':'flex-start', borderBottom:`1px solid ${C.s100}`, minHeight:72, flexShrink:0 }}>
          <svg viewBox="0 0 64 72" width="38" height="42" style={{ flexShrink:0 }} xmlns="http://www.w3.org/2000/svg">
            <path d="M4 4 L60 4 L60 44 Q60 56 32 68 Q4 56 4 44 Z" fill="#C9A030"/>
            <path d="M7 7 L57 7 L57 44 Q57 54 32 65 Q7 54 7 44 Z" fill="#7D1025"/>
            <polygon points="32,16 33.6,20.8 38.7,20.8 34.6,23.8 36.2,28.6 32,25.6 27.8,28.6 29.4,23.8 25.3,20.8 30.4,20.8" fill="#C9A030"/>
            <path d="M16 36 Q24 32 32 34 L32 52 Q24 50 16 54 Z" fill="#fff"/>
            <path d="M48 36 Q40 32 32 34 L32 52 Q40 50 48 54 Z" fill="#fff"/>
          </svg>
          {!collapsed&&(
            <div>
              <div style={{ fontFamily:"'Source Serif 4',Georgia,serif", fontSize:22, fontWeight:400, color:C.ink, lineHeight:1 }}>
                Smart<em style={{ fontStyle:'italic', color:C.crimson }}>ious</em>
              </div>
              <div style={{ fontSize:9.5, color:C.crimson, letterSpacing:'.14em', textTransform:'uppercase', marginTop:4, fontWeight:700 }}>Parent Portal</div>
            </div>
          )}
        </div>

        {/* Collapse toggle */}
        <button onClick={()=>setCollapsed(c=>!c)} style={{ position:'absolute', top:24, right:-13, width:26, height:26, borderRadius:'50%', background:C.white, border:`1px solid ${C.s200}`, boxShadow:'0 2px 8px rgba(0,0,0,.06)', display:isMobile?'none':'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', zIndex:60 }}>
          <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke={C.s500} strokeWidth="2.5" strokeLinecap="round" style={{ transform:collapsed?'rotate(180deg)':'none', transition:'transform .25s' }}>
            <path d="M15 18l-6-6 6-6"/>
          </svg>
        </button>

        {/* Nav */}
        <nav style={{ flex:1, paddingTop:14, paddingBottom:8, overflowY:'auto', scrollbarWidth:'thin' }}>
          {NAV_SECTIONS.map((s,si)=>(
            <div key={si} style={{ marginBottom:18 }}>
              {!collapsed&&<div style={{ fontSize:10, fontWeight:700, color:C.crimson, letterSpacing:'.14em', textTransform:'uppercase', padding:'0 22px 8px' }}>{s.section}</div>}
              {s.items.map(item=>{
                const active = page===item.id
                return (
                  <div key={item.id} data-haptic="select" onClick={()=>go(item.id)} title={collapsed?item.label:undefined}
                    style={{ position:'relative', display:'flex', alignItems:'center', gap:collapsed?0:12, padding:collapsed?'11px 0':'10px 22px', margin:'2px 12px', borderRadius:8, cursor:'pointer', background:active?C.goldPale:'transparent', color:active?C.crimson:C.s700, fontWeight:active?600:500, fontSize:13.5, transition:'background .15s', justifyContent:collapsed?'center':'flex-start' }}
                    onMouseEnter={e=>{ if(!active) e.currentTarget.style.background='#FAF7F4' }}
                    onMouseLeave={e=>{ if(!active) e.currentTarget.style.background='transparent' }}>
                    {active&&!collapsed&&<div style={{ position:'absolute', left:-12, top:8, bottom:8, width:3, borderRadius:'0 3px 3px 0', background:C.gold, boxShadow:`0 0 8px ${C.gold}60` }}/>}
                    <div style={{ width:26, height:26, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                      <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke={active?C.crimson:C.s500} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d={item.icon}/>
                      </svg>
                    </div>
                    {!collapsed&&(
                      <>
                        <span style={{ flex:1, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{item.label}</span>
                        {item.live&&<span style={{ width:6, height:6, borderRadius:'50%', background:'#22C55E', display:'inline-block' }}/>}
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </nav>

        {/* Child selector */}
        {!collapsed&&children.length>0&&(
          <div style={{ padding:'10px 14px', borderTop:`1px solid ${C.s100}` }}>
            <div style={{ fontSize:10, fontWeight:700, color:C.crimson, textTransform:'uppercase', letterSpacing:'.08em', marginBottom:6 }}>
              {children.length>1?'Viewing':'Child'}
            </div>
            {children.length>1?(
              <select value={selectedChild?._id||''} onChange={e=>setSelectedChild(children.find(c=>String(c._id)===e.target.value))}
                style={{ width:'100%', padding:'7px 9px', borderRadius:8, border:`1px solid ${C.line}`, fontSize:13, fontFamily:'inherit', fontWeight:600, background:'#fff', color:C.ink }}>
                {children.map(c=><option key={c._id} value={c._id}>{c.firstName} {c.lastName}</option>)}
              </select>
            ):(
              <div style={{ fontSize:13.5, fontWeight:700, color:C.ink }}>{children[0]?.firstName} {children[0]?.lastName}</div>
            )}
            <button onClick={()=>setLinkModal(true)} style={{ marginTop:8, width:'100%', padding:'7px', borderRadius:7, border:`1px dashed ${C.line}`, background:'transparent', color:C.s500, fontSize:12, cursor:'pointer', fontWeight:600 }}>
              + Link another student
            </button>
          </div>
        )}

        {/* User card */}
        <div style={{ flexShrink:0, padding:collapsed?'12px 0 0':'12px 14px', borderTop:`1px solid ${C.s100}` }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, padding:collapsed?'8px 0':'8px', borderRadius:10, background:C.cream, border:`1px solid ${C.s200}`, justifyContent:collapsed?'center':'flex-start' }}>
            <div style={{ width:34, height:34, borderRadius:'50%', background:`linear-gradient(135deg,${C.crimson},${C.crimsonD})`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              <span style={{ color:'#F0CC5A', fontSize:11, fontWeight:700 }}>{initials}</span>
            </div>
            {!collapsed&&(
              <div style={{ minWidth:0, flex:1 }}>
                <div style={{ fontSize:12.5, fontWeight:700, color:C.ink, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{parentName}</div>
                <div style={{ fontSize:10.5, color:C.s500, marginTop:2 }}>Parent</div>
              </div>
            )}
          </div>
          <div onClick={()=>{ localStorage.removeItem('sm_token'); localStorage.removeItem('sm_user'); window.location.href='/login' }}
            style={{ marginTop:4, padding:collapsed?'10px 0':'9px 12px', borderRadius:8, cursor:'pointer', display:'flex', alignItems:'center', gap:8, fontSize:12, color:C.s500, fontWeight:500, justifyContent:collapsed?'center':'flex-start', transition:'all .15s', marginBottom:10 }}
            onMouseEnter={e=>{ e.currentTarget.style.background='#FAF7F4'; e.currentTarget.style.color=C.crimson }}
            onMouseLeave={e=>{ e.currentTarget.style.background='transparent'; e.currentTarget.style.color=C.s500 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            {!collapsed&&<span>Log out</span>}
          </div>
        </div>

        <style>{`
          @keyframes fadeIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
          .card{background:#fff;border:1px solid #E8E2D6;border-radius:12px;}
          .kpi{background:#fff;border:1px solid #E8E2D6;border-radius:12px;padding:16px 18px;transition:all .18s;}
          .kpi:hover{border-color:#7D1025;transform:translateY(-2px);box-shadow:0 12px 28px rgba(125,16,37,.08);}
          .tbl{width:100%;border-collapse:collapse;}
          .tbl thead th{padding:9px 14px;text-align:left;font-size:10.5px;font-weight:700;color:#7D1025;text-transform:uppercase;letter-spacing:.06em;background:#FBFAF5;border-bottom:1.5px solid #E8E2D6;}
          .tbl tbody tr{border-top:1px solid #E8E2D6;}
          .tbl tbody tr:hover{background:#FBFAF5;}
          .tbl td{padding:10px 14px;}
          select,input,textarea,option{color:#1A0F0E!important;}
          select option{background:#fff;}
        `}</style>
      </aside>
      {isMobile && drawer && <div className="sm-scrim" onClick={()=>setDrawer(false)}/>}

      {/* ══ MAIN ══ */}
      <div style={{ flex:1, display:'flex', flexDirection:'column', minWidth:0, overflow:'hidden', background:C.cream }}>

        {/* Top bar */}
        <div style={{ position:'sticky', top:0, zIndex:30, background:'rgba(251,250,245,.9)', backdropFilter:'saturate(180%) blur(20px)', WebkitBackdropFilter:'saturate(180%) blur(20px)', borderBottom:`1px solid ${C.s100}`, padding:isMobile?'10px 14px':'13px 28px', display:'flex', alignItems:'center', gap:isMobile?12:20, minHeight:60, flexShrink:0 }}>
          {isMobile && (
            <button type="button" aria-label="Menu" data-haptic="light" onClick={()=>setDrawer(true)}
              style={{ width:40, height:40, borderRadius:12, border:`1px solid ${C.s200}`, background:'#fff', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, cursor:'pointer' }}>
              <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke={C.crimson} strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h10"/></svg>
            </button>
          )}
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:10, fontWeight:700, color:C.crimson, letterSpacing:'.14em', textTransform:'uppercase', marginBottom:3 }}>Parent Portal</div>
            <div style={{ fontFamily:"'Source Serif 4',Georgia,serif", fontSize:22, fontWeight:400, color:C.ink, lineHeight:1.2 }}>
              {PAGE_TITLES[page]||'Dashboard'}
              {selectedChild&&<span style={{ fontSize:14, fontWeight:400, color:C.s500, marginLeft:12, display:isMobile?'none':'inline' }}>— {selectedChild.firstName} {selectedChild.lastName}</span>}
            </div>
          </div>
          {children.length===0&&(
            <button onClick={()=>setLinkModal(true)} style={{ background:C.crimson, color:'#fff', border:'none', padding:'8px 18px', borderRadius:8, fontSize:13, fontWeight:700, cursor:'pointer' }}>
              Link a student
            </button>
          )}
          <div style={{ width:36, height:36, borderRadius:'50%', background:`linear-gradient(135deg,${C.crimson},${C.crimsonD})`, display:'flex', alignItems:'center', justifyContent:'center', border:`2px solid ${C.gold}40` }}>
            <span style={{ color:'#F0CC5A', fontSize:12, fontWeight:700 }}>{initials}</span>
          </div>
        </div>

        <ReviewPrompt role="parent" onShareStory={() => setPage('story')} />
        {/* Content */}
        <div key={isMobile ? page : undefined} className={isMobile ? 'sm-page-in' : undefined} style={{ flex:1, overflowY:'auto', WebkitOverflowScrolling:'touch', padding:isMobile?'16px 14px calc(96px + env(safe-area-inset-bottom))':'24px 28px', maxWidth:1400, margin:'0 auto', width:'100%', boxSizing:'border-box', animation:isMobile?undefined:'fadeIn .25s ease' }}>
          {kidsError && !selectedChild ? (
            <div style={{ maxWidth:520, margin:'60px auto', textAlign:'center', color:C.ink }}>
              <div style={{ fontSize:16, fontWeight:700, marginBottom:8 }}>Your portal could not load</div>
              <div style={{ fontSize:13.5, color:C.s500, marginBottom:16 }}>{kidsError}</div>
              <button onClick={loadChildren} style={{ background:C.crimson, color:'#fff', border:'none', padding:'9px 20px', borderRadius:8, fontSize:13, fontWeight:700, cursor:'pointer' }}>Try again</button>
            </div>
          ) : !selectedChild&&page!=='messages'&&page!=='programme'&&page!=='tutor'&&page!=='story' ? (
            <NoChildLinked onLink={()=>setLinkModal(true)}/>
          ) : (
            <SectionBoundary key={page + ':' + (selectedChild?._id || '')} onHome={() => setPage('dashboard')}>
              {page==='dashboard'  && <ParentDashboard   child={selectedChild} showToast={showToast} setPage={setPage}/>}
              {page==='reports'    && <ParentReports      child={selectedChild} showToast={showToast}/>}
              {page==='homework'   && <ParentHomework     child={selectedChild} showToast={showToast}/>}
              {page==='story'      && <StoryVideos role="parent" toast={{ ok: m => showToast(m, 'ok'), error: m => showToast(m, 'error') }}/>}
              {page==='ib'         && <IbWorkspace mode="parent" key={selectedChild?._id} childId={selectedChild?._id} toast={{ ok: m => showToast(m, 'ok'), error: m => showToast(m, 'error') }}/>}
              {page==='results'    && <ParentResults      child={selectedChild} showToast={showToast}/>}
              {page==='attendance' && <ParentAttendance   child={selectedChild} showToast={showToast}/>}
              {page==='timetable'  && <><UpcomingClosures /><ParentTimetable    child={selectedChild}/></>}
              {page==='rateteacher'&& <ParentRateTeachers child={selectedChild} showToast={showToast}/>}
              {page==='fees'       && <ParentFees         child={selectedChild} showToast={showToast}/>}
              {page==='documents'  && <AdmissionDocuments key={selectedChild?._id} studentId={selectedChild?._id} toast={{ ok: m => showToast(m, 'ok'), error: m => showToast(m, 'error') }}/>}
              {page==='lessons'    && <ParentLessons      child={selectedChild}/>}
              {page==='lessonplan' && selectedChild && <LessonPlan key={selectedChild._id} studentId={selectedChild._id} />}
              {page==='messages' && (<>
                <MessagesHub meId={user?._id} role="parent" />
                <ParentMessages     user={user} showToast={showToast}/>
              </>)}              {page==='settings'   && (<>
                <PSection tag="Parent Portal" title="Notification" em="Settings" sub="Choose which emails Smartious sends you. Changes apply immediately." />
                <EmailPrefsCard />
              </>)}
              {page==='community'  && <CommunityChatView  user={user} toast={{ ok: m => showToast(m,'ok'), error: m => showToast(m,'error') }}/>}
              {page==='programme'  && <ParentProgramme    child={selectedChild}/>}
              {page==='tutor'      && <ParentTutor        child={selectedChild}/>}
            </SectionBoundary>
          )}
        </div>
      </div>

      {isMobile && <MobileTabBar tabs={PARENT_TABS} page={page} setPage={go} onMore={()=>setDrawer(true)}/>}

      {/* ── Link student modal ── */}
      {linkModal&&(
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}
          onClick={()=>setLinkModal(false)}>
          <div style={{ background:'#fff', borderRadius:14, padding:26, maxWidth:400, width:'100%', boxShadow:'0 20px 60px rgba(0,0,0,.25)' }}
            onClick={e=>e.stopPropagation()}>
            <div style={{ fontSize:16, fontWeight:800, color:C.s900, marginBottom:4 }}>Link a student</div>
            <div style={{ fontSize:13, color:C.s500, marginBottom:20, lineHeight:1.6 }}>
              Enter your child's admission number to link them to your account. Contact the school if you need help finding it.
            </div>
            <label style={{ fontSize:11, fontWeight:700, color:C.crimson, textTransform:'uppercase', letterSpacing:'.05em', marginBottom:5, display:'block' }}>Admission number</label>
            <input value={linkAdm} onChange={e=>setLinkAdm(e.target.value)}
              onKeyDown={e=>e.key==='Enter'&&linkStudent()}
              placeholder="e.g. SM-2024-001"
              style={{ width:'100%', padding:'10px 12px', borderRadius:8, border:`1.5px solid ${C.line}`, fontSize:14, fontFamily:'inherit', boxSizing:'border-box', marginBottom:16, color:C.ink }}/>
            <div style={{ display:'flex', gap:10 }}>
              <button onClick={linkStudent} disabled={linking} style={{ flex:1, background:linking?C.s300:C.crimson, color:'#fff', border:'none', padding:'11px', borderRadius:8, fontSize:13, fontWeight:700, cursor:linking?'not-allowed':'pointer' }}>
                {linking?'Linking...':'Link student'}
              </button>
              <button onClick={()=>setLinkModal(false)} style={{ background:'transparent', border:`1.5px solid ${C.line}`, color:C.s500, padding:'11px 18px', borderRadius:8, fontSize:13, cursor:'pointer' }}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast&&(
        <div style={{ position:'fixed', bottom:24, right:24, padding:'13px 20px', borderRadius:10, background:toast.type==='err'?'#FEE2E2':'#D1FAE5', color:toast.type==='err'?'#991B1B':'#065F46', fontSize:13, fontWeight:600, boxShadow:'0 8px 24px rgba(0,0,0,.12)', zIndex:99999, animation:'fadeIn .2s ease' }}>
          {toast.msg}
        </div>
      )}
    </div>
  )
}

// ── No child linked placeholder ───────────────────────────
// One section failing (bad data, a bug) shows a message in that section
// instead of blanking the whole portal; the menu keeps working.
class SectionBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) {
    console.error('[parent portal] section crashed:', error, info)
    try { window.__smReportError?.('parent-section-crash', error && error.message, (error && error.stack || '') + ' | ' + (info?.componentStack || '').slice(0, 300)) } catch (x) { /* noop */ }
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div style={{ maxWidth:560, margin:'40px auto', background:'#fff', border:`1px solid ${C.line}`, borderRadius:12, padding:22, color:C.ink }}>
        <div style={{ fontSize:16, fontWeight:700, marginBottom:6 }}>This section could not be shown</div>
        <div style={{ fontSize:13, color:C.s500, marginBottom:12 }}>The rest of the portal still works from the menu. If this keeps happening, tell the school and mention the message below.</div>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
          <button onClick={() => this.setState({ error: null })} style={{ background:C.crimson, color:'#fff', border:'none', padding:'8px 16px', borderRadius:8, fontSize:13, fontWeight:700, cursor:'pointer' }}>Try again</button>
          <button onClick={() => { this.setState({ error: null }); this.props.onHome?.() }} style={{ background:'#fff', color:C.crimson, border:`1px solid ${C.crimson}`, padding:'8px 16px', borderRadius:8, fontSize:13, fontWeight:700, cursor:'pointer' }}>Go to dashboard</button>
        </div>
        <pre style={{ marginTop:12, whiteSpace:'pre-wrap', fontSize:11.5, color:C.s500, background:'#F8F2E6', borderRadius:8, padding:10 }}>{String(this.state.error)}</pre>
      </div>
    )
  }
}

function NoChildLinked({ onLink }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', minHeight:400, textAlign:'center' }}>
      <div style={{ width:72, height:72, borderRadius:'50%', background:'#FBF6E3', border:`2px solid ${C.gold}40`, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:20 }}>
        <svg width="32" height="32" fill="none" viewBox="0 0 24 24" stroke={C.gold} strokeWidth="1.5" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
      </div>
      <div style={{ fontFamily:"'Source Serif 4',Georgia,serif", fontSize:24, color:C.ink, marginBottom:8 }}>No student linked yet</div>
      <div style={{ fontSize:13.5, color:C.s500, maxWidth:400, lineHeight:1.65, marginBottom:24 }}>
        Link your child's account using their admission number to view their progress, timetable, and fees.
      </div>
      <button onClick={onLink} style={{ background:C.crimson, color:'#fff', border:'none', padding:'12px 28px', borderRadius:9, fontSize:14, fontWeight:700, cursor:'pointer' }}>
        Link a student now
      </button>
    </div>
  )
}

// ── Shared premium PDF opener (blob, popup-safe) ────────
async function openPdfBlob(path, showToast, failMsg) {
  const w = window.open('', '_blank')
  if (!w) { showToast?.('Please allow pop-ups to view the document.', 'err'); return }
  try {
    const res = await api.get(path, { responseType: 'blob' })
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
    w.location.href = url
  } catch { w.close(); showToast?.(failMsg, 'err') }
}

// ── Parent Dashboard ──────────────────────────────────────
function ParentDashboard({ child, showToast, setPage }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!child?._id) return
    Promise.allSettled([
      api.get('/parent/children/'+child._id+'/reports'),
      api.get('/parent/children/'+child._id+'/fees'),
      api.get('/parent/children/'+child._id+'/timetable'),
      api.get('/parent/children/'+child._id+'/homework'),
    ]).then(([rep, fee, tt, hw]) => {
      setData({
        rep:  rep.status==='fulfilled'  ? rep.value.data?.data  : null,
        fee:  fee.status==='fulfilled'  ? fee.value.data?.data  : null,
        tt:   tt.status==='fulfilled'   ? tt.value.data?.data?.entries||[] : [],
        hw:   hw.status==='fulfilled'   ? hw.value.data?.data?.homeworks||[] : [],
      })
    }).finally(()=>setLoading(false))
  }, [child?._id])

  if (loading) return <Spinner/>
  if (!data) return null

  const now = new Date()
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
  const today = DAYS[now.getDay()]
  const nowMins = now.getHours()*60+now.getMinutes()
  const toMins = h => { const [hh,mm]=String(h||'0:0').split(':').map(Number); return (hh||0)*60+(mm||0) }
  const todayClasses = (data.tt||[]).filter(e=>e.dayOfWeek===today).sort((a,b)=>toMins(a.startTime)-toMins(b.startTime))
  const nextClass = todayClasses.find(e=>toMins(e.startTime)>nowMins)
  const liveClass = todayClasses.find(e=>nowMins>=toMins(e.startTime)&&nowMins<toMins(e.endTime))

  const overall = data.rep?.overallAvg
  const att     = data.rep?.attSummary
  const billing = data.fee?.billing

  return (
    <>
      {/* Hero banner */}
      <div style={{ background:`linear-gradient(135deg,${C.crimson},${C.crimsonD})`, borderRadius:16, overflow:'hidden', marginBottom:20, boxShadow:'0 8px 32px rgba(125,16,37,.2)' }}>
        <div style={{ padding:'24px 28px', display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:16 }}>
          <div>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:'.18em', textTransform:'uppercase', color:'rgba(255,255,255,.5)', marginBottom:8 }}>
              {new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}
            </div>
            <div style={{ fontFamily:"'Source Serif 4',Georgia,serif", fontSize:26, color:'#fff', marginBottom:4 }}>
              {child.firstName} {child.lastName}
            </div>
            <div style={{ fontSize:13, color:'rgba(255,255,255,.65)' }}>{child.curriculum} · {child.gradeLevel} · {child.programme||'Homeschool'}</div>
          </div>
          {liveClass ? (
            <div style={{ background:'rgba(34,197,94,.15)', border:'1px solid rgba(34,197,94,.3)', borderRadius:12, padding:'14px 20px', textAlign:'center' }}>
              <div style={{ fontSize:10, fontWeight:700, color:'#4ADE80', letterSpacing:'.1em', textTransform:'uppercase', marginBottom:4 }}>Live now</div>
              <div style={{ fontSize:16, fontWeight:800, color:'#fff' }}>{liveClass.subject}</div>
              <div style={{ fontSize:11, color:'rgba(255,255,255,.55)', marginTop:2 }}>{fmtT(liveClass.startTime)} – {fmtT(liveClass.endTime)}</div>
            </div>
          ) : nextClass ? (
            <div style={{ background:'rgba(255,255,255,.08)', border:'1px solid rgba(255,255,255,.15)', borderRadius:12, padding:'14px 20px', textAlign:'center' }}>
              <div style={{ fontSize:10, fontWeight:700, color:C.gold, letterSpacing:'.1em', textTransform:'uppercase', marginBottom:4 }}>Next class</div>
              <div style={{ fontSize:16, fontWeight:800, color:'#fff' }}>{nextClass.subject}</div>
              <div style={{ fontSize:11, color:'rgba(255,255,255,.55)', marginTop:2 }}>{fmtT(nextClass.startTime)}</div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Announcements broadcast */}
      <AnnouncementsStrip onNavigate={(mod) => {
        const map = { timetable: 'timetable', lessons: 'lessons', homework: 'homework', results: 'results', reports: 'reports', attendance: 'attendance', messages: 'messages', settings: 'settings', exams: 'results', curriculum: 'reports' }
        if (map[mod]) setPage(map[mod])
      }} />

      {/* KPIs */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(160px,1fr))', gap:12, marginBottom:20 }}>
        {[
          { label:'Overall average', val:overall!==null?overall+'%':'—', color:overall!==null?gc(overall):C.s400 },
          { label:'Attendance rate', val:att?.rate!=null?att.rate+'%':'—', sub: att?.scheduled ? `attended ${att.attended} of ${att.scheduled} lessons` : undefined, color:att?.rate>=80?'#065F46':att?.rate>=60?'#D97706':'#991B1B' },
          { label:'Exams completed', val:data.rep?.examResults?.length||0, color:C.s900 },
          { label:'Homework pending', val:(data.hw||[]).filter(h=>!h.submission||h.submission.status==='in_progress').length, color:C.crimson },
          { label:'Classes today',   val:todayClasses.length, color:C.crimson },
          { label:'Fee status', val:billing?.status==='overdue'?'Overdue':billing?.status==='due-soon'?'Due soon':billing?.status==='current'?'Current':'—',
            color:billing?.status==='overdue'?'#991B1B':billing?.status==='due-soon'?'#D97706':'#065F46' },
        ].map(k=>(
          <div key={k.label} className="kpi">
            <div style={{ fontSize:10, fontWeight:700, color:C.s400, textTransform:'uppercase', letterSpacing:'.07em', marginBottom:5 }}>{k.label}</div>
            <div style={{ fontSize:22, fontWeight:800, color:k.color, lineHeight:1 }}>{k.val}</div>
            {k.sub && <div style={{ fontSize:11, color:C.s500, marginTop:5 }}>{k.sub}</div>}
          </div>
        ))}
      </div>

      {/* Recent exams + today timetable */}
      <div style={{ display:'grid', gridTemplateColumns:'1fr 320px', gap:16 }}>
        {/* Recent exams */}
        <div className="card" style={{ overflow:'hidden' }}>
          <div style={{ padding:'14px 18px', borderBottom:`1px solid ${C.line}`, fontWeight:800, fontSize:13, color:C.s900 }}>Recent exam results</div>
          {!(data.rep?.examResults?.length) ? (
            <div style={{ padding:30, textAlign:'center', color:C.s400, fontSize:13 }}>No exam results yet.</div>
          ) : (
            <table className="tbl"><thead><tr>
              {['Subject','Type','Score','Grade','Date'].map(h=><th key={h}>{h}</th>)}
            </tr></thead><tbody>
              {data.rep.examResults.slice(0,6).map(e=>(
                <tr key={e._id}>
                  <td style={{ fontWeight:600 }}>{e.subject}</td>
                  <td><span style={{ padding:'2px 8px', borderRadius:99, fontSize:10.5, fontWeight:700, background:e.type==='end-term'?'#FDE7EC':'#DBEAFE', color:e.type==='end-term'?C.crimson:'#1E40AF' }}>{e.type==='end-term'?'End-term':'Weekly'}</span></td>
                  <td style={{ fontWeight:800, color:gc(e.score) }}>{e.score}%</td>
                  <td><span style={{ padding:'2px 8px', borderRadius:99, fontSize:11, fontWeight:800, background:gc(e.score)+'15', color:gc(e.score) }}>{e.grade}</span></td>
                  <td style={{ fontSize:12, color:C.s500 }}>{fmtD(e.date)}</td>
                </tr>
              ))}
            </tbody></table>
          )}
        </div>

        {/* Today timetable */}
        <div className="card" style={{ overflow:'hidden' }}>
          <div style={{ padding:'14px 18px', borderBottom:`1px solid ${C.line}`, fontWeight:800, fontSize:13, color:C.s900 }}>Today's schedule</div>
          {todayClasses.length===0?(
            <div style={{ padding:24, textAlign:'center', color:C.s400, fontSize:13 }}>No classes today.</div>
          ):(
            <div>
              {todayClasses.map(e=>{
                const live = nowMins>=toMins(e.startTime)&&nowMins<toMins(e.endTime)
                return (
                  <div key={e._id} style={{ display:'flex', gap:12, padding:'11px 16px', borderBottom:`1px solid ${C.s100}`, background:live?'#F0FDF4':undefined }}>
                    <div style={{ textAlign:'right', flexShrink:0, minWidth:54 }}>
                      <div style={{ fontSize:12, fontWeight:700, color:C.crimson }}>{fmtT(e.startTime)}</div>
                      <div style={{ fontSize:10, color:C.s400 }}>{fmtT(e.endTime)}</div>
                    </div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:13, fontWeight:700, color:C.ink }}>{e.subject}</div>
                      {e.teacherId&&<div style={{ fontSize:11.5, color:C.s500 }}>{e.teacherId.firstName} {e.teacherId.lastName}</div>}
                    </div>
                    {live&&<span style={{ fontSize:10, fontWeight:800, color:'#fff', background:'#22C55E', padding:'2px 8px', borderRadius:99, alignSelf:'center' }}>LIVE</span>}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </>
  )
}

// ── Parent Reports ────────────────────────────────────────
function ParentReports({ child, showToast }) {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab,     setTab]     = useState('exams') // exams | homework | formal
  const [filters, setFilters] = useState({ from:'', to:'' })

  const load = useCallback(() => {
    if (!child?._id) return
    setLoading(true)
    const params = {}
    if (filters.from) params.from = filters.from
    if (filters.to)   params.to   = filters.to
    Promise.allSettled([
      api.get('/parent/children/'+child._id+'/reports', { params }),
      api.get('/weekly-reports/student/'+child._id),
    ]).then(([repRes, wkRes]) => {
      const base    = repRes.status==='fulfilled' ? repRes.value.data?.data : null
      const weekly  = wkRes.status==='fulfilled'  ? (wkRes.value.data?.data?.reports||[]) : []
      setData(base ? { ...base, weeklyReports: weekly } : { weeklyReports: weekly })
    }).catch(e=>showToast('Failed to load reports.','err'))
    .finally(()=>setLoading(false))
  }, [child?._id, filters])

  useEffect(()=>{ load() },[load])

  if (loading) return <Spinner/>
  if (!data) return null

  const overall = data.overallAvg
  const att     = data.attSummary

  const SUBJ_COLS = {'Mathematics':'#8B1A2E','Maths':'#8B1A2E','Physics':'#1E3A8A','Chemistry':'#166534','Biology':'#7C2D12','English':'#6B21A8','English Language':'#6B21A8','History':'#92400E','Geography':'#0F766E','Computer Science':'#1F2937','Business Studies':'#7E22CE','Economics':'#9F1239'}
  const colFor = s => SUBJ_COLS[s]||'#8B1A2E'

  const openReport = (id) => openPdfBlob('/reports/'+id+'/pdf', showToast, 'Could not open the report PDF.')

  const openWeeklyReport = (id) => openPdfBlob('/weekly-reports/'+id+'/pdf', showToast, 'Could not open the weekly report PDF.')

  return (
    <>
      <PSection tag="Parent Portal" title="Academic" em="Reports"
        sub={`${child.firstName}'s performance across weekly tests, assignments, and end-of-term examinations.`}/>

      {/* Date filter */}
      <div style={{ display:'flex', gap:8, marginBottom:18, alignItems:'center', background:'#fff', border:`1px solid ${C.line}`, borderRadius:10, padding:'12px 14px' }}>
        <span style={{ fontSize:12, color:C.s500 }}>From</span>
        <input type="date" value={filters.from} onChange={e=>setFilters(p=>({...p,from:e.target.value}))}
          style={{ padding:'7px 10px', borderRadius:7, border:`1.5px solid ${C.line}`, fontSize:12.5, fontFamily:'inherit', color:C.ink }}/>
        <span style={{ fontSize:12, color:C.s500 }}>to</span>
        <input type="date" value={filters.to} onChange={e=>setFilters(p=>({...p,to:e.target.value}))}
          style={{ padding:'7px 10px', borderRadius:7, border:`1.5px solid ${C.line}`, fontSize:12.5, fontFamily:'inherit', color:C.ink }}/>
        <button onClick={load} style={{ background:C.crimson, color:'#fff', border:'none', padding:'7px 16px', borderRadius:7, fontSize:12.5, fontWeight:700, cursor:'pointer' }}>Apply</button>
        <button onClick={()=>{ setFilters({from:'',to:''}); setTimeout(load,50) }} style={{ background:'transparent', border:`1px solid ${C.line}`, color:C.s500, padding:'7px 12px', borderRadius:7, fontSize:12, cursor:'pointer' }}>Reset</button>
      </div>

      {child?._id && <PredictedGradesCard base={'/predicted/student/'+child._id} toast={{ error: (m) => showToast?.(m, 'err') }} />}

      {/* KPIs */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(140px,1fr))', gap:12, marginBottom:20 }}>
        {[
          { label:'Overall avg',    val:overall!==null?overall+'%':'—',  color:overall!==null?gc(overall):C.s400 },
          { label:'Exams done',     val:data.examResults?.length||0,      color:C.s900 },
          { label:'Attendance',     val:att?.rate!=null?att.rate+'%':'—', color:att?.rate>=80?'#065F46':att?.rate>=60?'#D97706':'#991B1B' },
          { label:'Lessons attended', val:att?.scheduled ? `${att.attended||0} of ${att.scheduled}` : '—', color:'#065F46' },
          { label:'Lessons missed', val:att?.absent||0,                    color:att?.absent>0?'#991B1B':C.s400 },
          { label:'Formal reports', val:data.formalReports?.length||0,     color:C.crimson },
        ].map(k=>(
          <div key={k.label} className="kpi">
            <div style={{ fontSize:10, fontWeight:700, color:C.s400, textTransform:'uppercase', letterSpacing:'.07em', marginBottom:5 }}>{k.label}</div>
            <div style={{ fontSize:22, fontWeight:800, color:k.color, lineHeight:1 }}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Subject averages */}
      {data.subjectAverages?.length>0&&(
        <div className="card" style={{ padding:18, marginBottom:16 }}>
          <div style={{ fontSize:12, fontWeight:800, color:C.s900, marginBottom:14 }}>Subject performance</div>
          <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
            {data.subjectAverages.map(s=>(
              <div key={s.subject}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:5 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <div style={{ width:10, height:10, borderRadius:2, background:colFor(s.subject), flexShrink:0 }}/>
                    <span style={{ fontSize:13, fontWeight:600, color:C.ink }}>{s.subject}</span>
                    <span style={{ fontSize:11, color:C.s400 }}>{s.count} exam{s.count>1?'s':''}</span>
                  </div>
                  <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                    <span style={{ padding:'1px 8px', borderRadius:99, fontSize:11, fontWeight:800, background:gc(s.avg)+'15', color:gc(s.avg) }}>{s.grade}</span>
                    <span style={{ fontSize:13, fontWeight:800, color:gc(s.avg) }}>{s.avg}%</span>
                  </div>
                </div>
                <div style={{ height:6, background:'#F3F4F6', borderRadius:99 }}>
                  <div style={{ width:s.avg+'%', height:'100%', background:colFor(s.subject), borderRadius:99, transition:'width .5s' }}/>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div style={{ display:'flex', border:`1.5px solid ${C.line}`, borderRadius:8, overflow:'hidden', marginBottom:14, width:'fit-content' }}>
        {[['exams','Weekly Exams'],['homework','Assignments'],['formal','End-term Reports']].map(([t,l])=>(
          <button key={t} onClick={()=>setTab(t)} style={{ padding:'8px 16px', border:'none', cursor:'pointer', fontSize:12.5, fontWeight:600, background:tab===t?C.crimson:'#fff', color:tab===t?'#fff':C.s500, borderRight:`1px solid ${C.line}` }}>{l}</button>
        ))}
      </div>

      {tab==='exams'&&(
        <div className="card" style={{ overflow:'hidden' }}>
          {/* Weekly teacher reports */}
          {(data.weeklyReports||[]).length>0&&(
            <>
              <div style={{ padding:'12px 18px', fontWeight:800, fontSize:12, color:C.s900, borderBottom:`1px solid ${C.s100}`, background:'#FBFAF5' }}>Weekly reports from teachers</div>
              <table className="tbl"><thead><tr>{['Student','Subject','Week / Period','Score','Teacher','Date',''].map(h=><th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {(data.weeklyReports||[]).map(r=>(
                  <tr key={r._id}>
                    <td style={{ fontWeight:700 }}>{r.studentName}</td>
                    <td>{r.subject}</td>
                    <td style={{ fontSize:12, color:C.s500 }}>{r.week||'—'} · {r.period}</td>
                    <td style={{ fontWeight:800, color:r.overallAverage!==null?gc(r.overallAverage):C.s400 }}>
                      {r.overallAverage!==null?r.overallAverage+'% ('+r.meanGrade+')':'—'}
                    </td>
                    <td style={{ fontSize:12, color:C.s500 }}>{r.teacherName||'—'}</td>
                    <td style={{ fontSize:12, color:C.s500 }}>{fmtD(r.updatedAt)}</td>
                    <td>
                      <button onClick={()=>openWeeklyReport(r._id)} style={{ background:C.crimson, color:'#fff', border:'none', padding:'5px 12px', borderRadius:6, fontSize:11.5, fontWeight:700, cursor:'pointer' }}>
                        View / Print
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody></table>
            </>
          )}
          {/* Exam results */}
          {!data.examResults?.length&&!(data.weeklyReports||[]).length&&<div style={{ padding:30, textAlign:'center', color:C.s400, fontSize:13 }}>No reports yet.</div>}
          {data.examResults?.length>0&&(
            <>
              <div style={{ padding:'12px 18px', fontWeight:800, fontSize:12, color:C.s900, borderBottom:`1px solid ${C.s100}`, background:'#FBFAF5', borderTop:`1px solid ${C.line}` }}>Exam results</div>
              <table className="tbl"><thead><tr>{['Exam','Subject','Type','Score','Grade','Date'].map(h=><th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {data.examResults.map(e=>(
                  <tr key={e._id}>
                    <td style={{ fontWeight:600 }}>{e.title}</td>
                    <td style={{ color:C.s600 }}>{e.subject}</td>
                    <td><span style={{ padding:'2px 8px', borderRadius:99, fontSize:10.5, fontWeight:700, background:'#DBEAFE', color:'#1E40AF' }}>Weekly</span></td>
                    <td style={{ fontWeight:800, color:gc(e.score) }}>{e.score}%</td>
                    <td><span style={{ padding:'2px 8px', borderRadius:99, fontSize:11, fontWeight:800, background:gc(e.score)+'15', color:gc(e.score) }}>{e.grade}</span></td>
                    <td style={{ fontSize:12, color:C.s500 }}>{fmtD(e.date)}</td>
                  </tr>
                ))}
              </tbody></table>
            </>
          )}
        </div>
      )}

      {tab==='homework'&&(
        <div className="card" style={{ overflow:'hidden' }}>
          {!data.hwResults?.length?<div style={{ padding:30, textAlign:'center', color:C.s400, fontSize:13 }}>No assignment submissions yet.</div>:(
            <table className="tbl"><thead><tr>{['Assignment','Subject','Status','Score','Due','Submitted'].map(h=><th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {data.hwResults.map(h=>(
                <tr key={h._id}>
                  <td style={{ fontWeight:600 }}>{h.title||'—'}</td>
                  <td style={{ color:C.s600 }}>{h.subject||'—'}</td>
                  <td><span style={{ padding:'2px 8px', borderRadius:99, fontSize:10.5, fontWeight:700, background:h.status==='graded'?'#D1FAE5':h.status==='submitted'?'#DBEAFE':'#FEF3C7', color:h.status==='graded'?'#065F46':h.status==='submitted'?'#1E40AF':'#D97706' }}>{h.status}</span></td>
                  <td style={{ fontWeight:700, color:h.score!=null?gc(h.score):C.s400 }}>{h.score!=null?h.score+'%':'—'}</td>
                  <td style={{ fontSize:12, color:C.s500 }}>{fmtD(h.dueDate)}</td>
                  <td style={{ fontSize:12, color:C.s500 }}>{fmtD(h.submittedAt)}</td>
                </tr>
              ))}
            </tbody></table>
          )}
        </div>
      )}

      {tab==='formal'&&(
        <div className="card" style={{ overflow:'hidden' }}>
          {!data.formalReports?.length?<div style={{ padding:40, textAlign:'center', color:C.s400, fontSize:13 }}>No end-of-term reports published yet.</div>:(
            <table className="tbl"><thead><tr>{['Period','Curriculum','Grade','Mean grade','Overall avg',''].map(h=><th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {data.formalReports.map(r=>(
                <tr key={r._id}>
                  <td style={{ fontWeight:700 }}>Term {r.term} · {r.academicYear}</td>
                  <td>{r.curriculum}</td>
                  <td>{r.yearGrade}</td>
                  <td><span style={{ padding:'2px 10px', borderRadius:99, fontSize:13, fontWeight:800, background:gc(r.overallAverage||0)+'15', color:gc(r.overallAverage||0) }}>{r.meanGrade||'—'}</span></td>
                  <td style={{ fontWeight:800, color:gc(r.overallAverage||0) }}>{r.overallAverage!==null?r.overallAverage+'%':'—'}</td>
                  <td><button onClick={()=>openReport(r._id)} style={{ background:C.crimson, color:'#fff', border:'none', padding:'5px 14px', borderRadius:6, fontSize:11.5, fontWeight:700, cursor:'pointer' }}>Download</button></td>
                </tr>
              ))}
            </tbody></table>
          )}
        </div>
      )}
    </>
  )
}

// ── Parent Fees ───────────────────────────────────────────
function ParentFees({ child, showToast }) {
  const [data,    setData]    = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(()=>{
    if (!child?._id) return
    setLoading(true)
    api.get('/parent/children/'+child._id+'/fees')
      .then(r=>setData(r.data?.data))
      .catch(()=>showToast('Failed to load fee info.','err'))
      .finally(()=>setLoading(false))
  },[child?._id])

  const openInvoice = (inv) => openPdfBlob(
    '/invoices/'+inv._id+(inv.status==='paid'?'/receipt-pdf':'/pdf'),
    showToast, 'Could not load the document.')

  if (loading) return <Spinner/>
  if (!data) return null

  const { billing, invoices=[] } = data
  const cur = billing?.feeCurrency||'USD'
  const STATUS_S = {
    overdue:  { bg:'#FEE2E2', fg:'#991B1B', label:'Overdue' },
    'due-soon':{ bg:'#FEF3C7', fg:'#D97706', label:'Due soon' },
    current:  { bg:'#D1FAE5', fg:'#065F46', label:'Current' },
    'no-fee': { bg:'#F3F4F6', fg:'#6B7280', label:'Not set' },
  }
  const INV_S = {
    paid:    { bg:'#D1FAE5', fg:'#065F46' },
    sent:    { bg:'#DBEAFE', fg:'#1E40AF' },
    overdue: { bg:'#FEE2E2', fg:'#991B1B' },
    draft:   { bg:'#F3F4F6', fg:'#6B7280' },
  }
  const ss = STATUS_S[billing?.status]||STATUS_S['no-fee']

  return (
    <>
      <PSection tag="Parent Portal" title="Fees &" em="Invoices"
        sub={`Fee account for ${child.firstName} ${child.lastName}. Download receipts and invoices below.`}/>

      {/* Billing summary card */}
      <div className="card" style={{ padding:0, overflow:'hidden', marginBottom:20 }}>
        <div style={{ background:`linear-gradient(135deg,${C.crimson},${C.crimsonD})`, padding:'22px 26px', display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:16 }}>
          <div>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:'.16em', textTransform:'uppercase', color:'rgba(255,255,255,.5)', marginBottom:8 }}>Monthly fee</div>
            <div style={{ fontSize:32, fontWeight:800, color:'#C9A030', lineHeight:1 }}>
              {billing?.agreedFee ? money(billing.agreedFee, cur) : '—'}
            </div>
            {billing?.billingNote&&<div style={{ fontSize:12, color:'rgba(255,255,255,.55)', marginTop:4 }}>{billing.billingNote}</div>}
          </div>
          <div style={{ textAlign:'right' }}>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:'.12em', textTransform:'uppercase', color:'rgba(255,255,255,.45)', marginBottom:6 }}>Payment status</div>
            <span style={{ padding:'5px 16px', borderRadius:99, fontSize:13, fontWeight:700, background:ss.fg, color:'#fff' }}>{ss.label}</span>
          </div>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', borderTop:`1px solid ${C.line}` }}>
          {[
            { label:'Billing day', val:billing?.billingDay ? `${billing.billingDay}th of month` : '—' },
              { label:'Next due', val:billing?.nextDueDate ? fmtD(billing.nextDueDate) : '—' },
            { label:'Last paid', val:fmtD(billing?.lastPaidDate) },
          ].map((k,i)=>(
            <div key={k.label} style={{ padding:'14px 18px', borderRight:i<2?`1px solid ${C.line}`:undefined }}>
              <div style={{ fontSize:10, fontWeight:700, color:C.s400, textTransform:'uppercase', letterSpacing:'.07em', marginBottom:4 }}>{k.label}</div>
              <div style={{ fontSize:14, fontWeight:700, color:C.s900 }}>{k.val}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Invoices table */}
      <div className="card" style={{ overflow:'hidden' }}>
        <div style={{ padding:'14px 18px', borderBottom:`1px solid ${C.line}`, fontWeight:800, fontSize:13, color:C.s900 }}>
          Invoices & receipts ({invoices.length})
        </div>
        {invoices.length===0?(
          <div style={{ padding:40, textAlign:'center', color:C.s400, fontSize:13 }}>No invoices yet.</div>
        ):(
          <table className="tbl"><thead><tr>
            {['Invoice no.','Period','Amount','Status','Date',''].map(h=><th key={h}>{h}</th>)}
          </tr></thead><tbody>
            {invoices.map(inv=>{
              const is = INV_S[inv.status]||INV_S.draft
              return (
                <tr key={inv._id}>
                  <td style={{ fontWeight:700, fontSize:13 }}>{inv.invoiceNo}</td>
                  <td style={{ color:C.s600 }}>{inv.programmeLabel||inv.billedToName||'—'}</td>
                  <td style={{ fontWeight:700 }}>{money(inv.totalDue||inv.paidAmount, cur)}</td>
                  <td><span style={{ padding:'3px 10px', borderRadius:99, fontSize:11, fontWeight:700, background:is.bg, color:is.fg }}>{inv.status}</span></td>
                  <td style={{ fontSize:12, color:C.s500 }}>{fmtD(inv.status==='paid'?inv.paidAt:inv.issueDate)}</td>
                  <td>
                    {inv.status!=='paid'&&inv.payUrl&&(
                      <a href={inv.payUrl} target="_blank" rel="noopener" style={{ display:'inline-block', background:C.crimson||'#8B1A2E', color:'#fff', textDecoration:'none', padding:'5px 12px', borderRadius:6, fontSize:11.5, fontWeight:700 }}>Pay online</a>
                    )}
                    {inv.status==='paid'&&(
                      <button onClick={()=>openInvoice(inv)} style={{ background:C.accentEmerald||'#15803D', color:'#fff', border:'none', padding:'5px 12px', borderRadius:6, fontSize:11.5, fontWeight:700, cursor:'pointer' }}>Receipt</button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody></table>
        )}
      </div>
    </>
  )
}

// ── Parent Timetable ──────────────────────────────────────
function ParentTimetable({ child }) {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!child?._id) return
    api.get('/parent/children/' + child._id + '/timetable')
      .then(r => setEntries(r.data?.data?.entries || []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [child?._id])

  // The student portal matrix shape: time rows down the left from the
  // child's REAL slot times, day columns across the top, weekend
  // columns only when the child actually has weekend lessons.
  const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const base = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  const days = DAY_ORDER.filter(d => base.includes(d) || entries.some(e => e.dayOfWeek === d))
  const times = [...new Set(entries.map(e => e.startTime))].sort()
  const SUBJ_COLS = { 'Mathematics': '#8B1A2E', 'Maths': '#8B1A2E', 'Physics': '#1E3A8A', 'Chemistry': '#065F46', 'Biology': '#7C2D12', 'English': '#6D28D9' }
  const colFor = (s) => SUBJ_COLS[s] || '#8B1A2E'
  const tName = (e) => e.teacherId ? [e.teacherId.firstName, e.teacherId.lastName].filter(Boolean).join(' ') : ''

  if (loading) return <Spinner/>

  return (
    <>
      <PSection tag="Parent Portal" title={`${child.firstName}'s`} em="Timetable" sub="The weekly pattern from the school timetable. Classes are scheduled automatically from these slots, and topics follow the teacher's lesson plan." />
      {entries.length === 0 ? (
        <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 12, padding: 26, textAlign: 'center', fontSize: 13, color: C.s500 }}>
          No timetable slots yet. Once teachers slot {child.firstName}'s weekly classes, the timetable appears here.
        </div>
      ) : (
        <div style={{ background: '#fff', border: `1px solid ${C.line}`, borderRadius: 12, overflow: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
            <thead>
              <tr>
                <th style={{ width: 62, background: '#F7F2EA', padding: '9px 6px' }}></th>
                {days.map(d => (
                  <th key={d} style={{ background: '#7D1025', color: '#fff', padding: '9px 6px', fontSize: 12, fontWeight: 800 }}>{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {times.map(t => (
                <tr key={t}>
                  <td style={{ background: '#F7F2EA', color: '#7D1025', fontWeight: 800, fontSize: 11, textAlign: 'center', padding: '6px 4px', borderTop: `1px solid ${C.line}` }}>{t}</td>
                  {days.map(d => {
                    const cell = entries.filter(e => e.dayOfWeek === d && e.startTime === t)
                    return (
                      <td key={d} style={{ verticalAlign: 'top', padding: 5, borderTop: `1px solid ${C.line}`, borderLeft: `1px solid ${C.line}` }}>
                        {cell.map((e, i) => (
                          <div key={i} style={{ background: '#FBF8F3', borderLeft: `3px solid ${colFor(e.subject)}`, borderRadius: 7, padding: '6px 8px', marginBottom: 4 }}>
                            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#231715' }}>{e.subject}</div>
                            <div style={{ fontSize: 9.5, color: C.s500 }}>{e.startTime}–{e.endTime}</div>
                            {tName(e) && <div style={{ fontSize: 9.5, color: C.s500 }}>{tName(e)}</div>}
                          </div>
                        ))}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function ParentLessons({ child }) {
  const [data, setData] = useState(null)
  useEffect(() => {
    if (!child?._id) return
    api.get('/parent/children/'+child._id+'/liveclasses')
      .then(r => setData(r.data?.data||{}))
      .catch(() => setData({}))
  }, [child?._id])
  if (data === null) return <Spinner/>
  const { past=[], upcoming=[], doneCount=0, totalCount=0 } = data
  const whenOf = c => new Date(c.startAt || c.scheduledAt || c.date || c.createdAt)
  const fmt = d => whenOf(d).toLocaleString('en-GB',{ weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })
  const Row = (c, done) => (
    <div key={c._id} style={{ display:'flex', alignItems:'center', gap:14, padding:'12px 18px', borderBottom:`1px solid ${C.line}` }}>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontWeight:700, fontSize:13.5, color:C.ink }}>{c.title||c.subject}</div>
        {c.syllabusTopicName && <div style={{ fontSize:11, color:'#B45309', fontWeight:700, marginTop:1 }}>{c.syllabusTopicName}{c.syllabusSubtopicName ? ': ' + c.syllabusSubtopicName : ''}</div>}
        <div style={{ fontSize:11.5, color:C.s500, marginTop:2 }}>{c.subject} \u00B7 {c.teacherId ? c.teacherId.firstName+' '+c.teacherId.lastName : ''} \u00B7 {fmt(c)}</div>
      </div>
      {!done && (
        <button onClick={() => joinClassroom(c._id)}
          title="Join this class to watch how the lesson is going"
          style={{
            display:'inline-flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:9,
            border:'none', cursor:'pointer', fontSize:12, fontWeight:800, whiteSpace:'nowrap',
            background: (c.computedStatus || c.status)==='live' ? 'linear-gradient(120deg,#8B1A2E,#A32438)' : '#fff',
            color: (c.computedStatus || c.status)==='live' ? '#fff' : C.crimson,
            boxShadow: (c.computedStatus || c.status)==='live' ? '0 3px 12px rgba(139,26,46,.35)' : `inset 0 0 0 1.5px ${C.crimson}`,
          }}>
          {(c.computedStatus || c.status)==='live' && <span style={{ width:7, height:7, borderRadius:'50%', background:'#fff', animation:'pulse 1.2s infinite' }}/>}
          {(c.computedStatus || c.status)==='live' ? 'Join now' : 'Join & monitor'}
        </button>
      )}
      {done && Array.isArray(c.recordings) && c.recordings.length > 0 && (
        <button onClick={() => window.open(c.recordings[c.recordings.length-1].url, '_blank', 'noopener')}
          title="Watch the recording of this lesson"
          style={{
            display:'inline-flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:9,
            border:'none', cursor:'pointer', fontSize:12, fontWeight:800, whiteSpace:'nowrap',
            background:'linear-gradient(120deg,#7D1025,#A32438)', color:'#fff',
            boxShadow:'0 3px 12px rgba(125,16,37,.3)',
          }}>
          <span style={{ fontSize:10 }}>{'\u25B6'}</span> Watch recording
        </button>
      )}
      {(() => {
        // A past class is 'Held' only when it ended or someone attended;
        // otherwise the school has no record it took place.
        const held = done && (c.outcome ? c.outcome === 'held' : true)
        const [bg, fg, label] = !done ? ['#FEF3C7', '#92400E', 'Upcoming'] : held ? ['#D1FAE5', '#065F46', 'Held'] : ['#F3F4F6', '#4B5563', 'Not confirmed']
        return <span title={done && !held ? 'The time has passed but there is no record that this class took place.' : undefined} style={{ background:bg, color:fg, fontSize:11, fontWeight:700, padding:'3px 10px', borderRadius:999 }}>{label}</span>
      })()}
    </div>
  )
  return (
    <>
      <PSection tag="Parent Portal" title="Live" em="Lessons"
        sub={`${child.firstName}'s live classroom sessions: what is coming up and everything already covered.`}/>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(160px,1fr))', gap:12, marginBottom:18 }}>
        {[['Classes held', doneCount, '#065F46'],['Upcoming classes', upcoming.length, C.crimson],['Total scheduled', totalCount, C.ink]].map(([l,v,col]) => (
          <div key={l} style={{ background:'#fff', border:`1px solid ${C.line}`, borderRadius:12, padding:'14px 16px' }}>
            <div style={{ fontSize:10.5, fontWeight:700, color:C.s500, textTransform:'uppercase', letterSpacing:'.06em' }}>{l}</div>
            <div style={{ fontSize:22, fontWeight:800, color:col, marginTop:4 }}>{v}</div>
          </div>
        ))}
      </div>
      {upcoming.length>0 && <div style={{ background:'#fff', border:`1px solid ${C.line}`, borderRadius:14, overflow:'hidden', marginBottom:18 }}>
        <div style={{ padding:'12px 18px', fontWeight:800, fontSize:12, color:C.crimson, textTransform:'uppercase', letterSpacing:'.08em', borderBottom:`1px solid ${C.line}` }}>Upcoming</div>
        {upcoming.map(c => Row(c, false))}
      </div>}
      <div style={{ background:'#fff', border:`1px solid ${C.line}`, borderRadius:14, overflow:'hidden' }}>
        <div style={{ padding:'12px 18px', fontWeight:800, fontSize:12, color:'#065F46', textTransform:'uppercase', letterSpacing:'.08em', borderBottom:`1px solid ${C.line}` }}>Past classes ({past.length})</div>
        {past.length===0 ? <div style={{ padding:30, textAlign:'center', color:C.s400, fontSize:13 }}>No classes completed yet.</div> : past.map(c => Row(c, true))}
      </div>
    </>
  )
}
function ParentMessages({ user, showToast }) {
  return <PSection tag="Parent Portal" title="Messages" sub="Send and receive messages from teachers and administration."/>
}
function ParentProgramme({ child }) {
  return (
    <>
      <PSection tag="Parent Portal" title="Programme" em="Details"/>
      {child&&(
        <div className="card" style={{ padding:24 }}>
          {[['Student',`${child.firstName} ${child.lastName}`],['Curriculum',child.curriculum||'—'],['Grade',child.gradeLevel||'—'],['Programme',child.programme||'Homeschool'],['Email',child.email||'—']].map(([l,v])=>(
            <div key={l} style={{ display:'flex', gap:16, padding:'10px 0', borderBottom:`1px solid ${C.s100}` }}>
              <div style={{ width:140, fontSize:12, fontWeight:700, color:C.crimson, textTransform:'uppercase', letterSpacing:'.06em' }}>{l}</div>
              <div style={{ fontSize:14, color:C.ink, fontWeight:600 }}>{v}</div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
function ParentTutor({ child }) {
  return <PSection tag="Parent Portal" title="Tutor &" em="Advisor" sub="Contact your child's assigned tutor or academic advisor."/>
}


function ParentRateTeachers({ child, showToast }) {
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!child?._id) return
    // Allocation-based: shows every teacher assigned to the child,
    // whether or not timetable entries exist yet.
    api.get('/parent/children/'+child._id+'/teachers')
      .then(r => setEntries(r.data?.data?.teachers||[]))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [child?._id])

  const teachers = Object.values(entries.reduce((acc,e) => {
    const t = e.teacher || e.teacherId
    if (t) {
      const tid = String(t._id||t)
      if (!acc[tid]) acc[tid] = { ...t, subjects:[...(e.subjects||[])] }
      if (e.subject && !acc[tid].subjects.includes(e.subject)) acc[tid].subjects.push(e.subject)
    }
    return acc
  }, {}))

  if (loading) return <Spinner/>
  return (
    <>
      <PSection tag="Parent Portal" title="Rate" em="Teachers" sub={`Rate the teachers working with ${child?.firstName}. Your feedback is valued.`}/>
      {teachers.length===0 ? (
        <div style={{ padding:40, textAlign:'center', color:C.s400, fontSize:13 }}>No teachers assigned yet.</div>
      ) : (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(320px,1fr))', gap:16 }}>
          {teachers.map(t => {
            const tName = t.firstName ? t.firstName+' '+t.lastName : 'Teacher'
            return (
              <div key={String(t._id||t)} style={{ background:'#fff', border:`1px solid ${C.line}`, borderRadius:12, overflow:'hidden' }}>
                <div style={{ padding:'14px 18px', borderBottom:`1px solid ${C.s100}`, display:'flex', alignItems:'center', gap:12 }}>
                  <div style={{ width:40, height:40, borderRadius:'50%', background:`linear-gradient(135deg,${C.crimson},${C.crimsonD})`, display:'flex', alignItems:'center', justifyContent:'center' }}>
                    <span style={{ color:'#F0CC5A', fontSize:12, fontWeight:700 }}>{tName.split(' ').map(n=>n[0]).join('').slice(0,2)}</span>
                  </div>
                  <div>
                    <div style={{ fontSize:14, fontWeight:700, color:C.ink }}>{tName}</div>
                    <div style={{ fontSize:12, color:C.s500 }}>{(t.subjects||[]).join(', ')||'Teacher'}</div>
                  </div>
                </div>
                <div style={{ padding:'14px 18px' }}>
                  <ParentRateWidget teacherId={String(t._id||t)} teacherName={tName} showToast={showToast}/>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

function ParentRateWidget({ teacherId, teacherName, showToast }) {
  const [score, setScore] = useState(0)
  const [hover, setHover] = useState(0)
  const [comment, setComment] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)

  const submit = async () => {
    if (!score) { showToast('Select a star rating.','err'); return }
    setSaving(true)
    try {
      const r = await api.post('/ratings', { teacherId, score, comment })
      showToast(r.data?.message||'Rating submitted!','ok')
      setDone(true)
    } catch(e) { showToast(e?.response?.data?.message||'Failed.','err') }
    finally { setSaving(false) }
  }

  if (done) return <div style={{ padding:'12px 14px', background:'#D1FAE5', borderRadius:8, textAlign:'center', fontSize:13, fontWeight:700, color:'#065F46' }}>✓ Rating submitted!</div>

  return (
    <div>
      <div style={{ display:'flex', gap:4, marginBottom:10 }}>
        {[1,2,3,4,5].map(s=>(
          <svg key={s} width="28" height="28" viewBox="0 0 24 24"
            fill={s<=(hover||score)?'#C9A030':'#E8E2D6'} stroke={s<=(hover||score)?'#C9A030':'#CFC7C2'} strokeWidth="1.5"
            style={{ cursor:'pointer' }}
            onMouseEnter={()=>setHover(s)} onMouseLeave={()=>setHover(0)} onClick={()=>setScore(s)}>
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
          </svg>
        ))}
        {score>0&&<span style={{ fontSize:12, fontWeight:700, color:C.s700, alignSelf:'center', marginLeft:6 }}>{['','Poor','Fair','Good','Very Good','Excellent'][score]}</span>}
      </div>
      <textarea value={comment} onChange={e=>setComment(e.target.value)} rows={2}
        placeholder="Optional comment..."
        style={{ width:'100%', padding:'8px 10px', borderRadius:7, border:`1.5px solid ${C.line}`, fontSize:13, fontFamily:'inherit', boxSizing:'border-box', resize:'vertical', color:C.ink, marginBottom:10 }}/>
      <button onClick={submit} disabled={saving||!score} style={{ background:saving||!score?C.s300:C.crimson, color:'#fff', border:'none', padding:'8px 18px', borderRadius:7, fontSize:13, fontWeight:700, cursor:saving||!score?'not-allowed':'pointer' }}>
        {saving?'Submitting...':'Submit rating'}
      </button>
    </div>
  )
}

function Spinner() {
  return (
    <div style={{ padding:'60px 0', textAlign:'center' }}>
      <div style={{ width:36, height:36, border:'3px solid #F0EBE6', borderTopColor:C.crimson, borderRadius:'50%', animation:'spin .75s linear infinite', margin:'0 auto' }}/>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}

// ── Parent Homework ─────────────────────────────────
function ParentHomework({ child, showToast }) {
  const [items, setItems] = useState(null)
  useEffect(() => {
    if (!child?._id) return
    api.get('/parent/children/'+child._id+'/homework')
      .then(r => setItems(r.data?.data?.homeworks||[]))
      .catch(() => { showToast('Failed to load homework.','err'); setItems([]) })
  }, [child?._id])
  if (items === null) return <Spinner/>

  const stPill = (h) => {
    const sub = h.submission
    const overdue = h.dueAt && new Date(h.dueAt) < new Date() && (!sub || sub.status==='in_progress')
    const [bg, col, label] = !sub || sub.status==='in_progress'
      ? (overdue ? ['#FEE2E2','#991B1B','Overdue'] : ['#FEF3C7','#92400E','Pending'])
      : sub.status==='submitted' ? ['#DBEAFE','#1E40AF','Submitted']
      : ['#D1FAE5','#065F46', sub.status==='released' ? 'Marked' : 'Grading']
    return <span style={{ background:bg, color:col, fontSize:11, fontWeight:700, padding:'3px 10px', borderRadius:999 }}>{label}</span>
  }

  return (
    <>
      <PSection tag="Parent Portal" title="Homework" em="Tracker"
        sub={`Every assignment set for ${child.firstName}, with submission status and marks as teachers release them.`}/>
      <div style={{ background:'#fff', border:`1px solid ${C.line}`, borderRadius:14, overflow:'hidden' }}>
        {items.length===0 ? <div style={{ padding:36, textAlign:'center', color:C.s400, fontSize:13.5 }}>No homework assigned yet.</div> :
        items.map(h => (
          <div key={h._id} style={{ display:'flex', alignItems:'center', gap:14, padding:'14px 18px', borderBottom:`1px solid ${C.line}` }}>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontWeight:700, fontSize:13.5, color:C.ink }}>{h.title}</div>
              <div style={{ fontSize:11.5, color:C.s500, marginTop:2 }}>
                {h.subject} · {h.questionCount||'?'} questions · Due {h.dueAt ? new Date(h.dueAt).toLocaleString('en-GB',{ day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }) : '—'}
              </div>
            </div>
            {h.submission?.status==='released' && h.submission.totalAwarded != null && (
              <div style={{ textAlign:'right' }}>
                <div style={{ fontWeight:800, fontSize:15, color:C.crimson }}>{h.submission.totalAwarded}<span style={{ fontSize:11, color:C.s400 }}>/{h.totalMarks||'—'}</span></div>
              </div>
            )}
            {stPill(h)}
          </div>
        ))}
      </div>
    </>
  )
}

// ── Parent Results ──────────────────────────────────
function ParentResults({ child, showToast }) {
  const [data, setData] = useState(null)
  useEffect(() => {
    if (!child?._id) return
    api.get('/parent/children/'+child._id+'/results')
      .then(r => setData(r.data?.data||{}))
      .catch(() => { showToast('Failed to load results.','err'); setData({}) })
  }, [child?._id])
  if (data === null) return <Spinner/>
  const { assessments=[], latestTerm } = data
  const pc = p => p==null ? C.s400 : p>=70 ? '#065F46' : p>=50 ? '#B45309' : '#991B1B'

  return (
    <>
      <PSection tag="Parent Portal" title="Assessment" em="Results"
        sub={`${child.firstName}'s recent assessment scores from weekly teaching, plus the latest published term summary.`}/>
      {latestTerm && (
        <div style={{ background:`linear-gradient(135deg,${C.crimson},${C.crimsonD})`, borderRadius:14, padding:'18px 22px', marginBottom:18, display:'flex', gap:26, flexWrap:'wrap', alignItems:'center' }}>
          <div>
            <div style={{ fontSize:10, fontWeight:700, letterSpacing:'.14em', color:'rgba(255,255,255,.55)', textTransform:'uppercase' }}>Latest term report</div>
            <div style={{ color:'#fff', fontWeight:800, fontSize:16, marginTop:3 }}>{latestTerm.termLabel||('Term '+latestTerm.term)} · {latestTerm.academicYear}</div>
          </div>
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:10, color:'rgba(255,255,255,.55)', fontWeight:700, textTransform:'uppercase' }}>Overall</div>
            <div style={{ fontSize:22, fontWeight:800, color:C.gold }}>{latestTerm.overallAverage!=null?latestTerm.overallAverage+'%':'—'}</div>
          </div>
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:10, color:'rgba(255,255,255,.55)', fontWeight:700, textTransform:'uppercase' }}>Mean grade</div>
            <div style={{ fontSize:22, fontWeight:800, color:'#fff' }}>{latestTerm.meanGrade||'—'}</div>
          </div>
        </div>
      )}
      <div style={{ background:'#fff', border:`1px solid ${C.line}`, borderRadius:14, overflow:'hidden' }}>
        {assessments.length===0 ? <div style={{ padding:36, textAlign:'center', color:C.s400, fontSize:13.5 }}>No assessment results recorded yet.</div> :
        assessments.map((a,i) => (
          <div key={i} style={{ display:'flex', alignItems:'center', gap:14, padding:'12px 18px', borderBottom:`1px solid ${C.line}` }}>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontWeight:700, fontSize:13, color:C.ink }}>{a.desc||'Assessment'}</div>
              <div style={{ fontSize:11.5, color:C.s500, marginTop:2 }}>{a.subject} · {a.week} {a.period} · {a.teacherName}</div>
            </div>
            <div style={{ fontSize:12.5, color:C.s500 }}>{a.score!=null?a.score:'—'}/{a.outOf!=null?a.outOf:'—'}</div>
            <div style={{ fontWeight:800, fontSize:14, color:pc(a.percentage), minWidth:48, textAlign:'right' }}>{a.percentage!=null?a.percentage+'%':'—'}</div>
          </div>
        ))}
      </div>
    </>
  )
}

// ── Parent Attendance ──────────────────────────────
// Per-lesson attendance: attended X of Y scheduled lessons, one row per
// lesson. Day-register records from before the switch to per-lesson
// attendance are shown underneath as history.
function ParentAttendance({ child, showToast }) {
  const [data, setData] = useState(null)
  useEffect(() => {
    if (!child?._id) return
    api.get('/parent/children/'+child._id+'/attendance')
      .then(r => setData(r.data?.data||{}))
      .catch(() => { showToast('Failed to load attendance.','err'); setData({}) })
  }, [child?._id])
  if (data === null) return <Spinner/>
  const { lessons=[], legacy=[], summary={}, cutover } = data
  const rate = summary.rate ?? null
  const cutLabel = cutover ? new Date(cutover).toLocaleDateString('en-GB',{ day:'numeric', month:'long', year:'numeric' }) : ''
  const legacyMeta = s2 => s2==='present' ? ['#D1FAE5','#065F46','Present'] : s2==='late' ? ['#FEF3C7','#92400E','Late'] : s2==='half_day' ? ['#FEF3C7','#92400E','Half day'] : ['#FEE2E2','#991B1B','Absent']
  const lessonMeta = l => !l.attended ? ['#FEE2E2','#991B1B','Missed'] : l.late ? ['#FEF3C7','#92400E','Late'] : ['#D1FAE5','#065F46','Attended']

  return (
    <>
      <PSection tag="Parent Portal" title="Attendance" em="Record"
        sub={`${child.firstName}'s attendance at scheduled lessons over the last 90 days.`}/>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(150px,1fr))', gap:12, marginBottom:18 }}>
        {[['Attendance rate', rate!=null?rate+'%':'—', rate>=80?'#065F46':rate>=60?'#B45309':'#991B1B'],
          ['Lessons attended', summary.lessonsScheduled ? `${summary.lessonsAttended||0} of ${summary.lessonsScheduled}` : '—', '#065F46'],
          ['Late', summary.late||0, '#B45309'],
          ['Missed', Math.max(0,(summary.scheduled||0)-(summary.attended||0)), '#991B1B']].map(([l,v,col]) => (
          <div key={l} style={{ background:'#fff', border:`1px solid ${C.line}`, borderRadius:12, padding:'14px 16px' }}>
            <div style={{ fontSize:10.5, fontWeight:700, color:C.s500, textTransform:'uppercase', letterSpacing:'.06em' }}>{l}</div>
            <div style={{ fontSize:22, fontWeight:800, color:col, marginTop:4 }}>{v}</div>
          </div>
        ))}
      </div>
      {summary.legacyDays > 0 && (
        <div style={{ fontSize:12, color:C.s500, marginBottom:12 }}>
          The rate also counts {summary.legacyAttended} of {summary.legacyDays} day-register records from before {cutLabel || 'the switch to per-lesson attendance'}.
        </div>
      )}
      <div style={{ background:'#fff', border:`1px solid ${C.line}`, borderRadius:14, overflow:'hidden' }}>
        {lessons.length===0 ? <div style={{ padding:36, textAlign:'center', color:C.s400, fontSize:13.5 }}>No scheduled lessons in this period yet.</div> :
        lessons.map((l,i) => {
          const [bg,col,label] = lessonMeta(l)
          return (
            <div key={String(l.liveClassId)+i} style={{ display:'flex', alignItems:'center', gap:14, padding:'11px 18px', borderBottom:`1px solid ${C.line}`, flexWrap:'wrap' }}>
              <div style={{ flex:1, minWidth:180 }}>
                <div style={{ fontSize:13, fontWeight:600, color:C.ink }}>{l.subject}{l.title && l.title!==l.subject ? ' · '+l.title : ''}</div>
                <div style={{ fontSize:11.5, color:C.s500 }}>
                  {new Date(l.scheduledAt).toLocaleString('en-GB',{ weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })}
                  {l.source==='teacher' ? ' · confirmed by teacher' : ''}
                </div>
              </div>
              <span style={{ background:bg, color:col, fontSize:11, fontWeight:700, padding:'3px 10px', borderRadius:999 }}>{label}</span>
            </div>
          )
        })}
      </div>
      {legacy.length > 0 && (
        <>
          <div style={{ fontSize:11, fontWeight:700, color:C.s500, textTransform:'uppercase', letterSpacing:'.06em', margin:'20px 0 8px' }}>
            Earlier day register{cutLabel ? ` (before ${cutLabel})` : ''}
          </div>
          <div style={{ background:'#fff', border:`1px solid ${C.line}`, borderRadius:14, overflow:'hidden' }}>
            {legacy.map((r2,i) => {
              const [bg,col,label] = legacyMeta(r2.status)
              return (
                <div key={i} style={{ display:'flex', alignItems:'center', gap:14, padding:'11px 18px', borderBottom:`1px solid ${C.line}` }}>
                  <div style={{ flex:1, fontSize:13, fontWeight:600, color:C.ink }}>
                    {new Date(r2.date).toLocaleDateString('en-GB',{ weekday:'short', day:'numeric', month:'long', year:'numeric' })}
                  </div>
                  {r2.reason && <div style={{ fontSize:11.5, color:C.s500 }}>{r2.reason}</div>}
                  <span style={{ background:bg, color:col, fontSize:11, fontWeight:700, padding:'3px 10px', borderRadius:999 }}>{label}</span>
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}


/* ── Email notification preferences ──────────────────────────────────
   Self contained: loads its own state from /auth/me, saves each
   toggle instantly, reverts on failure. Operational mail (billing,
   welcome, accountability) is never optional and is not listed. */
function EmailPrefsCard() {
  const CRIM = '#7D1025', TRACK = '#E5DFD3', INK = '#231715', MUT = '#8A8378'
  const ROWS = [
    ['classReminders', 'Class reminders', 'A reminder 30 minutes before each class, with the topic'],
    ['classUpdates', 'Class updates', 'When a class, club or event is created or changed'],
    ['examNotices', 'Exam notices', 'When an examination is scheduled'],
    ['resultsEmails', 'Results emails', 'Marked results and report digests'],
  ]
  const [prefs, setPrefs] = useState(null)
  const [busy, setBusy] = useState('')

  useEffect(() => {
    api.get('/auth/me')
      .then(r => {
        const u = r.data?.data?.user || r.data?.user || r.data?.data || {}
        const base = {}
        ROWS.forEach(([k]) => { base[k] = u.emailPrefs?.[k] !== false })
        setPrefs(base)
      })
      .catch(() => setPrefs(null))
  }, [])

  const toggle = async (k) => {
    if (!prefs || busy) return
    const next = !prefs[k]
    setPrefs(p => ({ ...p, [k]: next }))
    setBusy(k)
    try { await api.patch('/auth/me/email-prefs', { [k]: next }) }
    catch (e) { setPrefs(p => ({ ...p, [k]: !next })) }
    finally { setBusy('') }
  }

  if (!prefs) return null
  return (
    <div style={{ background: '#fff', border: `1px solid ${TRACK}`, borderRadius: 14, padding: 18, marginTop: 16 }}>
      <div style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '.12em', color: '#C9A030', textTransform: 'uppercase' }}>Email notifications</div>
      <div style={{ fontSize: 12, color: MUT, marginTop: 3, marginBottom: 12 }}>Choose which emails you receive. Changes apply immediately.</div>
      <div style={{ display: 'grid', gap: 10 }}>
        {ROWS.map(([k, label, desc]) => (
          <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: INK }}>{label}</div>
              <div style={{ fontSize: 11, color: MUT }}>{desc}</div>
            </div>
            <button onClick={() => toggle(k)} disabled={busy === k} aria-label={label}
              style={{ width: 46, height: 26, borderRadius: 999, border: 'none', cursor: 'pointer', position: 'relative', flexShrink: 0,
                background: prefs[k] ? CRIM : '#D6D0C4', transition: 'background 160ms', opacity: busy === k ? 0.6 : 1 }}>
              <span style={{ position: 'absolute', top: 3, left: prefs[k] ? 23 : 3, width: 20, height: 20, borderRadius: '50%', background: '#fff', transition: 'left 160ms', boxShadow: '0 1px 3px rgba(0,0,0,.25)' }} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
