import React, { useState, useEffect, useCallback } from 'react'
import { useAuth, api } from '../../../../context/ctx.jsx'
import { TOKENS } from '../shared/tokens.js'
import { PSection } from '../shared/ui.jsx'
import { ProfileEditor } from './MyProfileModule.jsx'

function SettingsModule({ refreshKey, toast }) {
  const auth = useAuth()
  const user = auth?.user
  const role = user?.role || 'admin'
  const [activeTab, setActiveTab] = useState('profile')

  // Non-admin staff can only edit personal details — no system/school settings
  const STAFF_ROLES = ['sales', 'ops_manager', 'accountant', 'dos']
  const isStaff = STAFF_ROLES.includes(role)

  const tabs = isStaff
    ? [
        { id: 'profile',  label: 'My Profile' },
        { id: 'password', label: 'Change Password' },
      ]
    : [
        { id: 'profile',  label: 'Profile' },
        { id: 'password', label: 'Change Password' },
        { id: 'email',    label: 'Email Settings' },
        { id: 'school',   label: 'School Settings' },
        ...(role === 'admin' ? [{ id: 'media', label: 'Site media' }] : []),
      ]

  return (
    <>
      <PSection
        tag="Personal"
        title="Account"
        em="Settings"
        sub={isStaff
          ? 'Update your personal profile and password.'
          : 'Manage your profile, password, and notification preferences'}
      />

      {/* Tab bar */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 20, borderBottom: '1.5px solid ' + TOKENS.line, paddingBottom: 0 }}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
            padding: '10px 18px', border: 'none', background: 'transparent',
            borderBottom: activeTab === t.id ? '2.5px solid ' + TOKENS.crimson : '2.5px solid transparent',
            color: activeTab === t.id ? TOKENS.crimson : TOKENS.s500,
            fontSize: 13, fontWeight: activeTab === t.id ? 700 : 500,
            cursor: 'pointer', marginBottom: -1.5, transition: 'all .15s',
          }}>{t.label}</button>
        ))}
      </div>

      {activeTab === 'profile'  && <ProfileEditor toast={toast}/>}
      {activeTab === 'password' && <SettingsPasswordTab toast={toast}/>}
      {!isStaff && activeTab === 'email'  && <SettingsEmailTab  toast={toast}/>}
      {!isStaff && activeTab === 'school' && <SettingsSchoolTab toast={toast}/>}
      {role === 'admin' && activeTab === 'media' && <SettingsMediaTab toast={toast}/>}
    </>
  )
}

