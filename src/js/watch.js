import navHtml from '../pages/nav.html?raw'
import { formatDuration, formatSize, mp4Url } from './delivery-email.js'

// ── WATCH PAGE ────────────────────────────────────────────────────────────────
// kevinhaus.com/watch/<id> (rewritten to /watch.html by netlify.toml).
// Plays one Mux video from a watch link made in admin → Deliver → Watch.
// Add ?preview to the URL to open it without sending a "Watched" notification.

const navMount = document.getElementById('kh-nav-mount')
if (navMount && !navMount.innerHTML.trim()) navMount.innerHTML = navHtml

const $ = (id) => document.getElementById(id)
const body = $('watchBody'), player = $('watchPlayer')
const messageEl = $('watchMessage'), downloadEl = $('watchDownload')

function showMessage(msg) {
  messageEl.textContent = msg
  messageEl.hidden = false
  body.hidden = true
}

function watchId() {
  const fromPath = window.location.pathname.match(/^\/watch\/([a-z0-9]+)\/?$/)
  return fromPath?.[1] || new URLSearchParams(window.location.search).get('id') || ''
}

document.addEventListener('DOMContentLoaded', async () => {
  const id = watchId()
  if (!id) { showMessage('This link is incomplete.'); return }

  let link
  try {
    const res = await fetch(`/.netlify/functions/get-watch?id=${encodeURIComponent(id)}`)
    if (res.status === 404) { showMessage('This link has expired or doesn’t exist.'); return }
    if (!res.ok) throw new Error(res.status)
    link = await res.json()
  } catch {
    showMessage('Couldn’t load this video. Please try again in a moment.')
    return
  }

  document.title = `${link.title} — Kevin Haus`
  $('watchTitle').textContent = link.title
  $('watchSub').textContent = formatDuration(link.duration)

  // Size the frame to the video's shape; tall videos are capped by height.
  if (link.width && link.height) {
    body.style.setProperty('--ratio', `${link.width} / ${link.height}`)
    body.style.setProperty('--ratio-n', String(link.width / link.height))
  }

  if (link.download) {
    downloadEl.href = mp4Url(link.playbackId, link.download.name)
    downloadEl.textContent = link.download.bytes ? `Download · ${formatSize(link.download.bytes)}` : 'Download'
    downloadEl.hidden = false
  }

  messageEl.hidden = true
  body.hidden = false

  // mux-player loads from a CDN script; wait until it's registered.
  await customElements.whenDefined('mux-player')
  player.setAttribute('metadata-video-title', link.title)
  player.setAttribute('poster', `https://image.mux.com/${link.playbackId}/thumbnail.webp?time=${link.posterTime || 0}&width=1600`)
  player.setAttribute('playback-id', link.playbackId)

  if (!new URLSearchParams(window.location.search).has('preview')) {
    fetch('/.netlify/functions/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'watch', watchId: link.id, timestamp: new Date().toISOString() }),
    }).catch(() => {})
  }
})
