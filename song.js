// What the lyrics tell about the song itself: where its chorus is (the lines it comes back to), where nobody sings, and
// which words are backing vocals. The looks use it to open up for the chorus and to breathe in the breaks.
const Song = (() => {
  const norm = s => s.toLowerCase().normalize('NFKD').replace(/\([^)]*\)/g, '').replace(/[^\p{L}\p{N}]+/gu, '')
  const BREAK = 5000

  /** Marks each line (.chorus) and each backing word (.back), and returns the song's parts in order. */
  function read(lines) {
    const all = (lines || []).filter(l => l.text && l.words?.length)
    for (const l of all) { // (backing vocals) are sung behind the lead: the brackets go, the words are marked
      let inside = false
      l.words = l.words.map(w => {
        const open = /^[(（]/.test(w.w), close = /[)）][.,!?]*$/.test(w.w), back = inside || open
        if (open) inside = true
        if (close) inside = false
        return back ? { ...w, w: w.w.replace(/[()（）]/g, '') || w.w, back } : w
      })
      if (l.words.every(w => w.back)) l.words.forEach(w => { delete w.back }) // a whole line in brackets is simply a line
      l.end = l.words.at(-1).t + l.words.at(-1).d
    }
    // the chorus: the run of lines (two or more) that comes back most. Longer runs count more; a line said four times in a row isn't one
    const key = all.map(l => norm(l.text)), n = key.length, runs = new Map()
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (!key[i] || key[i] !== key[j] || (i && key[i - 1] === key[j - 1])) continue // only where a run starts
      let k = 0
      while (j + k < n && i + k < j && key[i + k] && key[i + k] === key[j + k]) k++
      if (k < 2 || new Set(key.slice(i, i + k)).size < 2) continue
      const id = key.slice(i, i + Math.min(k, 8)).join('|'), r = runs.get(id) || { len: Math.min(k, 8), at: new Set() }
      r.at.add(i); r.at.add(j); runs.set(id, r)
    }
    const best = [...runs.values()].sort((a, b) => b.at.size * Math.min(b.len, 6) - a.at.size * Math.min(a.len, 6))[0]
    for (const l of all) delete l.chorus
    if (best) for (const i of best.at) for (let k = 0; k < best.len; k++) if (all[i + k]) all[i + k].chorus = true
    if (all.filter(l => l.chorus).length > n * 0.7) for (const l of all) delete l.chorus // the whole song repeats: nothing stands out
    // a new part of the song begins where the chorus comes or goes, after an empty line, or after a longer wait than usual
    const waits = all.slice(1).map((l, i) => l.t - all[i].end).sort((a, b) => a - b), usual = Math.max(0, waits[waits.length >> 1] || 0); let part = 0, since = 9
    all.forEach((l, i) => {
      const prev = all[i - 1], turn = !prev || !!l.chorus !== !!prev.chorus
      l.fresh = turn || (since > 1 && (l.t - prev.end > Math.max(2400, usual * 2.5) || !lines[lines.indexOf(l) - 1]?.text))
      since = l.fresh ? 1 : since + 1; if (l.fresh) part++; l.part = part
    })
    const parts = []
    all.forEach((l, i) => {
      const prev = all[i - 1], from = prev ? prev.end : 0
      if (l.t - from > BREAK) parts.push({ kind: 'break', t: from, end: l.t })
      const kind = l.chorus ? 'chorus' : 'verse', last = parts.at(-1)
      if (last?.kind === kind) last.end = l.end; else parts.push({ kind, t: l.t, end: l.end })
    })
    return parts
  }
  /** Where the song is in its parts: in the chorus, how near the next one is (0..1 over the last 4 s), and how much of a break is left. */
  function where(parts, p) {
    const i = parts.findIndex(x => p < x.end), x = parts[i], next = parts.slice(Math.max(0, i)).find(y => y.kind === 'chorus' && y.t > p)
    const inside = x && p >= x.t - 60
    return { chorus: inside && x.kind === 'chorus' ? 1 : 0, soon: next ? Math.max(0, 1 - (next.t - p) / 4000) : 0, rest: inside && x.kind === 'break' ? { left: x.end - p, k: (p - x.t) / (x.end - x.t), long: x.end - x.t } : null }
  }
  /** The song's own opening titles, as lines before the first one, when its intro is long enough to read them. */
  function open(lines, { title, artist, album, year, single, credits } = {}) {
    const first = (lines || []).find(l => l.text), names = (list, n) => list.slice(0, n).join(' & ')
    if (!first || !title || first.t < 6500) return lines
    const plain = s => norm(s || ''), out = []; let t = 900
    const say = [title, artist, album && !single && plain(album) !== plain(title) ? `${album}${year && year < 9999 ? ` ${year}` : ''}` : year && year < 9999 ? `${year}` : '',
      credits?.written && plain(names(credits.written, 2)) !== plain(artist) && `written by ${names(credits.written, 2)}`, credits?.produced && `produced by ${names(credits.produced, 2)}`]
    for (const [i, text] of say.entries()) {
      const ws = (text || '').split(/\s+/).filter(Boolean); if (!ws.length) continue
      const step = Math.min(420, 2200 / ws.length), d = ws.length * step; if (t + d + 900 > first.t - 1200) { if (i > 1) continue; break }
      out.push({ t, d: d + 600, text: ws.join(' '), credit: i > 0, title: true, words: ws.map((w, j) => ({ t: t + j * step, d: step * 0.9, w, sp: true })) }); t += d + 1500
    }
    return [...out, ...lines]
  }
  return { read, where, open }
})()
if (typeof module !== 'undefined') module.exports = Song
