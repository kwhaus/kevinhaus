// ── DELIVERY EMAIL TEMPLATE ───────────────────────────────────────────────────
// Builds the branded, Gmail-safe emails used by the admin Deliver tab.
// Table layout + inline styles only: Gmail strips <style>, <svg> and scripts.
//
// buildDeliveryEmail({ title, greeting, message, files }) → { html, fragment }
//   download email: one Download button per file
// buildWatchEmail({ ... }) → { html, fragment }
//   watch email: preview image + Watch button linking to /watch/<id>
//
//   html      complete document (for "Download .html")
//   fragment  just the email table (what "Copy for Gmail" puts on the clipboard)
//
// files: [{ label, playbackId, downloadName, width, height, bytes, duration, audio }]
//   audio: true for an audio-only Mux asset (downloads as audio.m4a, not MP4)

const SITE = 'https://kevinhaus.com'
const FONT = "Albertus,'Palatino Linotype','Book Antiqua',Palatino,Georgia,serif"
const C = { bg: '#e6e6e6', text: '#0a0a0a', muted: '#6b6b6b', faint: '#8a8a8a', rule: '#c8c8c8' }

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function formatDuration(sec) {
  const s = Math.round(sec || 0)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

export function formatSize(bytes) {
  if (!bytes) return ''
  const mb = bytes / 1e6
  return mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.max(1, Math.round(mb))} MB`
}

// File-name-safe version of a title for ?download= (keeps it readable).
export function downloadName(title) {
  return String(title || 'video')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .toUpperCase() || 'VIDEO'
}

// "Horizontal 16:9" / "Vertical 9:16" / "Square 1:1" from pixel dimensions.
export function shapeLabel(w, h) {
  if (!w || !h) return 'Video'
  const r = w / h
  const near = (x) => Math.abs(r - x) / x < 0.03
  if (near(1)) return 'Square 1:1'
  if (r > 1) {
    if (near(16 / 9)) return 'Horizontal 16:9'
    if (near(4 / 3)) return 'Horizontal 4:3'
    if (near(2.39) || near(2.4)) return 'Widescreen 2.39:1'
    if (near(1.85)) return 'Widescreen 1.85:1'
    return 'Horizontal'
  }
  if (near(9 / 16)) return 'Vertical 9:16'
  if (near(4 / 5)) return 'Vertical 4:5'
  if (near(3 / 4)) return 'Vertical 3:4'
  return 'Vertical'
}

// ── DOWNLOAD FILES ────────────────────────────────────────────────────────────
// Mux can't make an MP4 of an audio-only asset (it reports it as "skipped").
// Those get Mux's audio-only rendition instead: one .m4a file.
export const fileFor = (audio) =>
  audio ? { name: 'audio.m4a', ext: 'm4a', kind: 'M4A' } : { name: 'highest.mp4', ext: 'mp4', kind: 'MP4' }

// The asset's download file (from the mux function's trimmed asset), or null.
export function downloadOf(a) {
  if (!a) return null
  const want = fileFor(a.audioOnly)
  const files = a.downloads || []
  return files.find(f => f.name === want.name) || files.find(f => f.ext === want.ext) || null
}

export const mp4Url = (playbackId, name, audio = false) =>
  `https://stream.mux.com/${playbackId}/${fileFor(audio).name}?download=${encodeURIComponent(name || (audio ? 'AUDIO' : 'VIDEO'))}`

const shortUrl = (playbackId, audio = false) => `stream.mux.com/${playbackId}/${fileFor(audio).name}`

function button(href, text) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td bgcolor="${C.text}" style="background:${C.text};">
                    <a href="${esc(href)}"
                       style="display:inline-block;padding:15px 36px;font-family:${FONT};font-size:13px;letter-spacing:3px;text-transform:uppercase;color:${C.bg};text-decoration:none;">
                      ${esc(text)}
                    </a>
                  </td>
                </tr>
              </table>`
}

// ── SHARED PIECES ─────────────────────────────────────────────────────────────
// Every email is the same shell (logo header, 560px content column, KH footer);
// only the rows inside the content column change.

function introRows(greeting, intro) {
  const greetingHtml = esc(greeting).replace(/\n/g, '<br>')
  const introHtml = esc(intro).replace(/\n/g, '<br>')
  return `        <tr>
          <td style="font-family:${FONT};font-size:16px;line-height:26px;color:${C.text};padding-bottom:32px;">
            ${greetingHtml}${greetingHtml ? '<br>' : ''}
            ${introHtml}
          </td>
        </tr>`
}

function titleRows(title, subtitle) {
  return `        <tr>
          <td style="font-family:${FONT};font-size:26px;line-height:32px;font-weight:bold;color:${C.text};padding-bottom:6px;">
            ${esc(title)}
          </td>
        </tr>
        <tr>
          <td style="font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};padding-bottom:36px;">
            ${esc(subtitle)}
          </td>
        </tr>`
}

function wrapEmail(title, rows) {
  const fragment = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.bg}" style="background:${C.bg};">

  <!-- HEADER -->
  <tr>
    <td style="border-bottom:1px solid ${C.rule};padding:12px 20px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;margin:0 auto;">
        <tr>
          <td>
            <a href="${SITE}/" style="text-decoration:none;">
              <img src="${SITE}/assets/Logo_small_blk.png" width="65" height="48" alt="Kevin Haus" style="display:block;border:0;width:65px;height:48px;">
            </a>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- CONTENT -->
  <tr>
    <td align="center" style="padding:56px 20px 64px 20px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
${rows}
      </table>
    </td>
  </tr>

  <!-- FOOTER -->
  <tr>
    <td align="center" style="border-top:1px solid ${C.rule};padding:36px 20px 40px 20px;">
      <a href="${SITE}/" style="text-decoration:none;">
        <img src="${SITE}/assets/KH_Square.png" width="51" height="36" alt="KH" style="display:block;border:0;width:51px;height:36px;margin:0 auto 12px auto;">
      </a>
      <a href="mailto:hello@kevinhaus.com" style="font-family:${FONT};font-size:16px;letter-spacing:0.64px;color:${C.text};text-decoration:none;">hello@kevinhaus.com</a>
    </td>
  </tr>

</table>`

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${esc(title)} — Kevin Haus</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};">
${fragment}
</body>
</html>
`
  return { html, fragment }
}

// ── DOWNLOAD EMAIL ────────────────────────────────────────────────────────────
export function buildDeliveryEmail({ title = '', greeting = 'Hi there,', message = '', files = [] }) {
  const multi = files.length > 1
  const durations = files.map(f => Math.round(f.duration || 0))
  const sameLength = durations.every(d => Math.abs(d - durations[0]) <= 1)
  const intro = message || (multi ? 'Your files are ready to download.' : 'Your file is ready to download.')

  let subtitle
  let body
  if (!multi && files.length === 1) {
    const f = files[0]
    subtitle = [fileFor(f.audio).ext, f.width && f.height ? `${f.width}×${f.height}` : '', formatDuration(f.duration), formatSize(f.bytes)]
      .filter(Boolean).join(' · ')
    body = `
        <tr>
          <td style="padding-bottom:40px;">
              ${button(mp4Url(f.playbackId, f.downloadName, f.audio), 'Download')}
          </td>
        </tr>`
  } else {
    const exts = [...new Set(files.map(f => fileFor(f.audio).ext))].join(' + ')
    subtitle = [`${files.length} files`, exts, sameLength && files.length ? formatDuration(files[0].duration) : '']
      .filter(Boolean).join(' · ')
    body = files.map((f, i) => {
      const last = i === files.length - 1
      const specs = [f.width && f.height ? `${f.width}×${f.height}` : '', sameLength ? '' : formatDuration(f.duration), formatSize(f.bytes)]
        .filter(Boolean).join(' · ')
      const shortLabel = (f.label || '').match(/\d+(?:\.\d+)?:\d+/)?.[0] || ''
      return `
        <tr>
          <td style="border-top:1px solid ${C.rule};${last ? `border-bottom:1px solid ${C.rule};` : ''}padding:22px 0 24px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="font-family:${FONT};font-size:16px;line-height:24px;color:${C.text};padding-bottom:2px;">${esc(f.label || `File ${i + 1}`)}</td>
              </tr>
              <tr>
                <td style="font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};padding-bottom:16px;">${esc(specs)}</td>
              </tr>
              <tr>
                <td>
              ${button(mp4Url(f.playbackId, f.downloadName, f.audio), shortLabel ? `Download ${shortLabel}` : 'Download')}
                </td>
              </tr>
            </table>
          </td>
        </tr>`
    }).join('')
  }

  const fallback = multi
    ? `If a button doesn’t work, copy its link into your browser:<br><br>` +
      files.map(f => {
        const tag = (f.label || '').match(/\d+(?:\.\d+)?:\d+/)?.[0] || f.label || ''
        return `${esc(tag)}${tag ? ' — ' : ''}<a href="${esc(mp4Url(f.playbackId, f.downloadName, f.audio))}" style="color:${C.faint};word-break:break-all;">${shortUrl(f.playbackId, f.audio)}</a>`
      }).join('<br><br>')
    : files[0]
      ? `If the button doesn’t work, copy this link into your browser:<br><a href="${esc(mp4Url(files[0].playbackId, files[0].downloadName, files[0].audio))}" style="color:${C.faint};word-break:break-all;">${shortUrl(files[0].playbackId, files[0].audio)}</a>`
      : ''

  const rows = `${introRows(greeting, intro)}
