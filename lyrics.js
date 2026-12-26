// Finds synced lyrics for what's playing. Kugou KRC first (every word timed), LRCLIB as the fallback (lines timed,
// words estimated). Both must match the track's length, so a live or radio edit never gets the studio timing.
// Results are cached on disk, so a song you've played before shows its lyrics instantly, even offline.
const zlib = require('zlib')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const UA = { 'User-Agent': 'mondegreen/0.2 (desktop lyrics overlay)' }
const KRC_KEY = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105]
const norm = s => (s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '')
const same = (a, b) => { a = norm(a); b = norm(b); return !!a && !!b && (a.includes(b) || b.includes(a)) }
const near = (ms, dur, tol) => !dur || Math.abs(ms - dur) <= tol
const get = (url, as = 'json') => fetch(url, { headers: UA, signal: AbortSignal.timeout(7000) })
  .then(r => r.ok ? r[as]() : Promise.reject(new Error(`${r.status} ${url}`)))

// Spotify titles are clean. Browsers and YouTube give "Artist - Song (Official Video)" with a channel as artist.
function clean({ app = '', title = '', artist = '', dur = 0 }) {
  let a = artist.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim(), t = title
  const yt = !/spotify/i.test(app) && t.match(/^(.+?)\s+[-–—|]\s+(.+)$/)
  if (yt) { a = yt[1].trim(); t = yt[2].trim() }
  t = t.replace(/\s*[([][^)\]]*\b(official|lyrics?|audio|video|visuali[sz]er|music video|mv|hd|4k)\b[^)\]]*[)\]]/gi, '').trim()
  const bare = t.replace(/\s+-\s+.*$/, '').replace(/\s*[([].*?[)\]]/g, '').trim() || t
  const first = a.split(/\s*(?:,|&|\bfeat\.?\s|\bft\.?\s|\bx\s|\bwith\s)\s*/i)[0].trim() || a
  return { title: t, bare, artist: a, first, dur }
}

const CREDIT = /[：]|作词|作曲|编曲|制作|混音|和声|监制|录音|母带|^(written|composed|produced|lyrics) by\b/i
const RUN = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}]/u // written without spaces between the words
const syl = w => RUN.test(w) ? w.length : Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length)
const cut = new Intl.Segmenter(undefined, { granularity: 'word' })
/** A line's words as [word, space after it?]. Punctuation stays with the word before it. */
const split = text => text.split(' ').filter(Boolean).flatMap(w => {
  if (!RUN.test(w)) return [[w, true]]
  const out = []
  for (const s of cut.segment(w)) if (s.isWordLike || !out.length) out.push([s.segment, false]); else out[out.length - 1][0] += s.segment
  out[out.length - 1][1] = true
  return out
})

/** Who wrote and produced it, from the credit lines some songs open with. */
function credits(text) {
  const out = {}
  for (const row of text.split(/\r?\n/)) {
    const m = row.replace(/^\[[^\]]*\]/, '').replace(/<[^>]*>/g, '').match(/^\s*(lyrics by|written by|composed by|produced by|作词|作曲|制作人|词|曲)\s*[:：]\s*(.+)$/i)
    if (!m) continue
    const role = /produced|制作/i.test(m[1]) ? 'produced' : 'written'
    for (const n of m[2].split(/\s*[\/、,;]\s*/)) if (n && n.length < 40) (out[role] ??= new Set()).add(n.trim())
  }
  return Object.keys(out).length ? Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v].slice(0, 6)])) : null
}

// Kugou KRC: base64, 4-byte header, XOR key, zlib. Lines are [start,dur] then <offset,dur,0>syllable.
function parseKrc(text, c = {}) {
  const lines = []
  for (const row of text.split(/\r?\n/)) {
    const m = row.match(/^\[(\d+),(\d+)\](.*)$/)
    if (!m) continue
    const t0 = +m[1], words = []
    for (const [, off, d, s] of m[3].matchAll(/<(\d+),(\d+),\d+>([^<]*)/g)) {
      if (!s) continue
      const w = { t: t0 + +off, d: +d, w: s.trim(), sp: /\s$/.test(s) }
      // syllables of one word come without spaces between them: glue them back into the word
      const prev = words[words.length - 1]
      if (prev && !prev.sp && w.w && !/^\s/.test(s) && !(RUN.test(prev.w) && RUN.test(w.w))) { prev.w += w.w; prev.d = w.t + w.d - prev.t; prev.sp = w.sp }
      else if (w.w) words.push(w)
    }
    const line = words.map(w => w.w + (w.sp ? ' ' : '')).join('').trim()
    const titleCard = lines.length < 2 && norm(line).includes(norm(c.bare)) && norm(line).includes(norm(c.first))
    if (!line || CREDIT.test(line) || titleCard) continue
    lines.push({ t: t0, d: +m[2], text: line, words })
  }
  return lines
}

const stamp = (m, s) => (+m * 60 + +s) * 1000
// LRC with optional per-word <mm:ss.xx> tags. Without tags, words are spread over the line by syllables.
function parseLrc(lrc) {
  const rows = []
  for (const row of lrc.split(/\r?\n/)) {
    const body = row.replace(/\[[^\]]*\]/g, '')
    for (const [, m, s] of row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)) rows.push({ t: stamp(m, s), body })
  }
  rows.sort((a, b) => a.t - b.t)
  return rows.map((r, i) => {
    const end = rows[i + 1]?.t ?? r.t + 5000
    const text = r.body.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
    const tagged = [...r.body.matchAll(/<(\d+):(\d+(?:\.\d+)?)>\s*([^<]*)/g)].filter(x => x[3].trim())
    let words
    if (tagged.length) {
      words = tagged.map((x, j) => ({ t: stamp(x[1], x[2]), w: x[3].trim(), sp: true }))
      words.forEach((w, j) => { w.d = (words[j + 1]?.t ?? Math.min(end, w.t + 900)) - w.t })
    } else {
      const ws = split(text), n = ws.reduce((a, [w]) => a + syl(w), 0) || 1
      const span = Math.max(400, Math.min(end - r.t - 150, n * 260 + 250))
      let k = 0
      words = ws.map(([w, sp]) => { const o = { t: r.t + span * k / n, d: span * syl(w) / n, w, sp }; k += syl(w); return o })
    }
    return { t: r.t, d: end - r.t, text, words }
  })
}

