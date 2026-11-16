/**
 * components/RecordingPlayer.jsx
 * Player for recorded lessons, with a timeline you can drag and buttons
 * to jump 10 seconds back or forward.
 *
 * Why not the browser's own controls: lesson recordings are made in the
 * teacher's browser, and older ones carry no length inside the file. The
 * browser then shows no timeline at all, so a student cannot move through
 * the lesson. This player takes the length from our own records
 * (`durationSec`) when the file does not state it, and draws the timeline
 * itself.
 *
 * Keys, when the player has focus: Space or K play and pause, Left and
 * Right move 10 seconds, F full screen, M mute.
 *
 * Props:
 *   src          video address
 *   durationSec  length from our records, used when the file has none
 *   poster, title, autoPlay
 *   style        extra style for the outer box (give it a height or ratio)
 */
import React, { useCallback, useEffect, useRef, useState } from 'react'

const SKIP = 10
const RATES = [0.75, 1, 1.25, 1.5, 2]
const GOLD = '#E4C689'

const clock = (s) => {
  if (!isFinite(s) || s < 0) s = 0
  s = Math.floor(s)
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0')
}

const Icon = ({ d, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">{d}</svg>
)
const I = {
  play:  <path d="M8 5v14l11-7z" />,
  pause: <path d="M6 5h4v14H6zM14 5h4v14h-4z" />,
  back:  <path d="M11 6V2L5 7l6 5V8a6 6 0 1 1-6 6H3a8 8 0 1 0 8-8z" />,
  fwd:   <path d="M13 6V2l6 5-6 5V8a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z" />,
  vol:   <path d="M4 9v6h4l5 5V4L8 9zM16 8.5a4 4 0 0 1 0 7z" />,
  mute:  <path d="M4 9v6h4l5 5V4L8 9zM21 9.4 19.6 8 17 10.6 14.4 8 13 9.4l2.6 2.6-2.6 2.6 1.4 1.4 2.6-2.6 2.6 2.6 1.4-1.4-2.6-2.6z" />,
  full:  <path d="M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z" />,
}

const btn = {
  background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', padding: 6, borderRadius: 6,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 3, fontFamily: 'inherit', fontSize: 11.5, fontWeight: 700,
}

export default function RecordingPlayer({ src, durationSec = 0, poster, title = 'Recorded lesson', autoPlay = false, style }) {
  const boxRef = useRef(null)
  const vRef = useRef(null)
  const hideRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [fileDur, setFileDur] = useState(0)      // length stated by the file, when it has one
  const [buffered, setBuffered] = useState(0)
  const [drag, setDrag] = useState(null)          // position while the timeline is being dragged
  const [rate, setRate] = useState(1)
  const [muted, setMuted] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [failed, setFailed] = useState(false)
  const [showBar, setShowBar] = useState(true)

  // The file's own length wins; otherwise our record of it. If playback
  // runs past a rounded record, the timeline simply grows with it.
  const total = Math.max(fileDur || Number(durationSec) || 0, time)
  const shown = drag == null ? time : drag

  const wake = useCallback(() => {
    setShowBar(true)
    clearTimeout(hideRef.current)
    hideRef.current = setTimeout(() => { if (vRef.current && !vRef.current.paused) setShowBar(false) }, 3000)
  }, [])
  useEffect(() => () => clearTimeout(hideRef.current), [])

  // A new recording starts from the beginning.
  useEffect(() => { setTime(0); setFileDur(0); setBuffered(0); setDrag(null); setFailed(false); setPlaying(false); setShowBar(true) }, [src])

  const toggle = () => { const v = vRef.current; if (!v) return; if (v.paused) v.play().catch(() => {}); else v.pause(); wake() }
  const seek = (t) => {
    const v = vRef.current; if (!v) return
    const max = total > 0 ? total : Infinity
    const to = Math.max(0, Math.min(t, max === Infinity ? t : max - 0.25))
    try { v.currentTime = to } catch { /* not ready */ }
    setTime(to); wake()
  }
  const skip = (by) => seek((vRef.current?.currentTime || 0) + by)
  const setSpeed = (r) => { setRate(r); if (vRef.current) vRef.current.playbackRate = r }
  const fullscreen = () => {
    const el = boxRef.current; if (!el) return
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document)
      else if (el.requestFullscreen) el.requestFullscreen()
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen()
      else vRef.current?.webkitEnterFullscreen?.()   // iPhone: only the video itself can go full screen
    } catch { /* not allowed */ }
  }

  const onKey = (e) => {
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return
    const k = e.key
    if (k === ' ' || k === 'k' || k === 'K') { e.preventDefault(); toggle() }
    else if (k === 'ArrowLeft') { e.preventDefault(); skip(-SKIP) }
    else if (k === 'ArrowRight') { e.preventDefault(); skip(SKIP) }
    else if (k === 'f' || k === 'F') { e.preventDefault(); fullscreen() }
    else if (k === 'm' || k === 'M') { e.preventDefault(); const v = vRef.current; if (v) { v.muted = !v.muted; setMuted(v.muted) } }
  }

  const readDuration = () => { const d = vRef.current?.duration; if (isFinite(d) && d > 0) setFileDur(d) }
  const readBuffered = () => {
    const v = vRef.current; if (!v || !v.buffered.length) return
    let end = 0
    for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 1) end = Math.max(end, v.buffered.end(i))
    setBuffered(isFinite(end) ? end : 0)
  }

  const pct = (x) => (total > 0 ? Math.max(0, Math.min(100, (x / total) * 100)) : 0)

  return (
    <div ref={boxRef} tabIndex={0} role="group" aria-label={title} onKeyDown={onKey}
      onMouseMove={wake} onTouchStart={wake} onMouseLeave={() => { if (playing) setShowBar(false) }}
      onContextMenu={e => e.preventDefault()}
      style={{ position: 'relative', width: '100%', height: '100%', background: '#000', outline: 'none', overflow: 'hidden', fontFamily: "'DM Sans',system-ui,sans-serif", ...style }}>
      <video ref={vRef} src={src} poster={poster || undefined} autoPlay={autoPlay} playsInline preload="metadata"
        controlsList="nodownload" disablePictureInPicture
        onClick={toggle}
        onPlay={() => { setPlaying(true); wake() }}
        onPause={() => { setPlaying(false); setShowBar(true) }}
        onEnded={() => { setPlaying(false); setShowBar(true) }}
        onTimeUpdate={e => { if (drag == null) setTime(e.currentTarget.currentTime); readBuffered() }}
        onLoadedMetadata={readDuration} onDurationChange={readDuration} onProgress={readBuffered}
        onWaiting={() => setWaiting(true)} onPlaying={() => setWaiting(false)} onSeeked={() => setWaiting(false)} onCanPlay={() => setWaiting(false)}
        onVolumeChange={e => setMuted(e.currentTarget.muted)}
        onError={() => setFailed(true)}
        style={{ width: '100%', height: '100%', display: 'block', objectFit: 'contain', background: '#000', cursor: 'pointer' }} />

      {failed && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center', color: '#fff', fontSize: 14, background: 'rgba(0,0,0,.7)' }}>
          This recording could not be played. Please check your connection and try again.
        </div>
      )}

      {!failed && !playing && (
        <button type="button" onClick={toggle} aria-label="Play"
          style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: 68, height: 68, borderRadius: '50%', border: 'none', background: 'rgba(125,16,37,.92)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 28px rgba(0,0,0,.45)' }}>
          <Icon d={I.play} size={30} />
        </button>
      )}
      {!failed && playing && waiting && (
        <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', color: '#fff', fontSize: 13, fontWeight: 700, background: 'rgba(0,0,0,.55)', padding: '8px 14px', borderRadius: 999 }}>Loading...</div>
      )}

      {!failed && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '26px 12px 8px', background: 'linear-gradient(0deg, rgba(0,0,0,.82), rgba(0,0,0,0))', opacity: showBar ? 1 : 0, transition: 'opacity .25s', pointerEvents: showBar ? 'auto' : 'none' }}>
          {/* Timeline */}
          <div style={{ position: 'relative', height: 18, display: 'flex', alignItems: 'center' }}>
            <div style={{ position: 'absolute', left: 0, right: 0, height: 5, borderRadius: 3, background: 'rgba(255,255,255,.25)' }} />
            <div style={{ position: 'absolute', left: 0, width: pct(buffered) + '%', height: 5, borderRadius: 3, background: 'rgba(255,255,255,.4)' }} />
            <div style={{ position: 'absolute', left: 0, width: pct(shown) + '%', height: 5, borderRadius: 3, background: GOLD }} />
            <div style={{ position: 'absolute', left: `calc(${pct(shown)}% - 7px)`, width: 14, height: 14, borderRadius: '50%', background: GOLD, boxShadow: '0 1px 4px rgba(0,0,0,.5)', display: total > 0 ? 'block' : 'none' }} />
            <input type="range" min={0} max={total > 0 ? total : 0} step={1} value={Math.min(shown, total || 0)} disabled={!(total > 0)}
              aria-label="Position in the recording" aria-valuetext={clock(shown) + ' of ' + clock(total)}
              onChange={e => { setDrag(Number(e.target.value)); wake() }}
              onMouseUp={() => { if (drag != null) { seek(drag); setDrag(null) } }}
              onTouchEnd={() => { if (drag != null) { seek(drag); setDrag(null) } }}
              onKeyUp={() => { if (drag != null) { seek(drag); setDrag(null) } }}
              onBlur={() => { if (drag != null) { seek(drag); setDrag(null) } }}
              style={{ position: 'absolute', left: 0, width: '100%', height: 18, margin: 0, opacity: 0, cursor: total > 0 ? 'pointer' : 'default' }} />
          </div>

          {/* Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 2, color: '#fff', marginTop: 2 }}>
            <button type="button" style={btn} onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}><Icon d={playing ? I.pause : I.play} size={22} /></button>
            <button type="button" style={btn} onClick={() => skip(-SKIP)} aria-label="Back 10 seconds" title="Back 10 seconds"><Icon d={I.back} />10</button>
            <button type="button" style={btn} onClick={() => skip(SKIP)} aria-label="Forward 10 seconds" title="Forward 10 seconds">10<Icon d={I.fwd} /></button>
            <span style={{ fontSize: 12.5, fontWeight: 600, marginLeft: 6, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {clock(shown)}{total > 0 ? ' / ' + clock(total) : ''}
            </span>
            <span style={{ flex: 1 }} />
            <select value={rate} onChange={e => setSpeed(Number(e.target.value))} aria-label="Playback speed"
              style={{ background: 'rgba(255,255,255,.14)', color: '#fff', border: 'none', borderRadius: 6, padding: '4px 6px', fontSize: 12, fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}>
              {RATES.map(r => <option key={r} value={r} style={{ color: '#000' }}>{r}x</option>)}
            </select>
            <button type="button" style={btn} aria-label={muted ? 'Unmute' : 'Mute'}
              onClick={() => { const v = vRef.current; if (v) { v.muted = !v.muted; setMuted(v.muted) } }}><Icon d={muted ? I.mute : I.vol} /></button>
            <button type="button" style={btn} onClick={fullscreen} aria-label="Full screen"><Icon d={I.full} /></button>
          </div>
        </div>
      )}
    </div>
  )
}