${titleRows(title, subtitle)}
${body}
        <tr>
          <td style="padding-top:28px;font-family:${FONT};font-size:12px;line-height:18px;color:${C.faint};">
            ${fallback}
          </td>
        </tr>`
  return wrapEmail(title, rows)
}

// ── WATCH EMAIL ───────────────────────────────────────────────────────────────
// A preview image (still with a play button, or a short GIF) and a Watch button,
// both linking to the branded watch page. Email apps can't play video inline.
//
// buildWatchEmail({ title, greeting, message, watchUrl, image, duration,
//                   download }) → { html, fragment }
//   image     { src, width, height }   display size in the email (CSS px)
//   download  { url, label } | null    optional small link under the button
//   audio     true for an audio-only track: "Listen" wording, and the image
//             is a dark card from watch-img (there's no video frame to show)

// Display size of the preview image inside the 560px column. Vertical and
// square videos are capped by height so they don't run off the screen.
export function emailImageSize(w, h) {
  if (!w || !h) return { width: 560, height: 315 }
  if (w >= h * 1.05) return { width: 560, height: Math.round(560 * h / w) }
  const height = 480
  return { width: Math.round(height * w / h), height }
}

export const muxStill = (playbackId, time, w, h) => {
  const { width, height } = emailImageSize(w, h)
  const size = width >= height ? `width=${width * 2}` : `height=${height * 2}`
  return `https://image.mux.com/${playbackId}/thumbnail.jpg?time=${Number(time) || 0}&${size}`
}

