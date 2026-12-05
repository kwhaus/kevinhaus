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
    prepareLoop(index + 1)
    preload(pool[(index + 1) % pool.length].src)
    preload(pool[(index - 1 + pool.length) % pool.length].src)
  }

  // ── MOTION LOOP ────────────────────────────────────────────────────────────
  // Two <video> players take turns: while one plays, the other loads the next
  // loop, so it can cut straight in with no still showing first. The still is
  // still underneath: it shows only if a loop isn't ready in time (slow
  // connection) or can't play at all.
  const players = []
  let activePlayer = null

  if (loopVideo && motionOk) {
    const second = loopVideo.cloneNode()
    second.removeAttribute('id')
    loopVideo.after(second)
    players.push(loopVideo, second)
    players.forEach(p => {
      p.hidden = false
      p.addEventListener('playing', () => { if (p === activePlayer) onPlaying(p) })
      p.addEventListener('error', () => {
        p.classList.remove('is-playing')
        if (p === activePlayer) hideOthers(null)
        delete p.dataset.loop
      })
    })
  }

  function onPlaying(p) {
    reveal(p)
    // Give a loop at least one full play before moving on, even if it's
    // longer than the usual still hold time.
    if (p.needsTiming && isFinite(p.duration)) {
      p.needsTiming = false
      const elapsed = Date.now() - slotStart
      scheduleNext(Math.max(config.stillHoldTime - elapsed, p.duration * 1000))
    }
  }

  // Put `player` on screen and take the others off, in one paint.
  function reveal(player) {
    clearTimeout(revealTimer)
    player.classList.add('is-playing')
    hideOthers(player)
  }

  function hideOthers(keep) {
    players.forEach(p => {
      if (p === keep) return
      p.classList.remove('is-playing')
      p.pause()
    })
  }

  let revealTimer = null

  function loadInto(player, src) {
    if (player.dataset.loop === src) return
    player.dataset.loop = src
    player.src = src
    player.load()
  }

  // Start downloading the loop for the item after `index`, in whichever
  // player isn't on screen.
  function prepareLoop(index) {
    if (!players.length) return
    const next = pool[index % pool.length]
    if (!next.loop) return
    if (players.some(p => p.dataset.loop === next.loop)) return
    const idle = players.find(p => p !== activePlayer)
    loadInto(idle, next.loop)
    // iOS only buffers after a play() call; muted inline video may do that.
    const t = idle.play()
    if (t && t.then) t.then(() => {
      if (idle === activePlayer) return
      idle.pause()
      try { idle.currentTime = 0 } catch {}
    }).catch(() => {})
  }

  function showLoop(item) {
    if (!players.length) return
    let player = null
    if (item.loop) {
      player = players.find(p => p.dataset.loop === item.loop)
        || players.find(p => p !== activePlayer)
      loadInto(player, item.loop)
    }
    activePlayer = player
    clearTimeout(revealTimer)
    if (!player) { hideOthers(null); return }
    player.needsTiming = true
    // Keep the previous loop on screen until this one is actually playing, so
    // the still never flashes in between. If it isn't ready shortly (slow
    // connection), fall back to showing the still.
    revealTimer = setTimeout(() => hideOthers(player), 600)
    // Already running (it was warming up off screen) → no 'playing' event
    // will come, so reveal it now.
    if (!player.paused && player.readyState >= 3) {
      try { player.currentTime = 0 } catch {}
      onPlaying(player)
      return
    }
    const t = player.play()
    if (t && t.catch) t.catch(() => hideOthers(player))   // autoplay refused → the still stays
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
  prepareLoop(1)

  // Signal main.js to dismiss the preloader once the first image is actually
  // visible: the hero's loop if it has one (so the page doesn't open on the
  // still and then jump to the video), otherwise the still. main.js gives up
  // waiting after 4s either way.
  let signalled = false
  const signalReady = () => {
    if (signalled) return
    signalled = true
    document.dispatchEvent(new CustomEvent('kh:first-still-loaded'))
  }
  const stillReady = () => stillImg.complete && stillImg.naturalWidth > 0

  if (activePlayer) {
    activePlayer.addEventListener('playing', signalReady, { once: true })
    activePlayer.addEventListener('error', () => {
      if (stillReady()) signalReady()
      else stillImg.addEventListener('load', signalReady, { once: true })
    }, { once: true })
    stillImg.addEventListener('error', signalReady, { once: true })
  } else if (stillReady()) {
    signalReady()
  } else {
    stillImg.addEventListener('load',  signalReady, { once: true })
    stillImg.addEventListener('error', signalReady, { once: true })
  }

})
