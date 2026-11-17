/* eslint-disable */
// ib.js — labels for the IB Projects module (student, teacher, coordinator and
// parent screens). The keys must match backend/src/constants/ib.js
// (backend/test/ib.test.js checks).

export const PROGRAMMES = [
  { key: 'DP',  label: 'Diploma Programme' },
  { key: 'MYP', label: 'Middle Years Programme' },
]
export const KINDS = [
  { key: 'ia',                label: 'Internal assessment' },
  { key: 'ee',                label: 'Extended Essay' },
  { key: 'tok_exhibition',    label: 'TOK exhibition' },
  { key: 'tok_essay',         label: 'TOK essay' },
  { key: 'cas',               label: 'CAS' },
  { key: 'va_portfolio',      label: 'Visual Arts portfolio' },
  { key: 'va_external',       label: 'Visual Arts study or project' },
  { key: 'va_artworks',       label: 'Visual Arts artworks' },
  { key: 'personal_project',  label: 'Personal Project' },
  { key: 'community_project', label: 'Community Project' },
  { key: 'eportfolio',        label: 'ePortfolio' },
  { key: 'other',             label: 'Other coursework' },
]
export const PROJECT_STATUSES = [
  { key: 'not_started', label: 'Not started',     color: '#4B5563', bg: '#EEF0F3' },
  { key: 'in_progress', label: 'In progress',     color: '#1E40AF', bg: '#DBEAFE' },
  { key: 'submitted',   label: 'Handed in',       color: '#6B21A8', bg: '#F3E8FF' },
  { key: 'returned',    label: 'Changes asked',   color: '#92400E', bg: '#FEF3C7' },
  { key: 'complete',    label: 'Complete',        color: '#065F46', bg: '#D1FAE5' },
]
export const MILESTONE_STATUSES = [
  { key: 'todo',      label: 'To do',            color: '#4B5563', bg: '#EEF0F3' },
  { key: 'submitted', label: 'Waiting for review', color: '#6B21A8', bg: '#F3E8FF' },
  { key: 'changes',   label: 'Changes asked',    color: '#92400E', bg: '#FEF3C7' },
  { key: 'approved',  label: 'Approved',         color: '#065F46', bg: '#D1FAE5' },
]
export const FILE_KINDS = [
  { key: 'draft',    label: 'Draft' },
  { key: 'final',    label: 'Final version' },
  { key: 'evidence', label: 'Evidence' },
  { key: 'artwork',  label: 'Artwork' },
  { key: 'journal',  label: 'Journal page' },
]
export const LEVELS = [{ key: '', label: 'No level' }, { key: 'SL', label: 'Standard Level' }, { key: 'HL', label: 'Higher Level' }]
export const MARKED_BY = [
  { key: 'teacher',  label: 'Marked by the teacher, moderated by the IB' },
  { key: 'examiner', label: 'Marked by an IB examiner' },
  { key: 'school',   label: 'Judged by the school' },
]
// Extended Essay (IB Extended essay guide, first assessment 2027)
export const EE_PATHWAYS = [
  { key: 'subject',           label: 'Subject-focused (one DP subject)' },
  { key: 'interdisciplinary', label: 'Interdisciplinary (two DP subjects)' },
]
export const EE_FRAMEWORKS = [
  { key: 'power',          label: 'Power, equality, justice' },
  { key: 'culture',        label: 'Culture, identity, expression' },
  { key: 'movement',       label: 'Movement, time, space' },
  { key: 'evidence',       label: 'Evidence, measurement, innovation' },
  { key: 'sustainability', label: 'Sustainability, development, change' },
]
export const CAS_STRANDS = [
  { key: 'creativity', label: 'Creativity' },
  { key: 'activity',   label: 'Activity' },
  { key: 'service',    label: 'Service' },
]
export const CAS_OUTCOMES = [
  { key: 'strengths',     label: 'Identify own strengths and develop areas for growth' },
  { key: 'challenges',    label: 'Demonstrate that challenges have been undertaken, developing new skills in the process' },
  { key: 'initiative',    label: 'Demonstrate how to initiate and plan a CAS experience' },
  { key: 'commitment',    label: 'Show commitment to and perseverance in CAS experiences' },
  { key: 'collaboration', label: 'Demonstrate the skills and recognize the benefits of working collaboratively' },
  { key: 'global',        label: 'Demonstrate engagement with issues of global significance' },
  { key: 'ethics',        label: 'Recognize and consider the ethics of choices and actions' },
]
// The five CAS stages, for a series of experiences and for the CAS project.
export const CAS_STAGES = [
  { key: 'investigation', label: 'Investigation' },
  { key: 'preparation',   label: 'Preparation' },
  { key: 'action',        label: 'Action' },
  { key: 'reflection',    label: 'Reflection' },
  { key: 'demonstration', label: 'Demonstration' },
]
export const EXPERIENCE_STATUSES = [
  { key: 'planned',   label: 'Planned',   color: '#4B5563', bg: '#EEF0F3' },
  { key: 'ongoing',   label: 'Ongoing',   color: '#1E40AF', bg: '#DBEAFE' },
  { key: 'completed', label: 'Completed', color: '#6B21A8', bg: '#F3E8FF' },
  { key: 'approved',  label: 'Approved',  color: '#065F46', bg: '#D1FAE5' },
]

export const labelOf = (list, key) => (list.find(x => x.key === key) || {}).label || key || ''
export const countWords = (text) => (String(text || '').trim().match(/[^\s]+/g) || []).length
export const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
/** A student's curriculum → 'DP' | 'MYP' | '' (the same rule as backend lib/ib.js programmeOf). */
export function programmeOf(curriculum) {
  const c = [].concat(curriculum || []).join(' ')
  if (/IB\s*DP|IBDP|Diploma \(DP\)|IB Diploma/i.test(c)) return 'DP'
  if (/IB\s*MYP|IBMYP|Middle Years/i.test(c)) return 'MYP'
  return ''
}
