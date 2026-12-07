import { useAuth } from '../context/ctx.jsx'

// Shown under every email composer. The writer types the letter from the
// greeting; the email adds the closing (backend lib/composedEmail.js).
// Keep the titles in step with ROLE_TITLES in backend constants/qa.js.
const ROLE_TITLES = {
  admin: 'Principal', dos: 'Dean & Operations', ops_manager: 'Dean & Operations',
  qa: 'Quality Assurance', accountant: 'Accountant', sales: 'Sales & Front Desk',
  teacher: 'Teacher', student: 'Student', parent: 'Parent',
}

export default function SignOffNote({ bulk = false }) {
  const { user } = useAuth() || {}
  const name = `${user?.firstName || ''} ${user?.lastName || ''}`.trim()
  const title = (user?.jobTitle || '').trim() || ROLE_TITLES[user?.role] || ''
  return (
    <div style={{ fontSize: 11.5, color: '#6B6B6B', marginTop: 6, lineHeight: 1.6 }}>
      Start with your greeting, then your message. Leave a blank line between paragraphs.
      {' '}The email ends for you with <strong style={{ color: '#1C2230' }}>Kind regards, {name || 'your name'}{title ? ', ' + title : ''}</strong> and the school's contact details, so there is no need to sign off.
      {bulk && <> Type <code>{'{first name}'}</code> and each person sees their own name.</>}
    </div>
  )
}
