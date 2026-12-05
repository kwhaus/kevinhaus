import config from './site.config.js'
import navHtml from '../pages/nav.html?raw'

// ── INJECT NAV ────────────────────────────────────────────────────────────────
const navMount = document.getElementById('kh-nav-mount')
if (navMount && !navMount.innerHTML.trim()) navMount.innerHTML = navHtml

// ── SHUFFLE ───────────────────────────────────────────────────────────────────
function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function preload(src) {
  const img = new Image()
  img.src = src
}

// ── READ PRERENDERED DATA ─────────────────────────────────────────────────────
// build/prerender.js bakes both of these into index.html. No fetch, so the first
// still is already painting while this module parses.
function readJson(id) {
  const el = document.getElementById(id)
  if (!el) return null
  try {
    return JSON.parse(el.textContent)
  } catch (err) {
    console.error(`Could not parse #${id}:`, err)
    return null
  }
}

// ── INIT ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {

  const stillImg  = document.getElementById('stillImg')
  const stillWrap = document.getElementById('stillWrap')
  const loopVideo = document.getElementById('stillLoop')

  // Motion loops are skipped (stills only) for people who ask for reduced
  // motion or have data saver on.
  const motionOk =
    !!loopVideo &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !(navigator.connection && navigator.connection.saveData)
  if (!stillWrap || !stillImg) return

  const stillPool = readJson('kh-stills') || []
  const hero      = readJson('kh-hero')

  if (stillPool.length === 0) {
    stillWrap.style.display = 'none'
    return
  }

  // Start from the still already in the HTML, then shuffle the remainder — so
  // there's no swap on load, but the cycle is still randomised.
  function orderedPool() {
    if (!hero) return shuffle(stillPool)
    const rest = stillPool.filter(s => s.src !== hero.src)
    return [hero, ...shuffle(rest)]
  }

  let pool           = orderedPool()
  let currentIndex   = 0
  let currentVideoId = pool[0].videoId
  let currentVideoUrl = pool[0].url
  let cycleTimer     = null
  let slotStart      = 0

  // ── SHOW STILL ─────────────────────────────────────────────────────────────
  function showStill(index) {
    const item = pool[index % pool.length]
    currentVideoId = item.videoId
    currentVideoUrl = item.url
    stillImg.src = item.src
    stillImg.alt = item.videoTitle
    showLoop(item)
    preload(pool[(index + 1) % pool.length].src)
    preload(pool[(index - 1 + pool.length) % pool.length].src)
  }

  // ── MOTION LOOP ────────────────────────────────────────────────────────────
  // The still is always set first, so it's what you see while the video loads,
  // and what stays if the video can't play. The video fades in over it on its
  // first frame.
  function showLoop(item) {
    if (!loopVideo) return
    loopVideo.classList.remove('is-playing')
    if (!motionOk || !item.loop) {
      if (loopVideo.getAttribute('src')) {
        loopVideo.pause()
        loopVideo.removeAttribute('src')
        loopVideo.load()
      }
      loopVideo.hidden = true
      return
    }
    loopVideo.hidden = false
    loopVideo.preload = 'auto'
    loopVideo.src = item.loop
    const p = loopVideo.play()
    if (p && p.catch) p.catch(() => {})   // autoplay refused → the still stays
  }

  if (loopVideo) {
    loopVideo.addEventListener('playing', () => {
      if (!loopVideo.getAttribute('src')) return
      const firstPlay = !loopVideo.classList.contains('is-playing')
      loopVideo.classList.add('is-playing')
      // Give a loop at least one full play before moving on, even if it's
      // longer than the usual still hold time.
      if (firstPlay && isFinite(loopVideo.duration)) {
        const elapsed = Date.now() - slotStart
        scheduleNext(Math.max(config.stillHoldTime - elapsed, loopVideo.duration * 1000))
      }
    })
    loopVideo.addEventListener('error', () => {
      loopVideo.classList.remove('is-playing')
      loopVideo.hidden = true
    })
  }

  // ── NAVIGATION ─────────────────────────────────────────────────────────────
  function goTo(direction) {
    currentIndex = (currentIndex + direction + pool.length) % pool.length
    if (direction === 1 && currentIndex === 0) pool = shuffle(stillPool)
    showStill(currentIndex)
  }

  function scheduleNext(delay = config.stillHoldTime) {
    clearTimeout(cycleTimer)
    cycleTimer = setTimeout(() => { goTo(1); resetCycle() }, delay)
  }

  function resetCycle() {
    slotStart = Date.now()
    scheduleNext()
  }

  // ── CLICK → VIDEO ──────────────────────────────────────────────────────────
  let isDragging = false

  stillWrap.addEventListener('click', () => {
    if (!isDragging && currentVideoId !== null) {
      window.location.href = currentVideoUrl || '/work.html'
    }
  })

  // ── TOUCH SWIPE ────────────────────────────────────────────────────────────
  const SWIPE_THRESHOLD = 40
  let touchStartX = null
  let touchStartY = null

  stillWrap.addEventListener('touchstart', e => {
    touchStartX = e.touches[0].clientX
    touchStartY = e.touches[0].clientY
  }, { passive: true })

  stillWrap.addEventListener('touchend', e => {
    if (touchStartX === null) return
    const dx = e.changedTouches[0].clientX - touchStartX
    const dy = e.changedTouches[0].clientY - touchStartY
    if (Math.abs(dx) > SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
      goTo(dx < 0 ? 1 : -1)
      resetCycle()
    }
    touchStartX = null
    touchStartY = null
  })

  // ── MOUSE DRAG ─────────────────────────────────────────────────────────────
  let mouseStartX = null

  stillWrap.addEventListener('mousedown', e => {
    if (e.target.closest('button, a')) return
    mouseStartX = e.clientX
    isDragging  = false
  })

  window.addEventListener('mousemove', e => {
    if (mouseStartX !== null && Math.abs(e.clientX - mouseStartX) > 8) {
      isDragging = true
      stillWrap.style.cursor = 'grabbing'
    }
  })

  window.addEventListener('mouseup', e => {
    if (mouseStartX === null) return
    const dx = e.clientX - mouseStartX
    stillWrap.style.cursor = 'pointer'
    if (Math.abs(dx) > SWIPE_THRESHOLD) {
      goTo(dx < 0 ? 1 : -1)
      resetCycle()
    }
    mouseStartX = null
    setTimeout(() => { isDragging = false }, 10)
  })

  stillWrap.addEventListener('mouseleave', () => {
    if (mouseStartX !== null) {
      mouseStartX = null
      stillWrap.style.cursor = 'pointer'
    }
  })

  // ── ARROW KEYS ─────────────────────────────────────────────────────────────
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { goTo(1);  resetCycle() }
    if (e.key === 'ArrowLeft')  { goTo(-1); resetCycle() }
  })

  // ── START ──────────────────────────────────────────────────────────────────
  // Don't call showStill(0) — the hero is already in the HTML and reassigning
  // src would discard an in-flight fetch. Just warm the neighbours.
  preload(pool[1 % pool.length].src)
  preload(pool[pool.length - 1].src)
  resetCycle()
  showLoop(pool[0])

  // Signal main.js to dismiss the preloader once the still is actually visible.
  const signalReady = () => document.dispatchEvent(new CustomEvent('kh:first-still-loaded'))
  if (stillImg.complete && stillImg.naturalWidth > 0) {
    signalReady()
  } else {
    stillImg.addEventListener('load',  signalReady, { once: true })
    stillImg.addEventListener('error', signalReady, { once: true })
  }

})