// Mux GIFs: at most 640px on a side and 10 seconds long.
export const muxGif = (playbackId, start, length, w, h) => {
  const { width, height } = emailImageSize(w, h)
  const s = Math.max(0, Number(start) || 0)
  const e = s + Math.min(10, Math.max(1, Number(length) || 4))
  const size = width >= height ? `width=${Math.min(640, width)}` : `height=${Math.min(640, height)}`
  return `https://image.mux.com/${playbackId}/animated.gif?start=${s}&end=${e}&${size}&fps=15`
}

export function buildWatchEmail({
  title = '', greeting = 'Hi there,', message = '', watchUrl = '', image = null, duration = 0, download = null, audio = false,
}) {
  const intro = message || (audio
    ? 'Here’s the track. Click the image or the button below to listen.'
    : 'Here’s the film. Click the image or the button below to watch.')
  const verb = audio ? 'Listen' : 'Watch'
  const subtitle = formatDuration(duration)
  const shortWatch = watchUrl.replace(/^https?:\/\//, '')

  const imageRow = image ? `
        <tr>
          <td style="padding-bottom:28px;">
            <a href="${esc(watchUrl)}" style="text-decoration:none;">
              <img src="${esc(image.src)}" width="${image.width}" height="${image.height}" alt="&#9654; ${verb} ${esc(title)}"
                   style="display:block;border:0;width:100%;max-width:${image.width}px;height:auto;background:#000000;color:${C.muted};font-family:${FONT};font-size:13px;">
            </a>
          </td>
        </tr>` : ''

  const downloadRow = download ? `
        <tr>
          <td style="padding-top:16px;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};">
            <a href="${esc(download.url)}" style="color:${C.muted};text-decoration:underline;">Download the file</a>${download.label ? ` · ${esc(download.label)}` : ''}
          </td>
        </tr>` : ''

  const rows = `${introRows(greeting, intro)}
${titleRows(title, subtitle)}
${imageRow}
        <tr>
          <td>
              ${button(watchUrl, verb)}
          </td>
        </tr>${downloadRow}
        <tr>
          <td style="padding-top:40px;font-family:${FONT};font-size:12px;line-height:18px;color:${C.faint};">
            If the button doesn’t work, copy this link into your browser:<br><a href="${esc(watchUrl)}" style="color:${C.faint};word-break:break-all;">${esc(shortWatch)}</a>
          </td>
        </tr>`
  return wrapEmail(title, rows)
}
