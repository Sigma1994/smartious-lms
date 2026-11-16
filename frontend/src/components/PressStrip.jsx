/**
 * PressStrip — "Smartious in the press": the articles about the school on
 * other websites (src/data/press.js), as cards that open the article.
 * Used on the Kenya pages in LandingPage.jsx.
 */
import { PRESS, PRESS_HEADING } from '../data/press.js'

export default function PressStrip({ background = '#fff' }) {
  return (
    <section className="sec" style={{ background, paddingTop: 52, paddingBottom: 52 }}><div className="wrap">
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 26 }}>
          <div className="eyebrow" style={{ justifyContent: 'center', color: '#8B1A2E', marginBottom: 8 }}>As featured in</div>
          <h2 style={{ fontFamily: "'Source Serif 4',Georgia,serif", fontSize: 'clamp(1.6rem,3.2vw,2.2rem)', fontWeight: 400, color: '#080C14', lineHeight: 1.15, margin: 0 }}>{PRESS_HEADING}</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(230px,100%),1fr))', gap: 16 }}>
          {PRESS.map(a => (
            <a key={a.href} href={a.href} target="_blank" rel="noopener noreferrer"
              style={{ display: 'flex', flexDirection: 'column', gap: 8, background: '#FDFAF4', border: '1px solid #E8DFCC', borderRadius: 12, padding: '20px 20px 18px', textDecoration: 'none' }}>
              <span style={{ fontFamily: "'Source Serif 4',Georgia,serif", fontSize: 19, color: '#080C14', lineHeight: 1.2 }}>{a.outlet}</span>
              <span style={{ fontSize: 13.5, color: '#2E3D55', lineHeight: 1.55, flex: 1 }}>{a.title}</span>
              <span style={{ fontSize: 13, fontWeight: 800, color: '#8B1A2E' }}>Read the article</span>
            </a>
          ))}
        </div>
      </div>
    </div></section>
  )
}
