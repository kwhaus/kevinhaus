import { getStore } from '@netlify/blobs'
import { randomBytes, timingSafeEqual } from 'crypto'

// ── SAVE WATCH (admin only) ───────────────────────────────────────────────────
// Watch links: kevinhaus.com/watch/<id> plays one Mux video on a branded page.
// Links are unlisted, not password-protected: anyone with the URL can watch,
// and the random id is what keeps them private. Delete one to revoke it.
//
//   GET                  → every watch link, newest first
//   POST   {…}           → create (no id) or update (id) a watch link
//   DELETE ?id=ID        → remove a watch link
//
// Public reads go through get-watch.js, which returns only the viewer fields.

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })

function passwordOk(supplied, expected) {
  if (!expected) return false
  const a = Buffer.from(supplied || '')
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

// 10 characters from a-z0-9: about 3.6 × 10^15 possible ids, so links can't be guessed.
function newId() {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
  return [...randomBytes(10)].map(b => abc[b % abc.length]).join('')
}

const ID_RE = /^[a-z0-9]{6,32}$/
const MUX_ID_RE = /^[A-Za-z0-9]+$/
const num = (v, min, max, fallback) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max)

export default async (req) => {
  if (!passwordOk(req.headers.get('X-Admin-Password'), process.env.ADMIN_PASSWORD)) {
    return json({ error: 'Unauthorized' }, 401)
  }

  // Strong consistency: the id check below reads the new key before it exists,
  // and an eventually-consistent edge can then keep answering "not found" for
  // up to a minute, so a link opened right after it's made would say expired.
  const store = getStore({ name: 'watch', consistency: 'strong' })
  const url = new URL(req.url)

  try {
    if (req.method === 'GET') {
      const { blobs } = await store.list()
      const links = (await Promise.all(blobs.map(b => store.get(b.key, { type: 'json' }))))
        .filter(Boolean)
        .sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)))
      return json({ links })
    }

    if (req.method === 'POST') {
      const b = await req.json().catch(() => null)
      if (!b || !MUX_ID_RE.test(b.playbackId || '')) return json({ error: 'A video with a public playback ID is required.' }, 400)
      if (b.assetId && !MUX_ID_RE.test(b.assetId)) return json({ error: 'Bad asset id' }, 400)

      let existing = null
      let id = b.id
      if (id) {
        if (!ID_RE.test(id)) return json({ error: 'Bad id' }, 400)
        existing = await store.get(id, { type: 'json' })
        if (!existing) return json({ error: 'Watch link not found' }, 404)
      } else {
        do { id = newId() } while (await store.get(id))
      }

      const duration = num(b.duration, 0, 86400, 0)
      const link = {
        id,
        assetId: b.assetId || '',
        playbackId: b.playbackId,
        audio: !!b.audio,          // audio-only track: audio player, .m4a download
        title: str(b.title) || 'Untitled',
        recipient: str(b.recipient),
        width: num(b.width, 0, 10000, 0) || null,
        height: num(b.height, 0, 10000, 0) || null,
        duration,
        posterTime: num(b.posterTime, 0, duration || 86400, 0),
        image: b.image === 'gif' && !b.audio ? 'gif' : 'still',
        gifStart: num(b.gifStart, 0, duration || 86400, 0),
        gifLength: num(b.gifLength, 1, 10, 4),
        allowDownload: !!b.allowDownload,
        downloadName: str(b.downloadName, 120).replace(/[^A-Za-z0-9._-]+/g, '-') || (b.audio ? 'AUDIO' : 'VIDEO'),
        mp4Bytes: num(b.mp4Bytes, 0, 1e12, 0) || null,
        createdAt: existing?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      await store.setJSON(id, link)
      return json({ link })
    }

    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id')
      if (!ID_RE.test(id || '')) return json({ error: 'Bad id' }, 400)
      await store.delete(id)
      return json({ ok: true })
    }

    return json({ error: 'Method not allowed' }, 405)
  } catch (err) {
    console.error('save-watch error:', err)
    return json({ error: 'Operation failed' }, 500)
  }
}

export const config = { path: '/.netlify/functions/save-watch' }