export function SettingsPasswordTab({ toast }) {
  const [current,  setCurrent]  = useState('')
  const [next,     setNext]     = useState('')
  const [confirm,  setConfirm]  = useState('')
  const [saving,   setSaving]   = useState(false)
  const [showCurr, setShowCurr] = useState(false)
  const [showNew,  setShowNew]  = useState(false)

  const save = async () => {
    if (!current.trim()) { toast?.error?.('Enter your current password.'); return }
    if (next.length < 8)  { toast?.error?.('New password must be at least 8 characters.'); return }
    if (next !== confirm)  { toast?.error?.('New passwords do not match.'); return }
    setSaving(true)
    try {
      const { data } = await api.post('/users/change-password', { currentPassword: current, newPassword: next })
      if (data?.success) {
        toast?.ok?.('Password changed successfully.')
        setCurrent(''); setNext(''); setConfirm('')
      } else {
        toast?.error?.(data?.message || 'Could not change password.')
      }
    } catch (e) {
      toast?.error?.(e?.response?.data?.message || 'Could not change password.')
    } finally {
      setSaving(false)
    }
  }

  const inp  = { width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 7, border: '1.5px solid ' + TOKENS.line, fontSize: 13, fontFamily: 'inherit' }
  const lbl  = { display: 'block', fontSize: 11, fontWeight: 700, color: TOKENS.crimson, letterSpacing: '.05em', textTransform: 'uppercase', marginBottom: 5 }
  const wrap = { position: 'relative', marginBottom: 14 }
  const eye  = { position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: TOKENS.s500, fontSize: 12, fontWeight: 600 }

  return (
    <div className="card" style={{ padding: 26, maxWidth: 420 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: TOKENS.s900, marginBottom: 18 }}>Change password</div>
      <div style={wrap}>
        <label style={lbl}>Current password</label>
        <input type={showCurr ? 'text' : 'password'} value={current} onChange={e => setCurrent(e.target.value)} style={inp}/>
        <button style={eye} onClick={() => setShowCurr(v => !v)}>{showCurr ? 'Hide' : 'Show'}</button>
      </div>
      <div style={wrap}>
        <label style={lbl}>New password</label>
        <input type={showNew ? 'text' : 'password'} value={next} onChange={e => setNext(e.target.value)} style={inp}/>
        <button style={eye} onClick={() => setShowNew(v => !v)}>{showNew ? 'Hide' : 'Show'}</button>
        {next && next.length < 8 && <div style={{ fontSize: 11, color: '#B91C1C', marginTop: 3 }}>Must be at least 8 characters</div>}
      </div>
      <div style={{ marginBottom: 20 }}>
        <label style={lbl}>Confirm new password</label>
        <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} style={inp}/>
        {confirm && next !== confirm && <div style={{ fontSize: 11, color: '#B91C1C', marginTop: 3 }}>Passwords do not match</div>}
      </div>
      <div style={{ background: TOKENS.cream, border: '1px solid ' + TOKENS.line, borderRadius: 8, padding: '10px 14px', fontSize: 12, color: TOKENS.s500, marginBottom: 18, lineHeight: 1.6 }}>
        Use at least 8 characters. Mix uppercase, lowercase, numbers and symbols for a strong password.
      </div>
      <button onClick={save} disabled={saving || !current || next.length < 8 || next !== confirm} style={{
        background: saving || !current || next.length < 8 || next !== confirm ? TOKENS.s300 : TOKENS.crimson,
        color: '#fff', border: 'none', padding: '10px 24px', borderRadius: 7,
        fontSize: 13, fontWeight: 700, cursor: saving || !current || next.length < 8 || next !== confirm ? 'not-allowed' : 'pointer',
      }}>{saving ? 'Changing...' : 'Change password'}</button>
    </div>
  )
}

