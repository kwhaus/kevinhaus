// ── IMPORTS ───────────────────────────────────────────────────────────────────
import '../scss/styles.scss'
import * as bootstrap from 'bootstrap'
import config from './site.config.js'

// ── THEME ─────────────────────────────────────────────────────────────────────
function getTheme() {
  return localStorage.getItem('kh-theme') || config.defaultTheme
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-bs-theme', theme)
  localStorage.setItem('kh-theme', theme)

  // Swap logo images: light mode → black logo, dark mode → white logo
  document.querySelectorAll('[data-logo-light]').forEach(img => {
    img.src = theme === 'dark'
      ? img.dataset.logoDark
      : img.dataset.logoLight
  })
}

function toggleTheme() {
  const current = getTheme()
  applyTheme(current === 'dark' ? 'light' : 'dark')
}

// ── NAV ACTIVE STATE ──────────────────────────────────────────────────────────
function setActiveNav() {
  const path = window.location.pathname
  document.querySelectorAll('.kh-nav-link').forEach(link => {
    const href = link.getAttribute('href') || ''
    if (link.dataset.section) {
      link.classList.toggle('active', path.startsWith('/' + link.dataset.section))
      return
    }
    const isHome = (href === '/index.html' || href === '/') && (path === '/' || path.endsWith('index.html'))
    const isMatch = !isHome && href !== '/' && href !== '/index.html' && path.includes(href.replace('.html', ''))
    link.classList.toggle('active', isHome || isMatch)
  })
}

// ── INIT ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Apply saved or default theme immediately
  applyTheme(getTheme())

  // Dismiss preloader once page is ready.
  // On the home page, wait for the first still image to load before dismissing
  // so the wordmark and image are visible together. On other pages, a short
  // delay is enough since there's no async image fetch to wait for.
  const preloader = document.getElementById('khPreloader')
  if (preloader) {
    const dismiss = () => {
      preloader.classList.add('kh-preloader--hidden')
      preloader.addEventListener('transitionend', () => preloader.remove(), { once: true })
    }

    const isHome = document.body.dataset.page === 'home'
    if (isHome) {
      // home.js fires this event once the first still has loaded
      document.addEventListener('kh:first-still-loaded', dismiss, { once: true })
      // Hard cap: dismiss after 4s regardless, so a slow connection never
      // leaves the preloader up forever
      setTimeout(dismiss, 4000)
    } else if (document.body.dataset.preloader === 'player') {
      // Watch and showreel pages: watch.js fires this once the player knows
      // the video's real shape, so it never appears at the wrong size first.
      // Capped at 3s so a slow connection never leaves the logo up.
      if (document.documentElement.dataset.playerReady) dismiss()
      else document.addEventListener('kh:player-ready', dismiss, { once: true })
      setTimeout(dismiss, 3000)
    } else {
      setTimeout(dismiss, 300)
    }
  }

  // Theme toggle button
  document.querySelectorAll('.kh-theme-toggle').forEach(btn => {
    btn.addEventListener('click', toggleTheme)
  })

  // Active nav
  setActiveNav()

  // Bootstrap offcanvas — close on nav link click
  document.querySelectorAll('.kh-nav-link').forEach(link => {
    link.addEventListener('click', () => {
      const offcanvasEl = document.getElementById('khOffcanvas')
      if (offcanvasEl) {
        const instance = bootstrap.Offcanvas.getInstance(offcanvasEl)
        if (instance) instance.hide()
      }
    })
  })
})

// ── EXPORTS ───────────────────────────────────────────────────────────────────
export { applyTheme, getTheme, toggleTheme }
