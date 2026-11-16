/**
 * lib/remuxWebm.js — make a lesson recording seekable.
 *
 * The teacher's browser records with MediaRecorder and sends the WebM in
 * chunks. A file built that way has no duration and no seek index, so a
 * player shows no timeline and cannot jump forward or back quickly.
 *
 * remuxWebm() copies the file through ffmpeg without re-encoding. That
 * only rewrites the container, so it is fast and the picture and sound
 * are untouched, and the copy carries the duration and the index.
 *
 * It never throws. If ffmpeg is missing or fails, it resolves to null and
 * the caller uploads the original recording as before.
 */
const fs = require('fs')
const { spawn } = require('child_process')

function ffmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH
  try { return require('ffmpeg-static') } catch { return null }
}

/**
 * @param {string} input   path of the recorded .webm
 * @param {number} [timeoutMs]
 * @returns {Promise<{ path: string, bytes: number } | null>}
 */
function remuxWebm(input, timeoutMs = 10 * 60 * 1000) {
  return new Promise((resolve) => {
    const bin = ffmpegPath()
    if (!bin || !fs.existsSync(input)) return resolve(null)
    const output = input.replace(/\.webm$/i, '') + '.seekable.webm'
    let done = false
    const finish = (ok) => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (!ok) { fs.unlink(output, () => {}); return resolve(null) }
      fs.stat(output, (err, st) => {
        if (err || !st.size) { fs.unlink(output, () => {}); return resolve(null) }
        resolve({ path: output, bytes: st.size })
      })
    }
    let child
    try {
      // -c copy: no re-encoding. -cues_to_front puts the seek index at the
      // start of the file so a player can jump before it has loaded the end.
      child = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', input,
        '-c', 'copy', '-cues_to_front', '1', '-reserve_index_space', '256k', output], { stdio: 'ignore' })
    } catch { return resolve(null) }
    const timer = setTimeout(() => { try { child.kill('SIGKILL') } catch { /* gone */ } finish(false) }, timeoutMs)
    child.on('error', () => finish(false))
    child.on('exit', (code) => finish(code === 0))
  })
}

module.exports = { remuxWebm, ffmpegPath }
