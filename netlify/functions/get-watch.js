import { getStore } from '@netlify/blobs'

// ── GET WATCH ─────────────────────────────────────────────────────────────────
// Public: what the /watch/<id> page needs to play one video. Internal fields
// (who the link was sent to, Mux asset id) stay server-side.

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
  })

export default async (req) => {
  const id = new URL(req.url).searchParams.get('id') || ''
  if (!/^[a-z0-9]{6,32}$/.test(id)) return json({ error: 'Not found' }, 404)

  try {
    const link = await getStore({ name: 'watch', consistency: 'strong' }).get(id, { type: 'json' })
    if (!link) return json({ error: 'Not found' }, 404)

    return json({
      id: link.id,
      title: link.title,
      playbackId: link.playbackId,
      audio: !!link.audio,
      width: link.width,
      height: link.height,
      duration: link.duration,
      posterTime: link.posterTime,
      download: link.allowDownload ? { name: link.downloadName, bytes: link.mp4Bytes } : null,
    })
  } catch (err) {
    console.error('get-watch error:', err)
    return json({ error: 'Failed to load' }, 500)
  }
}

export const config = { path: '/.netlify/functions/get-watch' }