function SettingsEmailTab({ toast }) {
  const [notifyNewRequest, setNotifyNewRequest] = useState(true)
  const [notifyPayment,    setNotifyPayment]    = useState(true)
  const [notifyEnrolment,  setNotifyEnrolment]  = useState(true)
  const [adminEmail,       setAdminEmail]       = useState('hellosmartious@gmail.com')
  const [saving,           setSaving]           = useState(false)

  const Toggle = ({ val, set }) => (
    <label style={{ position: 'relative', display: 'inline-block', width: 44, height: 24, cursor: 'pointer', flexShrink: 0 }}>
      <input type="checkbox" checked={val} onChange={() => set(!val)} style={{ opacity: 0, width: 0, height: 0 }}/>
      <span style={{ position: 'absolute', inset: 0, background: val ? TOKENS.crimson : TOKENS.s300, borderRadius: 99, transition: 'background .2s' }}/>
      <span style={{ position: 'absolute', top: 3, left: val ? 23 : 3, width: 18, height: 18, background: '#fff', borderRadius: '50%', transition: 'left .2s', boxShadow: '0 1px 3px rgba(0,0,0,.2)' }}/>
    </label>
  )

  const inp = { width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 7, border: '1.5px solid ' + TOKENS.line, fontSize: 13, fontFamily: 'inherit' }
  const lbl = { display: 'block', fontSize: 11, fontWeight: 700, color: TOKENS.crimson, letterSpacing: '.05em', textTransform: 'uppercase', marginBottom: 5 }

  const save = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) { toast?.error?.('Enter a valid email address.'); return }
    setSaving(true)
    // Preferences stored locally for now — backend persistence can be added later
    try {
      localStorage.setItem('sm_email_prefs', JSON.stringify({ notifyNewRequest, notifyPayment, notifyEnrolment, adminEmail }))
      toast?.ok?.('Email preferences saved.')
    } catch {
      toast?.error?.('Could not save preferences.')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('sm_email_prefs') || '{}')
      if (saved.notifyNewRequest !== undefined) setNotifyNewRequest(saved.notifyNewRequest)
      if (saved.notifyPayment    !== undefined) setNotifyPayment(saved.notifyPayment)
      if (saved.notifyEnrolment  !== undefined) setNotifyEnrolment(saved.notifyEnrolment)
      if (saved.adminEmail)                     setAdminEmail(saved.adminEmail)
    } catch {}
  }, [])

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, maxWidth: 760 }}>
      <div className="card" style={{ padding: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: TOKENS.s900, marginBottom: 16 }}>Admin notification email</div>
        <div style={{ marginBottom: 18 }}>
          <label style={lbl}>Send admin notifications to</label>
          <input value={adminEmail} onChange={e => setAdminEmail(e.target.value)} type="email" placeholder="hellosmartious@gmail.com" style={inp}/>
          <div style={{ fontSize: 11, color: TOKENS.s500, marginTop: 4 }}>
            Assessment requests, payment confirmations and enrolment alerts go here.
          </div>
        </div>
        <button onClick={save} disabled={saving} style={{
          background: saving ? TOKENS.s300 : TOKENS.crimson, color: '#fff', border: 'none',
          padding: '9px 22px', borderRadius: 7, fontSize: 13, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer',
        }}>{saving ? 'Saving...' : 'Save'}</button>
      </div>

      <div className="card" style={{ padding: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: TOKENS.s900, marginBottom: 16 }}>Notification preferences</div>
        {[
          { label: 'New assessment request',  desc: 'Alert when a family submits a request', val: notifyNewRequest, set: setNotifyNewRequest },
          { label: 'Payment received',        desc: 'Alert when assessment fee is paid',     val: notifyPayment,    set: setNotifyPayment    },
          { label: 'Student enrolment',       desc: 'Alert when a new student enrols',       val: notifyEnrolment,  set: setNotifyEnrolment  },
        ].map((row, i, arr) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 0', borderBottom: i < arr.length - 1 ? '1px solid ' + TOKENS.line : 'none' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 13, color: TOKENS.s900 }}>{row.label}</div>
              <div style={{ fontSize: 11.5, color: TOKENS.s500 }}>{row.desc}</div>
            </div>
            <Toggle val={row.val} set={row.set}/>
          </div>
        ))}
        <button onClick={save} disabled={saving} style={{
          marginTop: 16, background: saving ? TOKENS.s300 : TOKENS.crimson, color: '#fff', border: 'none',
          padding: '9px 22px', borderRadius: 7, fontSize: 13, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer',
        }}>{saving ? 'Saving...' : 'Save preferences'}</button>
      </div>
    </div>
  )
}

