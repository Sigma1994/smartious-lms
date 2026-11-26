/**
 * lib/errorWords.js — plain words for a failed request, so nobody is shown
 * "Request failed with status code 401".
 *
 * The server's own message wins when it sent one. Otherwise the status
 * code, or the kind of failure, is turned into a sentence that says what
 * happened and what to do. Used by the api interceptor (context/ctx.jsx),
 * which puts the result on err.message, and by the upload helpers.
 */
const BY_STATUS = {
  400: 'Something in that request was not right. Please check what you entered and try again.',
  401: 'You are not signed in, or your session has ended. Please sign in again.',
  403: 'You do not have permission to do that. If you think you should, ask the school office.',
  404: 'We could not find that. It may have been moved or deleted.',
  408: 'That took too long. Please check your connection and try again.',
  409: 'That clashes with something already saved. Refresh the page and try again.',
  410: 'That is no longer available.',
  413: 'That file is too large. Please choose a smaller one.',
  415: 'That type of file is not accepted.',
  422: 'Some of the details were not accepted. Please check them and try again.',
  429: 'Too many attempts in a short time. Please wait a few minutes and try again.',
  500: 'Something went wrong on our side. Please try again in a moment.',
  502: 'The system is restarting or busy. Please try again in a moment.',
  503: 'The system is busy or being updated. Please try again in a moment.',
  504: 'The system took too long to answer. Please try again in a moment.',
}

/** Words for a status code alone. */
export function wordsForStatus(status) {
  const n = Number(status)
  if (BY_STATUS[n]) return BY_STATUS[n]
  if (n >= 500) return BY_STATUS[500]
  if (n >= 400) return 'That could not be done. Please try again.'
  return 'Something went wrong. Please try again.'
}

// A message that is really just a code or a library's default text.
const LOOKS_LIKE_CODE = /^(request failed with status code \d+|network error|timeout of \d+ms exceeded|error:? ?\d{3}|\d{3})$/i

/** Words for a failed api call (an axios error). */
export function wordsForError(err) {
  const status = err && err.response && err.response.status
  const data = err && err.response && err.response.data
  const fromServer = data && typeof data === 'object' ? (data.message || data.error) : ''
  if (typeof fromServer === 'string' && fromServer.trim() && !LOOKS_LIKE_CODE.test(fromServer.trim())) return fromServer.trim()
  if (status) return wordsForStatus(status)
  if (err && (err.code === 'ECONNABORTED' || /timeout/i.test(err.message || ''))) return BY_STATUS[408]
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'You are offline. Check your internet connection and try again.'
  return 'We could not reach the system. Check your internet connection and try again.'
}

/** Words for a file upload that the storage service refused. */
export function wordsForUpload(status) {
  const n = Number(status)
  if (n === 403) return 'The upload link has expired. Please try the upload again.'
  if (n === 413) return BY_STATUS[413]
  if (n >= 500) return 'The file store is busy. Please try the upload again in a moment.'
  return 'The upload did not go through. Please try again.'
}
