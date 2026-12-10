import { getStore } from '@netlify/blobs'

// ── WATCH LINK PREVIEWS ───────────────────────────────────────────────────────
// Apple Mail, Messages, Slack and others build a link's preview card from tags
// in the page's <head>; they don't run the page's JavaScript. This adds the
// film's title and its preview still (the play-button image from watch-img)
// to /watch/<id> before it's sent, so a pasted link shows a large image card
// instead of "Kevin Haus · kevinhaus.com".
//
// Fetching a preview doesn't load the player script, so it never sends a
// "Watched" notification.

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Same size watch-img makes: 1120 wide, or 960 tall for vertical/square.
function imageSize(w, h) {
  if (!w || !h) return { width: 1120, height: 630 }
  if (w >= h * 1.05) return { width: 1120, height: Math.round(1120 * h / w) }
  return { width: Math.round(960 * w / h), height: 960 }
}

function duration(sec) {
  const s = Math.round(sec || 0)
  return s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''
}

export default async (req, context) => {
  const res = await context.next()
  const url = new URL(req.url)
  const id = url.pathname.match(/^\/watch\/([a-z0-9]{6,32})\/?$/)?.[1]
  if (!id || res.status !== 200 || !(res.headers.get('content-type') || '').includes('text/html')) return res

  let link
  try {
    link = await getStore({ name: 'watch', consistency: 'strong' }).get(id, { type: 'json' })
  } catch (err) {
    console.error('watch-meta: blobs error', err)
    return res
  }
  if (!link) return res

  const { width, height } = imageSize(link.width, link.height)
  const image = `${url.origin}/watch-img/${id}.jpg?v=${link.posterTime || 0}`
  const pageUrl = `${url.origin}/watch/${id}`
  const title = `${link.title} — Kevin Haus`
  const description = [link.audio ? 'Kevin Haus' : 'A film by Kevin Haus', duration(link.duration)].filter(Boolean).join(' · ')

  const tags = `<title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:type" content="${link.audio ? 'music.song' : 'video.other'}">
  <meta property="og:site_name" content="Kevin Haus">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(pageUrl)}">
  <meta property="og:image" content="${esc(image)}">
  <meta property="og:image:secure_url" content="${esc(image)}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="${width}">
  <meta property="og:image:height" content="${height}">
  <meta property="og:image:alt" content="${esc(link.audio ? `Listen to ${link.title}` : `Still from ${link.title}`)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${esc(image)}">`

  const html = (await res.text()).replace(/<title>[^<]*<\/title>/, tags)
  const headers = new Headers(res.headers)
  headers.delete('content-length')
  headers.set('cache-control', 'public, max-age=0, must-revalidate')
  return new Response(html, { status: 200, headers })
}

export const config = { path: '/watch/*' }