function SettingsSchoolTab({ toast }) {
  const [schoolName,    setSchoolName]    = useState('Smartious Homeschool and eSchool')
  const [whatsapp,      setWhatsapp]      = useState('+254745021212')
  const [contactEmail,  setContactEmail]  = useState('hellosmartious@gmail.com')
  const [assessFeeUSD,  setAssessFeeUSD]  = useState('45')
  const [assessFeeKES,  setAssessFeeKES]  = useState('5800')
  const [saving,        setSaving]        = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      // Save to localStorage — wire to backend /api/settings when ready
      const payload = { schoolName, whatsapp, contactEmail, assessFeeUSD, assessFeeKES }
      localStorage.setItem('sm_school_settings', JSON.stringify(payload))
      toast?.ok?.('School settings saved.')
    } catch {
      toast?.error?.('Could not save settings.')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('sm_school_settings') || '{}')
      if (saved.schoolName)   setSchoolName(saved.schoolName)
      if (saved.whatsapp)     setWhatsapp(saved.whatsapp)
      if (saved.contactEmail) setContactEmail(saved.contactEmail)
      if (saved.assessFeeUSD) setAssessFeeUSD(saved.assessFeeUSD)
      if (saved.assessFeeKES) setAssessFeeKES(saved.assessFeeKES)
    } catch {}
  }, [])

  const inp = { width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: 7, border: '1.5px solid ' + TOKENS.line, fontSize: 13, fontFamily: 'inherit' }
  const lbl = { display: 'block', fontSize: 11, fontWeight: 700, color: TOKENS.crimson, letterSpacing: '.05em', textTransform: 'uppercase', marginBottom: 5 }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, maxWidth: 760 }}>
      <div className="card" style={{ padding: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: TOKENS.s900, marginBottom: 16 }}>School identity</div>
        <div style={{ marginBottom: 14 }}>
          <label style={lbl}>School name</label>
          <input value={schoolName} onChange={e => setSchoolName(e.target.value)} style={inp}/>
        </div>
        <div style={{ marginBottom: 14 }}>
          <label style={lbl}>WhatsApp number</label>
          <input value={whatsapp} onChange={e => setWhatsapp(e.target.value)} placeholder="+254745021212" style={inp}/>
        </div>
        <div style={{ marginBottom: 20 }}>
          <label style={lbl}>Contact email</label>
          <input value={contactEmail} onChange={e => setContactEmail(e.target.value)} type="email" style={inp}/>
        </div>
        <button onClick={save} disabled={saving} style={{
          background: saving ? TOKENS.s300 : TOKENS.crimson, color: '#fff', border: 'none',
          padding: '9px 22px', borderRadius: 7, fontSize: 13, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer',
        }}>{saving ? 'Saving...' : 'Save'}</button>
      </div>

      <div className="card" style={{ padding: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 800, color: TOKENS.s900, marginBottom: 16 }}>Assessment fee</div>
        <div style={{ marginBottom: 14 }}>
          <label style={lbl}>Fee in USD</label>
          <input value={assessFeeUSD} onChange={e => setAssessFeeUSD(e.target.value)} type="number" min="0" style={inp}/>
        </div>
        <div style={{ marginBottom: 20 }}>
          <label style={lbl}>Fee in KES</label>
          <input value={assessFeeKES} onChange={e => setAssessFeeKES(e.target.value)} type="number" min="0" style={inp}/>
          <div style={{ fontSize: 11, color: TOKENS.s500, marginTop: 4 }}>
            KES amount is charged via Paystack. USD amount is shown in emails and the public form.
          </div>
        </div>
        <div style={{ background: TOKENS.cream, border: '1px solid ' + TOKENS.line, borderRadius: 8, padding: '10px 14px', fontSize: 12, color: TOKENS.s500, marginBottom: 18, lineHeight: 1.6 }}>
          Changing these values updates the display only. To change the actual Paystack charge amount, update <strong>ASSESSMENT_AMOUNT_KES</strong> in <code>backend/src/routes/assessment.js</code> and redeploy.
        </div>
        <button onClick={save} disabled={saving} style={{
          background: saving ? TOKENS.s300 : TOKENS.crimson, color: '#fff', border: 'none',
          padding: '9px 22px', borderRadius: 7, fontSize: 13, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer',
        }}>{saving ? 'Saving...' : 'Save'}</button>
      </div>
    </div>
  )
}

/**
 * Site media: copies the public website's videos and photos from
 * Cloudinary into the school's own storage (R2). See
 * backend/src/routes/site-media.js.
 */
