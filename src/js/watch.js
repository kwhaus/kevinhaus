import navHtml from '../pages/nav.html?raw'
import { formatDuration, formatSize, mp4Url } from './delivery-email.js'

// ── WATCH PAGE ────────────────────────────────────────────────────────────────
// kevinhaus.com/watch/<id> (rewritten to /watch.html by netlify.toml).
// Plays one Mux video from a watch link made in admin → Deliver → Watch.
// Add ?preview to the URL to open it without sending a "Watched" notification.
//
// Fixed pages (e.g. showreel.html) use the same layout without a watch link:
// put data-playback-id (and data-title, optional data-poster-time) on #watch.
// Those never send notifications.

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

function setRatio(w, h) {
  if (!w || !h) return
  body.style.setProperty('--ratio', `${w} / ${h}`)
  body.style.setProperty('--ratio-n', String(w / h))
}

// The video's real shape once it loads. Mux's stored width/height can be off
// (rotation flags, non-square pixels), which would put bars around the picture.
function fitToVideo() {
  const sync = () => {
    const v = player.media?.nativeEl || player.media || player
    setRatio(v.videoWidth, v.videoHeight)
  }
  player.addEventListener('loadedmetadata', sync)
  player.addEventListener('resize', sync)
}

document.addEventListener('DOMContentLoaded', async () => {
  const fixed = $('watch').dataset
  const isFixed = !!fixed.playbackId

  let link
  if (isFixed) {
    link = {
      title: fixed.title || '',
      playbackId: fixed.playbackId,
      posterTime: fixed.posterTime,
      duration: 0,
      download: null,
    }
  } else try {
    const id = watchId()
    if (!id) { showMessage('This link is incomplete.'); return }
    const res = await fetch(`/.netlify/functions/get-watch?id=${encodeURIComponent(id)}`)
    if (res.status === 404) { showMessage('This link has expired or doesn’t exist.'); return }
    if (!res.ok) throw new Error(res.status)
    link = await res.json()
  } catch {
    showMessage('Couldn’t load this video. Please try again in a moment.')
    return
  }

  if (link.title) document.title = `${link.title} — Kevin Haus`
  $('watchTitle').textContent = link.title
  $('watchSub').textContent = formatDuration(link.duration)

  // Size the frame to the video's shape; tall videos are capped by height.
  setRatio(link.width, link.height)
  fitToVideo()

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
  if (link.posterTime != null) {
    player.setAttribute('poster', `https://image.mux.com/${link.playbackId}/thumbnail.webp?time=${link.posterTime || 0}&width=1600`)
  }
  player.setAttribute('playback-id', link.playbackId)
  if (!link.duration) {
    player.addEventListener('loadedmetadata', () => {
      $('watchSub').textContent = formatDuration(player.duration)
    }, { once: true })
  }

  if (!isFixed && !new URLSearchParams(window.location.search).has('preview')) {
    fetch('/.netlify/functions/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'watch', watchId: link.id, timestamp: new Date().toISOString() }),
    }).catch(() => {})
  }
})
