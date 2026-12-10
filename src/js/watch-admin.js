import {
  buildWatchEmail, emailImageSize, muxStill, muxGif, downloadName, formatDuration, formatSize, mp4Url,
  fileFor, downloadOf,
} from './delivery-email.js'

// ── ADMIN → DELIVER → WATCH ───────────────────────────────────────────────────
// Make a watch link (kevinhaus.com/watch/<id>) for one Mux video and build the
// email that goes with it: a preview image (still with a play button, or a
// short GIF) and a Watch button. Links are saved in the 'watch' Blobs store via
// /.netlify/functions/save-watch.
//
// Audio-only Mux assets work too: no frame to pick, the email image is a dark
// card with a play button (drawn by watch-img), the page shows an audio
// player, and the optional download is the .m4a file.
//
// initWatch(root, { api, getPassword })
//   api(query, init)  the Deliver tab's /.netlify/functions/mux caller

const POLL_MS = 5000

export function initWatch(root, { api, getPassword }) {
  if (root.dataset.ready) return
  root.dataset.ready = '1'

  const esc = (s = '') =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  const field = 'background:var(--kh-bg-secondary); border-color:var(--kh-border); color:var(--kh-text); font-family:inherit;'
  const label = 'font-size:0.75rem; color:var(--kh-text-muted); letter-spacing:0.08em; text-transform:uppercase; margin-bottom:0.5rem;'
  const h2 = 'font-size:0.8rem; letter-spacing:0.15em; text-transform:uppercase; margin-bottom:1rem; color:var(--kh-text-muted);'
  const btn = 'font-family:inherit; font-size:0.75rem; padding:0.15rem 0.6rem;'
  const muted = 'font-size:0.8rem; color:var(--kh-text-muted);'

  root.innerHTML = `
    <h2 style="${h2}">1 · Video</h2>
    <div style="display:flex; gap:0.5rem; margin-bottom:0.5rem;">
      <input type="search" id="wSearch" class="form-control form-control-sm" placeholder="Search Mux titles" style="${field}">
      <button id="wRefresh" class="btn btn-sm btn-outline-secondary" style="font-family:inherit; white-space:nowrap;">Refresh</button>
    </div>
    <div id="wAssets" style="max-height:280px; overflow-y:auto; border:1px solid var(--kh-border); margin-bottom:2rem;">
      <div style="opacity:0.5; padding:0.75rem; font-size:0.85rem;">Loading videos from Mux…</div>
    </div>

    <div id="wEditor" hidden>
      <div id="wAudioNote" hidden style="margin-bottom:2rem;">
        <h2 style="${h2}">2 · Audio track</h2>
        <div style="font-size:0.85rem;">This is an audio-only track. The watch page shows an audio player, and the email shows a dark card with a play button and a Listen button.</div>
      </div>
      <div id="wImageSection">
      <h2 style="${h2}">2 · Preview image</h2>
      <div class="row g-3" style="margin-bottom:2rem;">
        <div class="col-12 col-md-7">
          <div style="background:#000; aspect-ratio:16/9; position:relative;">
            <mux-player id="wPlayer" stream-type="on-demand" muted style="position:absolute; inset:0; width:100%; height:100%; --media-object-fit:contain;"></mux-player>
          </div>
          <div style="${muted} margin-top:0.4rem;">Scrub to the frame you want, then use the buttons on the right.</div>
        </div>
        <div class="col-12 col-md-5">
          <div style="${label}">Email image</div>
          <div style="display:flex; flex-direction:column; gap:0.35rem; margin-bottom:1rem; font-size:0.85rem;">
            <label style="cursor:pointer;"><input type="radio" name="wImage" value="still" checked> Still frame with play button</label>
            <label style="cursor:pointer;"><input type="radio" name="wImage" value="gif"> Animated GIF (a few seconds)</label>
          </div>

          <div id="wStillOpts">
            <div style="${label}">Frame (seconds)</div>
            <div style="display:flex; gap:0.5rem; align-items:center;">
              <input type="number" id="wPoster" min="0" step="0.1" value="0" class="form-control form-control-sm" style="${field} max-width:7rem;">
              <button id="wUseFrame" class="btn btn-sm btn-outline-secondary" style="${btn}">Use current frame</button>
            </div>
            <div style="${muted} margin-top:0.4rem;">Also the poster on the watch page.</div>
          </div>

          <div id="wGifOpts" hidden>
            <div style="${label}">GIF start (seconds)</div>
            <div style="display:flex; gap:0.5rem; align-items:center; margin-bottom:0.75rem;">
              <input type="number" id="wGifStart" min="0" step="0.1" value="0" class="form-control form-control-sm" style="${field} max-width:7rem;">
              <button id="wUseGifStart" class="btn btn-sm btn-outline-secondary" style="${btn}">Use current time</button>
            </div>
            <div style="${label}">Length (1–10 s)</div>
            <input type="number" id="wGifLength" min="1" max="10" step="1" value="4" class="form-control form-control-sm" style="${field} max-width:7rem;">
            <div style="${muted} margin-top:0.4rem;">GIFs play in Gmail and Apple Mail; Outlook on Windows shows the first frame. Longer GIFs make heavier emails.</div>
            <div style="margin-top:0.75rem;">
              <div style="${label}">Poster frame on the watch page (seconds)</div>
              <div style="display:flex; gap:0.5rem; align-items:center;">
                <input type="number" id="wPoster2" min="0" step="0.1" value="0" class="form-control form-control-sm" style="${field} max-width:7rem;">
                <button id="wUseFrame2" class="btn btn-sm btn-outline-secondary" style="${btn}">Use current frame</button>
              </div>
            </div>
          </div>
        </div>
      </div>
      </div>

      <h2 style="${h2}">3 · Link</h2>
      <div class="row g-2" style="margin-bottom:0.75rem;">
        <div class="col-12 col-md-6">
          <div style="${label}">Title</div>
          <input type="text" id="wTitle" class="form-control form-control-sm" placeholder="Shown on the page and in the email" style="${field}">
        </div>
        <div class="col-12 col-md-6">
          <div style="${label}">Sent to (only you see this)</div>
          <input type="text" id="wRecipient" class="form-control form-control-sm" placeholder="e.g. Jane at Nike — named in view notifications" style="${field}">
        </div>
        <div class="col-12" style="display:flex; gap:1rem; align-items:center; flex-wrap:wrap; font-size:0.85rem;">
          <label style="cursor:pointer;"><input type="checkbox" id="wAllowDl"> Allow download</label>
          <span id="wMp4Status" style="${muted}"></span>
        </div>
        <div class="col-12 col-md-7" id="wDlNameWrap" hidden>
          <div style="${label}">Downloaded file name</div>
          <input type="text" id="wDlName" class="form-control form-control-sm" style="${field}">
        </div>
      </div>
      <div style="display:flex; gap:0.75rem; align-items:center; flex-wrap:wrap; margin-bottom:2rem;">
        <button id="wSave" class="btn btn-outline-secondary" style="font-family:inherit; letter-spacing:0.08em;">Create watch link</button>
        <button id="wNew" class="btn btn-sm btn-link p-0" style="font-family:inherit; color:var(--kh-text-muted); text-decoration:none;" hidden>Start a new link instead</button>
        <span id="wLinkOut" style="font-size:0.85rem;"></span>
      </div>

      <h2 style="${h2}">4 · Email</h2>
      <div class="row g-2" style="margin-bottom:0.75rem;">
        <div class="col-12 col-md-6">
          <div style="${label}">Greeting</div>
          <input type="text" id="wGreeting" class="form-control form-control-sm" value="Hi there," style="${field}">
        </div>
        <div class="col-12">
          <div style="${label}">Message (optional)</div>
          <textarea id="wMessage" rows="2" class="form-control form-control-sm" placeholder="Default: Here’s the film. Click the image or the button below to watch." style="${field}"></textarea>
        </div>
      </div>
      <div style="display:flex; gap:0.75rem; align-items:center; flex-wrap:wrap; margin-bottom:0.75rem;">
        <button id="wCopy" class="btn btn-outline-secondary" style="font-family:inherit; letter-spacing:0.08em;" disabled>Copy for Gmail</button>
        <button id="wDownload" class="btn btn-sm btn-link p-0" style="font-family:inherit; color:var(--kh-text-muted); text-decoration:none;" disabled>Download .html</button>
        <span id="wStatus" style="font-size:0.85rem; color:var(--kh-text-muted);"></span>
      </div>
      <iframe id="wPreview" title="Watch email preview" style="width:100%; height:760px; border:1px solid var(--kh-border); background:#e6e6e6; margin-bottom:2rem;"></iframe>
    </div>

    <h2 style="${h2}">Saved watch links</h2>
    <div id="wLinks" style="border-top:1px solid var(--kh-border);">
      <div style="opacity:0.5; padding:0.75rem 0; font-size:0.85rem;">Loading…</div>
    </div>
  `

  const $ = (id) => document.getElementById(id)
  const assetsEl = $('wAssets'), editor = $('wEditor'), player = $('wPlayer'), preview = $('wPreview')
  const posterIn = $('wPoster'), poster2In = $('wPoster2'), gifStartIn = $('wGifStart'), gifLenIn = $('wGifLength')
  const titleIn = $('wTitle'), recipientIn = $('wRecipient'), allowDlIn = $('wAllowDl'), dlNameIn = $('wDlName')
  const greetIn = $('wGreeting'), msgIn = $('wMessage')
  const saveBtn = $('wSave'), newBtn = $('wNew'), linkOut = $('wLinkOut')
  const copyBtn = $('wCopy'), dlBtn = $('wDownload'), statusEl = $('wStatus'), linksEl = $('wLinks')

  let assets = []
  let loaded = false
  let assetId = null          // selected Mux asset
  let saved = null            // the saved watch link being edited (or null for a new one)
  let dirty = false           // form differs from `saved`
  let current = null          // built email
  let links = []
  let pollTimer = null

  const origin = window.location.origin
  const watchUrl = (id) => `${origin}/watch/${id}`
  const byId = (id) => assets.find(a => a.id === id)
  const asset = () => byId(assetId)
  const mp4Of = downloadOf
  const isAudio = () => { const a = asset(); return a ? !!a.audioOnly : !!saved?.audio }
  const kind = () => fileFor(isAudio()).kind     // "MP4" or "M4A"
  // Audio-only assets have no frames for Mux to make thumbnails from.
  const thumb = (audio, playbackId, time) => audio
    ? '<div aria-hidden="true" style="width:64px; aspect-ratio:16/9; background:#000; color:#fff; display:flex; align-items:center; justify-content:center; flex-shrink:0; font-size:1rem;">♪</div>'
    : `<img src="https://image.mux.com/${esc(playbackId)}/thumbnail.webp?time=${time || 0}&width=120" alt="" loading="lazy" style="width:64px; aspect-ratio:16/9; object-fit:cover; background:#000; flex-shrink:0;">`
  const imageMode = () => root.querySelector('input[name="wImage"]:checked').value

  // ── SAVE-WATCH API ──────────────────────────────────────────────────────────
  async function watchApi(query = '', init = {}) {
    const res = await fetch(`/.netlify/functions/save-watch${query}`, {
      ...init,
      headers: { 'X-Admin-Password': getPassword(), 'Content-Type': 'application/json', ...(init.headers || {}) },
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`)
    return body
  }

  async function loadLinks() {
    try {
      links = (await watchApi()).links
    } catch (err) {
      linksEl.innerHTML = `<div style="padding:0.75rem 0; font-size:0.85rem; color:var(--kh-accent);">${esc(err.message)}</div>`
      return
    }
    renderLinks()
  }

  async function loadAssets() {
    assetsEl.innerHTML = '<div style="opacity:0.5; padding:0.75rem; font-size:0.85rem;">Loading videos from Mux…</div>'
    try {
      assets = (await api('action=list')).assets
      loaded = true
      renderAssets(); renderMp4(); schedulePoll()
    } catch (err) {
      assetsEl.innerHTML = `<div style="padding:0.75rem; font-size:0.85rem; color:var(--kh-accent);">${esc(err.message)}</div>`
    }
  }

  function upsert(a) {
    const i = assets.findIndex(x => x.id === a.id)
    if (i === -1) assets.unshift(a); else assets[i] = a
  }

  function schedulePoll() {
    clearTimeout(pollTimer)
    const a = asset()
    if (!a || !a.downloads.some(f => f.status === 'preparing')) return
    pollTimer = setTimeout(async () => {
      try { upsert((await api(`action=asset&id=${a.id}`)).asset) } catch { /* next round */ }
      renderMp4(); renderEmail(); schedulePoll()
    }, POLL_MS)
  }

  // ── FORM ⇄ LINK ─────────────────────────────────────────────────────────────
  function formData() {
    const a = asset()
    const f = mp4Of(a)
    const audio = isAudio()
    const gif = !audio && imageMode() === 'gif'
    return {
      id: saved?.id,
      audio,
      assetId: a?.id || saved?.assetId || '',
      playbackId: a?.publicPlaybackId || saved?.playbackId || '',
      title: titleIn.value.trim(),
      recipient: recipientIn.value.trim(),
      width: a?.width || saved?.width || null,
      height: a?.height || saved?.height || null,
      duration: a?.duration || saved?.duration || 0,
      posterTime: Number((gif ? poster2In : posterIn).value) || 0,
      image: gif ? 'gif' : 'still',
      gifStart: Number(gifStartIn.value) || 0,
      gifLength: Math.min(10, Math.max(1, Number(gifLenIn.value) || 4)),
      allowDownload: allowDlIn.checked,
      downloadName: downloadName(dlNameIn.value || a?.title || titleIn.value || (audio ? 'AUDIO' : 'VIDEO')),
      mp4Bytes: f?.status === 'ready' ? f.bytes : saved?.mp4Bytes || null,
    }
  }

  function fillForm(link, a) {
    titleIn.value = link?.title ?? (a?.title || '').toUpperCase()
    recipientIn.value = link?.recipient ?? ''
    const t = link?.posterTime ?? 0
    posterIn.value = poster2In.value = t
    gifStartIn.value = link?.gifStart ?? 0
    gifLenIn.value = link?.gifLength ?? 4
    root.querySelector(`input[name="wImage"][value="${link?.image === 'gif' ? 'gif' : 'still'}"]`).checked = true
    allowDlIn.checked = !!link?.allowDownload
    dlNameIn.value = link?.downloadName ?? downloadName(a?.title)
  }

  function selectAsset(id, link = null) {
    assetId = id
    saved = link
    dirty = false
    const a = asset()
    fillForm(link, a)
    editor.hidden = false
    $('wImageSection').hidden = isAudio()
    $('wAudioNote').hidden = !isAudio()
    const pid = a?.publicPlaybackId || link?.playbackId
    customElements.whenDefined('mux-player').then(() => {
      player.setAttribute('start-time', String(link?.posterTime || 0))
      if (player.getAttribute('playback-id') !== pid) player.setAttribute('playback-id', pid)
      else player.currentTime = link?.posterTime || 0
    })
    renderAssets(); renderOpts(); renderMp4(); renderLinkOut(); renderEmail(); schedulePoll()
  }

  function markDirty() {
    if (saved) dirty = true
    renderLinkOut(); renderEmail()
  }

  // ── RENDER ──────────────────────────────────────────────────────────────────
  function renderAssets() {
    if (!loaded) return
    const q = $('wSearch').value.trim().toLowerCase()
    const list = assets.filter(a => a.publicPlaybackId && (!q || (a.title || a.id).toLowerCase().includes(q)))
    if (!list.length) {
      assetsEl.innerHTML = `<div style="opacity:0.5; padding:0.75rem; font-size:0.85rem;">${assets.length ? 'No matches.' : 'No videos in this Mux environment.'}</div>`
      return
    }
    assetsEl.innerHTML = list.map(a => {
      const on = a.id === assetId
      const meta = [a.audioOnly ? 'Audio only' : '', a.width && a.height ? `${a.width}×${a.height}` : '', formatDuration(a.duration),
        a.createdAt ? new Date(a.createdAt).toLocaleDateString() : ''].filter(Boolean).join(' · ')
      return `
        <label style="display:flex; align-items:center; gap:0.75rem; padding:0.55rem 0.75rem; border-bottom:1px solid var(--kh-border); cursor:pointer; margin:0; ${on ? 'background:var(--kh-bg-secondary);' : ''}">
          <input type="radio" name="wAsset" value="${a.id}" ${on ? 'checked' : ''}>
          ${thumb(a.audioOnly, a.publicPlaybackId, 3)}
          <div style="flex:1; min-width:0;">
            <div style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(a.title || '(untitled)')}</div>
            <div style="font-size:0.75rem; color:var(--kh-text-muted);">${esc(meta)}</div>
          </div>
        </label>`
    }).join('')
  }

  function renderOpts() {
    const gif = imageMode() === 'gif'
    $('wStillOpts').hidden = gif
    $('wGifOpts').hidden = !gif
  }

  function renderMp4() {
    const el = $('wMp4Status')
    $('wDlNameWrap').hidden = !allowDlIn.checked
    if (!allowDlIn.checked) { el.innerHTML = ''; return }
    const a = asset()
    const k = kind()
    if (!a) { el.textContent = saved?.mp4Bytes ? `${k} · ${formatSize(saved.mp4Bytes)}` : ''; return }
    const f = mp4Of(a)
    if (a._creating && !f) el.textContent = `Requesting ${k}…`
    else if (!f) el.innerHTML = `Needs ${k === 'MP4' ? 'an MP4' : 'an M4A'} first. <button id="wMakeMp4" class="btn btn-sm btn-outline-secondary" style="${btn}">Create ${k}</button>`
    else if (f.status === 'ready') el.textContent = `${k} ready${f.bytes ? ' · ' + formatSize(f.bytes) : ''}`
    else if (f.status === 'preparing') el.textContent = `Making ${k}… (updates automatically)`
    else el.textContent = `${k} ${f.status}`
  }

  function renderLinkOut() {
    saveBtn.textContent = saved ? 'Save changes' : 'Create watch link'
    saveBtn.disabled = saved ? !dirty : false
    newBtn.hidden = !saved
    if (!saved) { linkOut.innerHTML = ''; return }
    const url = watchUrl(saved.id)
    linkOut.innerHTML = `
      <a href="${esc(url)}?preview" target="_blank" rel="noopener" style="color:var(--kh-text);">${esc(url.replace(/^https?:\/\//, ''))}</a>
      <button data-copy-link="${saved.id}" class="btn btn-sm btn-outline-secondary" style="${btn} margin-left:0.5rem;">Copy link</button>
      ${dirty ? '<span style="color:var(--kh-accent); margin-left:0.5rem;">Unsaved changes</span>' : ''}`
  }

  function emailImage(d) {
    const size = emailImageSize(d.width, d.height)
    // Audio: watch-img draws a dark card, so it needs a saved link too.
    if (d.audio) return saved && !dirty ? { src: `${origin}/watch-img/${saved.id}.jpg?v=audio`, ...size } : null
    if (d.image === 'gif') return { src: muxGif(d.playbackId, d.gifStart, d.gifLength, d.width, d.height), ...size }
    // The play button is drawn by the watch-img function, so it needs a saved link.
    if (saved && !dirty) return { src: `${origin}/watch-img/${saved.id}.jpg?v=${saved.posterTime}`, ...size }
    return { src: muxStill(d.playbackId, d.posterTime, d.width, d.height), ...size }
  }

  function renderEmail() {
    const d = formData()
    if (!d.playbackId) { current = null; return }
    const f = mp4Of(asset())
    const download = d.allowDownload && (f?.status === 'ready' || saved?.mp4Bytes)
      ? { url: mp4Url(d.playbackId, d.downloadName, d.audio), label: [fileFor(d.audio).ext, formatSize(d.mp4Bytes)].filter(Boolean).join(' · ') }
      : null
    current = buildWatchEmail({
      title: d.title,
      greeting: greetIn.value,
      message: msgIn.value,
      watchUrl: saved ? watchUrl(saved.id) : `${origin}/watch/…`,
      image: emailImage(d),
      duration: d.duration,
      download,
      audio: d.audio,
    })
    preview.srcdoc = current.html

    const ready = saved && !dirty
    copyBtn.disabled = dlBtn.disabled = !ready
    statusEl.style.color = 'var(--kh-text-muted)'
    statusEl.textContent = !saved
      ? (d.audio
        ? 'Create the watch link first. The email image appears once the link exists.'
        : 'Create the watch link first. The play button is added to the still once the link exists.')
      : dirty ? 'Save changes to update the link and image.' : ''
    if (d.allowDownload && !download) statusEl.textContent += ` Download link appears once the ${kind()} is ready.`
  }

  function renderLinks() {
    if (!links.length) {
      linksEl.innerHTML = `<div style="${muted} padding:0.75rem 0;">No watch links yet.</div>`
      return
    }
    linksEl.innerHTML = links.map(l => `
      <div style="display:flex; align-items:center; gap:0.75rem; padding:0.6rem 0; border-bottom:1px solid var(--kh-border); ${saved?.id === l.id ? 'background:var(--kh-bg-secondary);' : ''}">
        ${thumb(l.audio, l.playbackId, l.posterTime)}
        <div style="flex:1; min-width:0;">
          <div style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(l.title)}${l.recipient ? ` <span style="color:var(--kh-text-muted);">→ ${esc(l.recipient)}</span>` : ''}</div>
          <div style="font-size:0.75rem; color:var(--kh-text-muted);">
            <a href="${esc(watchUrl(l.id))}?preview" target="_blank" rel="noopener" style="color:inherit;">/watch/${esc(l.id)}</a>
            · ${new Date(l.createdAt).toLocaleDateString()}${l.allowDownload ? ' · download on' : ''}${l.audio ? ' · audio' : l.image === 'gif' ? ' · GIF' : ''}
          </div>
        </div>
        <div style="display:flex; gap:0.35rem; flex-shrink:0;">
          <button data-edit="${l.id}" class="btn btn-sm btn-outline-secondary" style="${btn}">Edit / email</button>
          <button data-copy-link="${l.id}" class="btn btn-sm btn-outline-secondary" style="${btn}">Copy link</button>
          <button data-delete="${l.id}" class="btn btn-sm btn-outline-danger" style="${btn}">Delete</button>
        </div>
      </div>`).join('')
  }

  // ── ACTIONS ─────────────────────────────────────────────────────────────────
  async function save() {
    const d = formData()
    if (!d.playbackId) return
    if (!d.title) { titleIn.focus(); return }
    saveBtn.disabled = true
    saveBtn.textContent = 'Saving…'
    try {
      const { link } = await watchApi('', { method: 'POST', body: JSON.stringify(d) })
      saved = link
      dirty = false
      const i = links.findIndex(l => l.id === link.id)
      if (i === -1) links.unshift(link); else links[i] = link
      renderLinks()
    } catch (err) {
      statusEl.style.color = 'var(--kh-accent)'
      statusEl.textContent = err.message
      saveBtn.disabled = false
      renderLinkOut()
      return
    }
    renderLinkOut(); renderEmail()
  }

  async function remove(id) {
    const l = links.find(x => x.id === id)
    if (!confirm(`Delete the watch link for “${l?.title || id}”? Anyone who has it will see “link expired”. This can’t be undone.`)) return
    try {
      await watchApi(`?id=${id}`, { method: 'DELETE' })
    } catch (err) { alert(err.message); return }
    links = links.filter(x => x.id !== id)
    if (saved?.id === id) { saved = null; dirty = false; renderLinkOut(); renderEmail() }
    renderLinks()
  }

  function edit(id) {
    const l = links.find(x => x.id === id)
    if (!l) return
    const a = assets.find(x => x.id === l.assetId) || assets.find(x => x.publicPlaybackId === l.playbackId)
    selectAsset(a?.id || null, l)
    editor.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function copyText(text, el) {
    try { await navigator.clipboard.writeText(text) } catch { prompt('Copy this link:', text); return }
    const was = el.textContent
    el.textContent = 'Copied'
    setTimeout(() => { el.textContent = was }, 1200)
  }

  async function copyForGmail() {
    if (!current || !saved) return
    const plain = [titleIn.value, '', `${isAudio() ? 'Listen' : 'Watch'}: ${watchUrl(saved.id)}`].join('\n')
    try {
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': new Blob([current.fragment], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      })])
    } catch {
      const doc = preview.contentDocument
      const range = doc.createRange()
      range.selectNodeContents(doc.body)
      const sel = doc.getSelection()
      sel.removeAllRanges(); sel.addRange(range)
      doc.execCommand('copy')
      sel.removeAllRanges()
    }
    statusEl.style.color = 'var(--kh-text)'
    statusEl.textContent = 'Copied — paste into a new Gmail message (Cmd+V).'
  }

  function downloadHtml() {
    if (!current) return
    const blob = new Blob([current.html], { type: 'text/html' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `watch-${downloadName(titleIn.value || 'video').toLowerCase()}.html`
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  async function createMp4() {
    const a = asset()
    if (!a) return
    a._creating = true
    renderMp4()
    try {
      upsert((await api('action=mp4', { method: 'POST', body: JSON.stringify({ assetId: a.id }) })).asset)
    } catch (err) {
      $('wMp4Status').textContent = err.message
      return
    }
    renderMp4(); renderEmail(); schedulePoll()
  }

  const setTime = (input) => {
    input.value = Math.round((player.currentTime || 0) * 10) / 10
    if (input === posterIn) poster2In.value = posterIn.value
    if (input === poster2In) posterIn.value = poster2In.value
    markDirty()
  }

  // ── EVENTS ──────────────────────────────────────────────────────────────────
  assetsEl.addEventListener('change', e => {
    if (e.target.name === 'wAsset') selectAsset(e.target.value, null)
  })
  root.addEventListener('click', e => {
    const t = e.target
    if (t.id === 'wMakeMp4') return createMp4()
    if (t.dataset.copyLink) return copyText(watchUrl(t.dataset.copyLink), t)
    if (t.dataset.edit) return edit(t.dataset.edit)
    if (t.dataset.delete) return remove(t.dataset.delete)
  })
  root.querySelectorAll('input[name="wImage"]').forEach(r => r.addEventListener('change', () => { renderOpts(); markDirty() }))
  $('wUseFrame').addEventListener('click', () => setTime(posterIn))
  $('wUseFrame2').addEventListener('click', () => setTime(poster2In))
  $('wUseGifStart').addEventListener('click', () => setTime(gifStartIn))
  posterIn.addEventListener('input', () => { poster2In.value = posterIn.value; player.currentTime = Number(posterIn.value) || 0; markDirty() })
  poster2In.addEventListener('input', () => { posterIn.value = poster2In.value; markDirty() })
  ;[gifStartIn, gifLenIn, titleIn, recipientIn, dlNameIn].forEach(el => el.addEventListener('input', markDirty))
  allowDlIn.addEventListener('change', () => { renderMp4(); markDirty() })
  greetIn.addEventListener('input', renderEmail)
  msgIn.addEventListener('input', renderEmail)
  saveBtn.addEventListener('click', save)
  newBtn.addEventListener('click', () => selectAsset(assetId, null))
  $('wSearch').addEventListener('input', renderAssets)
  $('wRefresh').addEventListener('click', loadAssets)
  copyBtn.addEventListener('click', copyForGmail)
  dlBtn.addEventListener('click', downloadHtml)

  loadAssets()
  loadLinks()
}