function SettingsMediaTab({ toast }) {
  const [st, setSt] = useState(null)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const load = useCallback(async () => {
    try { const r = await api.get('/site-media/status'); setSt(r.data?.data || null); setError(r.data?.data?.configured === false ? (r.data?.message || '') : '') }
    catch (e) { setError(e?.response?.data?.message || 'Could not read the storage status.') }
  }, [])
  useEffect(() => { load() }, [load])
  const running = !!st?.job?.running
  useEffect(() => { if (!running) return; const t = setInterval(load, 3000); return () => clearInterval(t) }, [running, load])

  const start = async () => {
    setStarting(true)
    try { const r = await api.post('/site-media/migrate'); toast?.success?.(r.data?.message || 'Copy started.'); await load() }
    catch (e) { toast?.error?.(e?.response?.data?.message || 'Could not start the copy.') }
    setStarting(false)
  }
  const mb = n => ((Number(n) || 0) / 1048576).toFixed(1) + ' MB'
  const job = st?.job
  const complete = !!st && st.configured && st.present === st.total
  const box = { background: TOKENS.cream, border: '1px solid ' + TOKENS.line, borderRadius: 8, padding: '12px 14px', fontSize: 13, color: TOKENS.s700, lineHeight: 1.6 }

  return (
    <div className="card" style={{ padding: 26, maxWidth: 640 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: TOKENS.s900, marginBottom: 6 }}>Website videos and photos</div>
      <div style={{ fontSize: 13, color: TOKENS.s500, marginBottom: 18, lineHeight: 1.6 }}>
        The public website's videos and gallery photos are being moved from Cloudinary to the school's own storage. This copies them across. Nothing on the website changes until the last step below.
      </div>
      {error && <div style={{ ...box, background: '#FEF2F2', borderColor: '#FECACA', color: '#991B1B', marginBottom: 14 }}>{error}</div>}
      {!st && !error && <div style={{ fontSize: 13, color: TOKENS.s500 }}>Checking storage...</div>}
      {st?.configured && (
        <>
          <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap', marginBottom: 16 }}>
            <div><div style={{ fontSize: 11, fontWeight: 700, color: TOKENS.s500, textTransform: 'uppercase', letterSpacing: '.06em' }}>Files copied</div>
              <div style={{ fontSize: 26, fontWeight: 800, color: complete ? '#065F46' : TOKENS.s900 }}>{st.present} of {st.total}</div></div>
            <div><div style={{ fontSize: 11, fontWeight: 700, color: TOKENS.s500, textTransform: 'uppercase', letterSpacing: '.06em' }}>Stored</div>
              <div style={{ fontSize: 26, fontWeight: 800, color: TOKENS.s900 }}>{mb(st.bytes)}</div></div>
          </div>
          {running && <div style={{ ...box, marginBottom: 14 }}>Copying file {Math.min(job.done + 1, job.total)} of {job.total}. Videos take a minute or two each. You can leave this page; the copy keeps running.</div>}
          {!running && job?.finishedAt && <div style={{ ...box, marginBottom: 14 }}>Last copy finished: {job.copied} copied, {job.skipped} already there, {job.failed.length} failed.</div>}
          {!running && job?.failed?.length > 0 && (
            <div style={{ ...box, background: '#FEF2F2', borderColor: '#FECACA', color: '#991B1B', marginBottom: 14 }}>
              These files did not copy. Press the button to try them again.
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{job.failed.slice(0, 8).map(f => <li key={f.path} style={{ wordBreak: 'break-all' }}>{f.path.split('/').pop()}: {f.error}</li>)}</ul>
            </div>
          )}
          {!complete && (
            <button onClick={start} disabled={starting || running} style={{
              background: starting || running ? TOKENS.s300 : TOKENS.crimson, color: '#fff', border: 'none', padding: '10px 22px',
              borderRadius: 7, fontSize: 13, fontWeight: 700, cursor: starting || running ? 'not-allowed' : 'pointer',
            }}>{running ? 'Copying...' : st.present ? 'Copy the remaining files' : 'Copy files to our storage'}</button>
          )}
          {complete && (
            <div style={{ ...box, background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46' }}>
              <strong>All files are copied.</strong> To switch the website over, add this variable in Netlify (Site configuration, Environment variables), then redeploy:
              <div style={{ marginTop: 8, fontFamily: 'monospace', fontSize: 12.5, background: '#fff', border: '1px solid #A7F3D0', borderRadius: 6, padding: '8px 10px', wordBreak: 'break-all', color: TOKENS.s900 }}>
                VITE_MEDIA_BASE = {st.publicBase || '(R2_PUBLIC_URL is not set on the server)'}
              </div>
              <div style={{ marginTop: 8 }}>Removing the variable and redeploying switches the website back to Cloudinary.</div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default SettingsModule