async function kugou(c) {
  const kw = encodeURIComponent(`${c.first} - ${c.bare}`)
  const r = await get(`https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=${kw}&duration=${Math.round(c.dur)}`)
  const hit = (r.candidates || []).find(x => near(x.duration, c.dur, 3000) && same(x.song, c.bare))
  if (!hit) return null
  const d = await get(`https://lyrics.kugou.com/download?ver=1&client=pc&id=${hit.id}&accesskey=${hit.accesskey}&fmt=krc&charset=utf8`)
  if (!d.content) return null
  const raw = Buffer.from(d.content, 'base64').subarray(4)
  for (let i = 0; i < raw.length; i++) raw[i] ^= KRC_KEY[i % 16]
  const text = zlib.inflateSync(raw).toString('utf8'), lines = parseKrc(text, c)
  return lines.length > 3 ? { source: 'Kugou', kind: 'word', lines, credits: credits(text) } : null
}

async function lrclib(c) {
  const e = encodeURIComponent
  for (const q of [`track_name=${e(c.bare)}&artist_name=${e(c.first)}`, `q=${e(`${c.bare} ${c.first}`)}`]) {
    const off = x => Math.abs(x.duration * 1000 - c.dur)
    const all = await get(`https://lrclib.net/api/search?${q}`)
    if (all.some(x => x.instrumental && near(x.duration * 1000, c.dur, 3000) && same(x.trackName, c.bare))) return { instrumental: true }
    const hits = all
      .filter(x => x.syncedLyrics && near(x.duration * 1000, c.dur, 4000) && same(x.trackName, c.bare))
      .sort((a, b) => off(a) - off(b))
    if (hits.length) {
      const lines = parseLrc(hits[0].syncedLyrics)
      return { source: 'LRCLIB', kind: lines.some(l => l.words.length && /</.test(hits[0].syncedLyrics)) ? 'word' : 'line', lines }
    }
  }
  return null
}

const flat = s => norm(s).replace(/(single|ep|deluxe|edition|version|remaster(ed)?|\d{4})/g, '')
/** Album, year, genre and a big cover from the iTunes Search API (free, no key). Only a match in artist, title and length counts as this song. */
async function about(c, album) {
  const r = await get(`https://itunes.apple.com/search?entity=song&limit=25&term=${encodeURIComponent(`${c.first} ${c.bare}`)}`)
  const fits = (r.results || []).filter(x => same(x.trackName, c.bare) && same(x.artistName, c.first))
  const score = x => (album && flat(x.collectionName) === flat(album) ? 8 : 0) + (near(x.trackTimeMillis, c.dur, 2500) ? 4 : 0) - (/remix|live|karaoke|acoustic/i.test(x.trackName + x.collectionName) && !/remix|live|karaoke|acoustic/i.test(c.title + album) ? 3 : 0)
  const hit = fits.sort((x, y) => score(y) - score(x))[0]
  if (!hit) return null
  const years = fits.filter(x => near(x.trackTimeMillis, c.dur, 2500)).map(x => +x.releaseDate?.slice(0, 4)).filter(Boolean)
  const info = { album: hit.collectionName.replace(/ - (Single|EP)$/, ''), single: / - Single$/.test(hit.collectionName), year: Math.min(...years, +hit.releaseDate?.slice(0, 4) || 9999), genre: hit.primaryGenreName, track: hit.trackNumber, tracks: hit.trackCount, explicit: hit.trackExplicitness === 'explicit' }
  const pic = await get(hit.artworkUrl100.replace('100x100', '1000x1000'), 'arrayBuffer').catch(() => null)
  return { info, art: pic && `data:image/jpeg;base64,${Buffer.from(pic).toString('base64')}` }
}

const settle = p => p.catch(() => null)
const V = 2 // what's kept on disk: 2 added the song's facts, larger covers, and words for scripts without spaces
async function find(track, cacheDir) {
  const c = clean(track)
  const file = cacheDir && path.join(cacheDir, crypto.createHash('sha1').update(`${c.artist}|${c.title}|${Math.round(c.dur / 2000)}`).digest('hex') + '.json')
  const keep = o => { if (file) { fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFile(file, JSON.stringify(o), () => {}) } return o }
  let old = null
  try { old = JSON.parse(fs.readFileSync(file, 'utf8')) } catch {}
  if (old && old.v !== V && old.lyrics?.lines.some(l => RUN.test(l.text))) old = null
  if (old && (old.lyrics || Date.now() - old.at < 6 * 3600e3)) { // misses are looked for again after 6 h
    if (old.v === V) return old
    const a = await settle(about(c, track.album))
    return a ? keep({ ...old, v: V, art: a.art || old.art, info: a.info }) : old
  }
  const [k, l, a] = await Promise.all([settle(kugou(c)), settle(lrclib(c)), settle(about(c, track.album))])
  const got = k || (l?.lines ? l : null)
  return keep({ v: V, lyrics: got, art: a?.art || null, info: { ...a?.info, ...(k?.credits && { credits: k.credits }), ...(!got && l?.instrumental && { instrumental: true }) }, at: Date.now() })
}

module.exports = { find, clean, parseKrc, parseLrc, credits }
