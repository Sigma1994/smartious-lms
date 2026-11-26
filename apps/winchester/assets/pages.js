// The request form on city, subject, language and test preparation pages.
// Requests go to the Smartious admissions team as enquiries.
(function () {
  var API = 'https://smartious-backend.onrender.com/api/inquiries/public'
  var HELP = 'Please try again, or message us on WhatsApp at +254 745 021 212.'
  document.querySelectorAll('form.lead').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault()
      var d = f.dataset, v = function (n) { return (f.elements[n].value || '').trim() }
      var err = f.querySelector('.err'), btn = f.querySelector('button[type=submit]')
      var name = v('name'), contact = v('contact')
      err.hidden = true
      if (name.length < 2 || contact.length < 5) { err.textContent = 'Please give your name and a WhatsApp number or email.'; err.hidden = false; return }
      var body = {
        source: 'website', sourcePage: 'winchester' + location.pathname, campaignTag: 'winchester-tutor-request',
        parentName: name, country: d.country || '', city: d.city || '', curriculum: d.service, studentGrade: v('level'),
        message: 'Winchester tutor request from the page ' + location.pathname + '. ' + d.service + (d.city ? ', ' + d.city : '') + '. Level: ' + v('level') + '.' + (v('when') ? ' Free: ' + v('when') + '.' : ''),
      }
      body[contact.indexOf('@') > -1 ? 'parentEmail' : 'parentPhone'] = contact
      btn.disabled = true; btn.textContent = 'Sending...'
      fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {} }).then(function (j) { if (!r.ok || j.success === false) throw new Error(j.message || 'We could not send that. ' + HELP) }) })
        .then(function () { f.hidden = true; f.parentNode.querySelector('.done').hidden = false })
        .catch(function (x) { err.textContent = /fetch|network/i.test(x.message) ? 'We could not reach our system. ' + HELP : x.message; err.hidden = false })
        .then(function () { btn.disabled = false; btn.textContent = 'Send request' })
    })
  })
})()
