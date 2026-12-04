/**
 * lib/publicPage.js — the small branded page shown to someone who opens a
 * link from one of our emails without signing in (pay an invoice, withdraw
 * an assessment request). Self-contained: no scripts, no outside files.
 */
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

function publicPage({ title, body, status = 200 }, res) {
  res.status(status).set({
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
  }).send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} | Smartious Homeschool</title>
<style>
body{margin:0;background:#FDFAF4;color:#1E1A17;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;line-height:1.6}
main{max-width:480px;margin:0 auto;padding:36px 20px}
.brand{font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;color:#8B1A2E;margin-bottom:26px}
.brand i{color:#C9973A}.brand span{display:block;font-family:inherit;font-size:10px;letter-spacing:3px;color:#8A6212;font-weight:700}
h1{font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.25;margin:0 0 16px}
p{margin:0 0 12px}
dl{margin:0 0 18px;display:grid;grid-template-columns:auto 1fr;gap:8px 18px;background:#fff;border:1px solid #E8E2D6;border-radius:10px;padding:16px 18px}
dt{color:#6B6B6B;font-size:13px}dd{margin:0;font-weight:700;text-align:right}
.charge{border:1px solid #C9973A;border-left:4px solid #C9973A;border-radius:10px;background:#fff;padding:14px 18px;margin-bottom:14px}
.charge span{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#8A6212;font-weight:700}
.charge b{font-family:Georgia,serif;font-size:30px;color:#8B1A2E}
.btn{display:block;text-align:center;background:#8B1A2E;color:#fff;text-decoration:none;font-weight:700;font-size:16px;padding:15px 20px;border-radius:10px;margin:18px 0 12px}
.btn.quiet{background:#fff;color:#8B1A2E;border:1.5px solid #8B1A2E}
.muted{color:#6B6B6B;font-size:13.5px;margin:0 0 10px}
.foot{margin-top:30px;padding-top:14px;border-top:1px solid #E8E2D6;font-size:12px;color:#6B6B6B}
</style></head>
<body><main><div class="brand">Smart<i>ious</i><span>HOMESCHOOL</span></div>${body}
<p class="foot">Smartious Homeschool &middot; hello@smartioushomeschool.com &middot; WhatsApp +254 745 021 212</p></main></body></html>`)
}

module.exports = { publicPage, esc }
