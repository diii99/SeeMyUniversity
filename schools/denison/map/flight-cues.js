// A cue owns both its title and markers. Rebuild atomically on a seek or frame change.
export function drawCues(cues, frame) {
  const layer = document.getElementById('flight-cues')
  const scale = Math.max(innerWidth, .95 * innerHeight) / 640
  const next = document.createDocumentFragment()
  const boxes = []
  const compact = innerWidth < 760
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
  const make = (parent, cls, x, y) => {
    const el = document.createElement('div')
    el.className = cls
    if (x != null) el.style.transform = 'translate(' + x + 'px,' + y + 'px)'
    parent.append(el)
    return el
  }
  for (const cue of cues) {
    if (frame < cue.start || frame >= cue.end) continue
    const group = make(next, 'film-pair')
    const i = frame - cue.start
    group.style.opacity = Math.min(1, (i + 1) / 7, (cue.end - frame) / 7)
    if (!cue.offset) {
      const card = make(group, 'film-card')
      make(card, 'film-area').textContent = cue.area
      card.append(cue.name)
    }
    for (const points of cue.points) {
      const [u,v] = points[i]
      const x = clamp(innerWidth / 2 + u * scale, 6, innerWidth - 6)
      const y = clamp(innerHeight / 2 + v * scale, 6, innerHeight - 6)
      make(group, 'film-dot', x, y)
      if (!cue.offset) continue
      const [dx,dy] = cue.offset
      const w = Math.min(innerWidth - 12, cue.name.length * (compact ? 6.6 : 8) + 18)
      const cx = clamp(x + dx * scale, w/2 + 6, innerWidth - w/2 - 6)
      const top = compact ? 116 : 92
      const bottom = Math.max(top, innerHeight - (compact ? 148 : 104))
      const preferred = clamp(y + dy * scale, top, bottom)
      let cy = preferred
      for (let k = 0; k < 15; k++) {
        const test = preferred + (k%2 ? -1 : 1) * Math.ceil(k/2) * 29
        if (test < top || test > bottom || (Math.abs(test-y)<18 && Math.abs(cx-x)<w/2+5)) continue
        if (!boxes.some(b => Math.abs(b.x-cx)<(w+b.w)/2+3 && Math.abs(b.y-test)<27)) {
          cy = test
          break
        }
      }
      boxes.push({x:cx, y:cy, w})
      const line = make(group, 'film-line', x, y)
      line.style.width = Math.hypot(cx-x,cy-y)+'px'
      line.style.transform += ' rotate('+Math.atan2(cy-y,cx-x)+'rad)'
      const label = make(group, 'film-label', cx, cy)
      label.textContent = cue.name
    }
  }
  layer.replaceChildren(next)
}
