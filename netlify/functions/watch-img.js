import { getStore } from '@netlify/blobs'
import jpeg from 'jpeg-js'

// ── WATCH IMAGE ───────────────────────────────────────────────────────────────
// GET /watch-img/<id>.jpg → the watch link's Mux still with a play button drawn
// on top, for the email preview. Baked into the pixels because Gmail strips the
// CSS an overlay would need. Pure JS (jpeg-js), so no native build step.
//
// The email adds ?v=<poster time> so a changed frame gets a fresh cache entry.
//
// Audio-only links have no frame to use, so they get a near-black card with
// faint waveform bars behind the same play button.

const SCALE = 2 // retina: the email shows it at half this size

function displaySize(w, h) {
  if (!w || !h) return { width: 560, height: 315 }
  if (w >= h * 1.05) return { width: 560, height: Math.round(560 * h / w) }
  return { width: Math.round(480 * w / h), height: 480 }
}

// Translucent dark disc, thin white ring, white triangle. 4×4 supersampling
// per pixel for smooth edges.
function drawPlayButton({ data, width, height }) {
  const cx = width / 2
  const cy = height / 2
  const R = Math.round(Math.min(90, Math.max(36, Math.min(width, height) * 0.11)))
  const ring = Math.max(2, R * 0.045)
  // Triangle, nudged right so it looks optically centred.
  const ax = cx - R * 0.28, ay = cy - R * 0.4
  const bx = cx - R * 0.28, by = cy + R * 0.4
  const tx = cx + R * 0.44, ty = cy
  const side = (px, py, x1, y1, x2, y2) => (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1)
  const inTri = (px, py) => {
    const s1 = side(px, py, ax, ay, bx, by)
    const s2 = side(px, py, bx, by, tx, ty)
    const s3 = side(px, py, tx, ty, ax, ay)
    return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)
  }

  const N = 4
  const x0 = Math.max(0, Math.floor(cx - R - 2)), x1 = Math.min(width - 1, Math.ceil(cx + R + 2))
  const y0 = Math.max(0, Math.floor(cy - R - 2)), y1 = Math.min(height - 1, Math.ceil(cy + R + 2))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let disc = 0, white = 0
      for (let sy = 0; sy < N; sy++) {
        for (let sx = 0; sx < N; sx++) {
          const px = x + (sx + 0.5) / N, py = y + (sy + 0.5) / N
          const d = Math.hypot(px - cx, py - cy)
          if (d > R) continue
          disc++
          if (d >= R - ring || inTri(px, py)) white++
        }
      }
      if (!disc) continue
      const darken = (disc / (N * N)) * 0.42
      const a = (white / (N * N)) * 0.95
      const i = (y * width + x) * 4
      for (let c = 0; c < 3; c++) {
        const v = data[i + c] * (1 - darken)
        data[i + c] = Math.round(v * (1 - a) + 255 * a)
      }
    }
  }
}

// Near-black card with a row of soft grey bars, like a waveform. The bar
// heights come from a fixed pattern so the same link always looks the same.
function audioCard(width, height) {
  const data = new Uint8Array(width * height * 4)
  for (let i = 0; i < data.length; i += 4) { data[i] = data[i + 1] = data[i + 2] = 14; data[i + 3] = 255 }
  const bars = 56
  const gap = width / bars
  const barW = Math.max(2, Math.round(gap * 0.38))
  const cy = height / 2
  for (let b = 0; b < bars; b++) {
    const t = b / (bars - 1)
    const shape = Math.sin(t * Math.PI) * (0.55 + 0.45 * Math.abs(Math.sin(b * 1.7) * Math.cos(b * 0.6)))
    const half = Math.max(2, Math.round(height * 0.32 * shape))
    const x0 = Math.round(b * gap + (gap - barW) / 2)
    for (let y = Math.round(cy - half); y < Math.round(cy + half); y++) {
      for (let x = x0; x < x0 + barW && x < width; x++) {
        const i = (y * width + x) * 4
        data[i] = data[i + 1] = data[i + 2] = 58
      }
    }
  }
  return { data, width, height }
}

export default async (req, context) => {
  const file = context.params?.file || new URL(req.url).pathname.split('/').pop()
  const id = (file || '').replace(/\.jpe?g$/, '')
  if (!/^[a-z0-9]{6,32}$/.test(id)) return new Response('Not found', { status: 404 })

  try {
    const link = await getStore({ name: 'watch', consistency: 'strong' }).get(id, { type: 'json' })
    if (!link) return new Response('Not found', { status: 404 })

    const { width, height } = displaySize(link.width, link.height)
    if (link.audio) {
      const card = audioCard(width * SCALE, height * SCALE)
      drawPlayButton(card)
      return jpegResponse(jpeg.encode(card, 88).data)
    }
    const size = width >= height ? `width=${width * SCALE}` : `height=${height * SCALE}`
    const src = `https://image.mux.com/${link.playbackId}/thumbnail.jpg?time=${link.posterTime || 0}&${size}`
    const res = await fetch(src)
    if (!res.ok) return new Response('Thumbnail unavailable', { status: 502 })

    const img = jpeg.decode(Buffer.from(await res.arrayBuffer()), { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 256 })
    drawPlayButton(img)
    return jpegResponse(jpeg.encode(img, 86).data)
  } catch (err) {
    console.error('watch-img error:', err)
    return new Response('Failed', { status: 500 })
  }
}

const jpegResponse = (bytes) => new Response(bytes, {
  status: 200,
  headers: {
    'Content-Type': 'image/jpeg',
    'Cache-Control': 'public, max-age=86400',
    'Netlify-CDN-Cache-Control': 'public, max-age=31536000, durable',
    'Netlify-Vary': 'query=v',
  },
})

export const config = { path: '/watch-img/:file' }
