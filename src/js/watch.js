import navHtml from '../pages/nav.html?raw'
import { formatDuration, formatSize, mp4Url } from './delivery-email.js'

// ── WATCH PAGE ────────────────────────────────────────────────────────────────
// kevinhaus.com/watch/<id> (rewritten to /watch.html by netlify.toml).
// Plays one Mux video from a watch link made in admin → Deliver → Watch.
// Audio-only links (link.audio) get mux-player's slim audio bar instead.
// Add ?preview to the URL to open it without sending a "Watched" notification.
//
// Fixed pages (e.g. showreel.html) use the same layout without a watch link:
// put data-playback-id (and data-title, optional data-poster-time) on #watch.
// Those never send notifications. If the page has a #showreelGrid, clicking a
// tile swaps that video into the player (and puts #<slug> in the URL).
// /showreel/<name> is the same page but sends a "Showreel opened: <name>" email.

let subMeta = ''   // text before the running time under the title (e.g. year)

const navMount = document.getElementById('kh-nav-mount')
if (navMount && !navMount.innerHTML.trim()) navMount.innerHTML = navHtml

const $ = (id) => document.getElementById(id)
const body = $('watchBody'), player = $('watchPlayer')
const messageEl = $('watchMessage'), downloadEl = $('watchDownload')

// Lets main.js lift the logo screen once the player has its real shape.
function playerReady() {
  if (document.documentElement.dataset.playerReady) return
  document.documentElement.dataset.playerReady = '1'
  document.dispatchEvent(new Event('kh:player-ready'))
}

function showMessage(msg) {
  playerReady()
  messageEl.textContent = msg
  messageEl.hidden = false
  body.hidden = true
}

function watchId() {
  const fromPath = window.location.pathname.match(/^\/watch\/([a-z0-9]+)\/?$/)
  return fromPath?.[1] || new URLSearchParams(window.location.search).get('id') || ''
}

// ── SHOWREEL GRID ─────────────────────────────────────────────────────────────
function initGrid() {
  const grid = $('showreelGrid')
  if (!grid) return
  const tiles = [...grid.querySelectorAll('.kh-sr-link')]

  const select = (tile, play) => {
    const d = tile.dataset
    tiles.forEach(t => t === tile ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current'))
    $('watchTitle').textContent = d.title
    subMeta = d.meta || ''
    $('watchSub').textContent = subMeta
    document.title = `${d.title} — Kevin Haus`
    const [w, h] = (d.ratio || '').split(':').map(Number)
    setRatio(w, h)
    if (play) player.setAttribute('autoplay', '')
    else player.removeAttribute('autoplay')
    player.setAttribute('metadata-video-title', d.title)
    if (d.posterTime != null) {
      player.setAttribute('poster', `https://image.mux.com/${d.playbackId}/thumbnail.webp?time=${d.posterTime}&width=1600`)
    } else {
      player.removeAttribute('poster')
    }
    player.setAttribute('playback-id', d.playbackId)
    history.replaceState(null, '', d.slug ? `#${d.slug}` : window.location.pathname)
  }

  grid.addEventListener('click', e => {
    const tile = e.target.closest('.kh-sr-link')
    // Cmd/Ctrl/Shift-click still opens the project page.
    if (!tile || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    if (tile.getAttribute('aria-current') !== 'true') select(tile, true)
    $('watch').scrollIntoView({ behavior: 'smooth', block: 'start' })
  })

  // Linked straight to a video: /showreel#nothing-purple-strings
  const start = tiles.find(t => t.dataset.slug && t.dataset.slug === window.location.hash.slice(1))
  if (start) select(start, false)
}

// Some encodes carry a row or two of black at the very top and bottom of the
// picture, which shows as a thin dark line on the light page. The frame is
// made this much shorter than the video and the player is centred in it, so
// half of it is hidden at each edge (0.5% top and bottom, nothing at the
// sides). Keep in step with --trim in .kh-watch-frame (styles.scss).
const EDGE_TRIM = 0.01

function setRatio(w, h) {
  if (!w || !h) return
  const shown = h * (1 - EDGE_TRIM)
  body.style.setProperty('--ratio', `${w} / ${shown}`)
  body.style.setProperty('--ratio-n', String(w / shown))
}

// The video's real shape once it loads. Mux's stored width/height can be off
// (rotation flags, non-square pixels), which would put bars around the picture.
function fitToVideo() {
  const sync = () => {
    const v = player.media?.nativeEl || player.media || player
    setRatio(v.videoWidth, v.videoHeight)
    if (v.videoWidth) playerReady()
  }
  player.addEventListener('loadedmetadata', sync)
  player.addEventListener('resize', sync)
  player.addEventListener('error', playerReady)
}

document.addEventListener('DOMContentLoaded', async () => {
  const fixed = $('watch').dataset
  const isFixed = !!fixed.playbackId

  let link
  if (isFixed) {
    const [width, height] = (fixed.ratio || '').split(':').map(Number)
    link = {
      title: fixed.title || '',
      width,
      height,
      playbackId: fixed.playbackId,
      posterTime: fixed.posterTime,
      duration: 0,
      download: null,
    }
  } else try {
    const id = watchId()
    if (!id) { showMessage('This link is incomplete.'); return }
    const load = () => fetch(`/.netlify/functions/get-watch?id=${encodeURIComponent(id)}`)
    let res = await load()
    // A brand-new link can briefly read as missing; check once more before
    // telling the viewer it has expired.
    if (res.status === 404) {
      await new Promise(r => setTimeout(r, 2500))
      res = await load()
    }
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

  if (link.audio) {
    body.classList.add('is-audio')
  } else {
    // Size the frame to the video's shape; tall videos are capped by height.
    setRatio(link.width, link.height)
    fitToVideo()
  }

  if (link.download) {
    downloadEl.href = mp4Url(link.playbackId, link.download.name, link.audio)
    downloadEl.textContent = link.download.bytes ? `Download · ${formatSize(link.download.bytes)}` : 'Download'
    downloadEl.hidden = false
  }

  messageEl.hidden = true
  body.hidden = false

  // mux-player loads from a CDN script; wait until it's registered.
  await customElements.whenDefined('mux-player')
  player.setAttribute('metadata-video-title', link.title)
  if (link.audio) {
    player.setAttribute('audio', '')
    playerReady()   // no picture to wait for
  } else if (link.posterTime != null) {
    player.setAttribute('poster', `https://image.mux.com/${link.playbackId}/thumbnail.webp?time=${link.posterTime || 0}&width=1600`)
  }
  player.setAttribute('playback-id', link.playbackId)
  player.addEventListener('loadedmetadata', () => {
    $('watchSub').textContent = [subMeta, formatDuration(player.duration || link.duration)].filter(Boolean).join(' · ')
  })

  initGrid()

  // /showreel/<name> → tell Kevin who opened it. Plain /showreel stays quiet.
  const showreelTag = window.location.pathname.match(/^\/showreel\/([a-z0-9][a-z0-9-]{0,59})\/?$/i)?.[1]
  if (showreelTag && !new URLSearchParams(window.location.search).has('preview')) {
    fetch('/.netlify/functions/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'showreel', tag: showreelTag.toLowerCase(), timestamp: new Date().toISOString() }),
    }).catch(() => {})
  }

  if (!isFixed && !new URLSearchParams(window.location.search).has('preview')) {
    fetch('/.netlify/functions/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'watch', watchId: link.id, timestamp: new Date().toISOString() }),
    }).catch(() => {})
  }
})
