import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { world } from './world.js'
import { createCart, duration, landmarks, routeMesh } from './cart.js'
import { places, icons } from './places.js'
import '../home-link.js'

const $ = (id) => document.getElementById(id)

const V = T.Vector3
const svg = (name) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[name] + '"/></svg>'
document
  .querySelectorAll('[data-icon]')
  .forEach((el) => el.insertAdjacentHTML('afterbegin', svg(el.dataset.icon)))
let timer
function notify(text) {
  $('message').textContent = text
  clearTimeout(timer)
  timer = setTimeout(() => ($('message').textContent = ''), 3800)
}
main().catch((e) => {
  console.error(e)
  $('loading').textContent = 'Campus could not load. Check WebGL 2 support and reload.'
})
async function main() {
  const map = await world(document.querySelector('canvas'), notify)
  const { camera: cam, canvas, data } = map
  const cart = await createCart(map).catch(error => {
    console.warn('Guided tour unavailable', error)
    $('tour').disabled = true
    $('tour').title = 'Guided tour unavailable. The cart model could not load.'
    return null
  })
  let firstPerson = false, rate = 1
  let atHome = true
  const controls = new OrbitControls(cam, canvas)
  controls.minPolarAngle = 0.01
  controls.maxPolarAngle = 1.44
  controls.minDistance = 26
  controls.maxDistance = 4200
  controls.rotateSpeed = 0.53
  controls.zoomSpeed = 1.15
  controls.screenSpacePanning = false
  controls.zoomToCursor = true
  const points = places(data.places)
  const olin = points.find(p => p.id === '386125787')
  // Approach along the south staircase centreline, outside the first rise.
  Object.assign(olin, {arrival: [-312.21, -37.73], lookAt: [-314.83, -61.08]})
  const reduced = matchMedia('(prefers-reduced-motion:reduce)')
  let mode = 'explore',
    selected = null,
    flight = null,
    dirty = true,
    playing = false,
    time = 0,
    angle = 0,
    tilt = 0,
    pressed = new Set(),
    drag = null,
    last = 0
  const center = new V(-96, -9, -96)
  function homePose() {
    const radius = Math.max(1510, 1740 / cam.aspect)
    return center.clone().add(new V(-0.115, 0.802, 0.586).normalize().multiplyScalar(radius))
  }
  function resize() {
    map.resize()
    if (points[0].pin && mode === 'explore') measurePins()
    cam.aspect = innerWidth / innerHeight
    cam.fov = mode === 'walk' ? 68 : 39
    cam.updateProjectionMatrix()
    if (mode === 'tour') sample()
    if (mode === 'explore' && !selected && atHome) {
      flight = null
      controls.target.copy(center)
      cam.position.copy(homePose())
    }
    dirty = true
  }
  resize()
  controls.addEventListener('change', () => (dirty = true))
  controls.addEventListener('start', () => {
    flight = null
    atHome = false
    $('tip').hidden = true
  })
  window.addEventListener('resize', resize)
  function fly(target, eye, snap = false) {
    const now = performance.now()
    flight = {
      start: now,
      from: cam.position.clone(),
      origin: controls.target.clone(),
      eye,
      target,
    }
    if (snap || reduced.matches) {
      controls.target.copy(target)
      cam.position.copy(eye)
      flight = null
      controls.update()
    }
    dirty = true
  }
  function home(snap = false) {
    atHome = true
    clearSelection()
    fly(center, homePose(), snap)
  }
  function advance(t) {
    const { start, from, origin, eye, target } = flight
    const v = T.MathUtils.clamp((t - start) / 1150, 0, 1)
    const u = v * v * (3 - 2 * v)
    controls.target.lerpVectors(origin, target, u)
    cam.position.lerpVectors(from, eye, u)
    cam.position.y += Math.sin(Math.PI * u) * Math.min(175, eye.distanceTo(from) * 0.23)
    if (v === 1) flight = null
    dirty = true
  }
  function clearSelection() {
    if (selected) selected.pin.classList.remove('active')
    selected = null
    $('place').hidden = true
    dirty = true
  }
  function closeSearch() {
    $('results').hidden = true
    $('query').blur()
  }
  function choose(p) {
    closeSearch()
    $('query').value = ''
    if (mode !== 'explore') change('explore')
    clearSelection()
    selected = p
    atHome = false
    p.pin.classList.add('active')
    $('building').textContent = p.name
    $('type').textContent = p.status
    const doors = data.doors.filter((d) => d.id === p.id)
    const wings = points.filter((wing) => wing.parent === p.id)
    if (!doors.length && wings.length)
      for (const wing of wings) doors.push(...data.doors.filter((d) => d.id === wing.id))
    $('doorViews').hidden = !doors.length
    $('doorButtons').replaceChildren()
    for (const d of doors) {
      const b = document.createElement('button')
      const side = d.aspect[0].toUpperCase() + d.aspect.slice(1)
      const bearing = Math.round(Math.atan2(-d.dz, d.dx) * 4 / Math.PI)
      const facing = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'][(bearing + 8) % 8]
      const wing = d.id === p.id ? '' : d.id.replace(/^Curtis | Hall$/g, '') + ' '
      b.textContent = wing + side + ' · ' + facing
      b.setAttribute('aria-label', 'View estimated ' + wing + d.aspect + ' door facing ' + facing)
      b.onclick = () => walk(d)
      $('doorButtons').appendChild(b)
    }
    $('here').hidden = p.id === 'south-house'
    $('chapel').hidden = p.id !== '386124249' || import.meta.env.DEV
    $('place').hidden = false
    $('tip').hidden = true
    const d =
      (p.id === '386124604'
        ? 280
        : p.id === 'grandstand' || p.id === '386126363' || p.parent === '386124604'
          ? 170
          : p.id === '386124249'
            ? 137
            : 106) * Math.max(1, Math.min(1.7, 0.8 / cam.aspect))
    const aim = new V(p.x, (p.h + p.floor) * 0.5 - (p.gate ? 0 : 6), p.z)
    if (p.id === 'east') aim.add(new V(-13, 0, 5))
    if (p.view) aim.y = p.floor + (p.gate || p.parent ? 1.7 : 0)
    if (innerWidth < 760) aim.y -= (p.view ? Math.hypot(...p.view) : d) * 0.046
    const offset =
      p.id === 'college'
        ? new V(0.14, 0.4, 0.55)
        : p.id === 'east'
          ? new V(0.8, 0.52, -0.3)
          : new V(0.47, 0.58, 0.72)
    const delta = p.view
      ? new V(...p.view).multiplyScalar(Math.max(1, 0.91 / cam.aspect))
      : offset.multiplyScalar(d)
    if (p === olin) {
      aim.set(-315, 10.4, -60)
      delta.set(5, 12, 46).multiplyScalar(Math.max(1, 1.05 / cam.aspect))
    }
    fly(aim, aim.clone().add(delta))
  }
  for (const p of points) {
    const node = (p.pin = document.createElement('button'))
    node.className = p.gate ? 'pin gate' : 'pin'
    if (p.parent) node.classList.add('wing')
    node.innerHTML = svg(p.icon)
    const caption = document.createElement('span')
    caption.textContent = p.short
    node.append(caption)
    node.setAttribute('aria-label', p.name)
    node.title = p.name
    node.onclick = () => choose(p)
    $('labels').append(node)
  }
  function measurePins() {
    for (const { pin } of points) {
      pin.hidden = false
      pin.classList.remove('dot', 'symbol')
    }
    for (const p of points) p.width = p.pin.offsetWidth
  }
  measurePins()
  function labels() {
    cam.updateMatrixWorld()
    const distance = cam.position.distanceTo(controls.target)
    const boxes = []
    const phone = innerWidth <= 760
    const compact = phone && distance > 650
    const dots = []
    const sorted = selected ? [selected, ...points.filter((p) => p !== selected)] : points
    for (const p of sorted) {
      const el = p.pin
      if (
        (p.parent && distance > 520 && p !== selected) ||
        (p.split && distance <= 520 && (p !== selected || $('names').checked)) ||
        (!$(p.gate ? 'gates' : 'names').checked && p !== selected)
      ) {
        el.hidden = true
        continue
      }
      // Anchor Piper's pin on the press box, leaving the midfield D visible.
      const pos = (
        p.id === 'piper'
          ? new V(-82.67, -13.35, -93.66)
          : new V(p.x, p.h + 1, p.id === '386124249' ? 17.6 : p.z)
      ).project(cam)
      const x = ((pos.x + 1) * innerWidth) / 2,
        y = ((1 - pos.y) * innerHeight) / 2
      if (Math.abs(pos.z) > 1 || x < 5 || x > innerWidth - 5 || y < 5 || y > innerHeight - 5) {
        el.hidden = true
        continue
      }
      const width = compact && p.gate && p !== selected ? 28 : p.width
      const left = x - width / 2,
        right = left + width
      const height = phone ? 25 : 28
      const fits = (top) =>
        left >= 4 &&
        right <= innerWidth - 4 &&
        top >= (phone ? 120 : 96) &&
        top + height < innerHeight - 64 &&
        !(right > innerWidth - 85 && top + height > innerHeight - 295) &&
        !boxes.some(
          (b) => b.left < right + 5 && b.right > left - 5 && Math.abs(b.top - top) < height + 10,
        )
      let top = y - height - 8
      const below = !fits(top)
      if (below) top = y + 8
      if ((below && !fits(top)) || (compact && !p.gate && p !== selected && p.priority >= 7)) {
        dots.push({ el, x, y })
        continue
      }
      boxes.push({ left, right, top })
      el.classList.remove('dot')
      el.classList.toggle('below', below)
      el.classList.toggle('symbol', width === 28)
      el.hidden = false
      el.style.transform = 'translate(' + Math.round(left) + 'px,' + Math.round(top) + 'px)'
    }
    // Leave a small, named target for crowded roofs. Zoom restores the caption.
    for (const { el, x, y } of dots) {
      el.hidden =
        (compact && distance > 1200) ||
        y < (phone ? 122 : 65) ||
        y > innerHeight - 64 ||
        boxes.some((b) => x > b.left - 6 && x < b.right + 6 && y > b.top - 7 && y < b.top + 35)
      if (el.hidden) continue
      el.classList.add('dot')
      el.classList.remove('symbol', 'below')
      el.style.transform = 'translate(' + Math.round(x - 7) + 'px,' + Math.round(y - 7) + 'px)'
    }
    $('north').style.transform = 'rotate(' + controls.getAzimuthalAngle() + 'rad)'
    const units = (2 * distance * Math.tan((cam.fov * Math.PI) / 360)) / innerHeight
    const value = [1, 2, 5, 10, 20, 50, 100, 200, 500].filter((x) => x < 106 * units).pop() || 1
    $('scale').textContent = value + ' m'
    $('scale').style.width = value / units + 'px'
  }
  let matches = [],
    cursor = 0
  const normalized = (s) =>
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]/g, '')
  function placeButton(icon, name, action) {
    const el = document.createElement('button')
    el.innerHTML = svg(icon)
    el.append(name)
    el.onclick = action
    return el
  }
  function results() {
    const q = normalized($('query').value)
    matches = points.filter((p) => normalized(p.terms).includes(q))
    matches.sort(
      (a, b) =>
        Number(normalized(b.name).startsWith(q)) - Number(normalized(a.name).startsWith(q)) ||
        a.name.localeCompare(b.name),
    )
    $('list').replaceChildren()
    $('results').hidden = false
    $('matches').textContent =
      matches.length === 0
        ? 'No places found'
        : matches.length + ' ' + (matches.length === 1 ? 'place' : 'places')
    cursor = 0
    for (const p of matches) $('list').append(placeButton(p.icon, p.name, () => choose(p)))
    $('list').firstElementChild?.classList.add('active')
    $('list').scrollTop = 0
  }
  $('query').onfocus = results
  $('query').oninput = results
  $('query').onkeydown = (e) => {
    if (e.key === 'Enter' && matches[cursor]) choose(matches[cursor])
    if (['ArrowDown', 'ArrowUp'].includes(e.key) && matches.length) {
      e.preventDefault()
      const children = $('list').children
      children[cursor].classList.remove('active')
      cursor = (cursor + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length
      children[cursor].classList.add('active')
      children[cursor].scrollIntoView({ block: 'nearest' })
    }
  }
  $('directory').onclick = () => {
    if (!$('results').hidden) closeSearch()
    else $('query').focus()
  }
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.search')) closeSearch()
    if (!e.target.closest('#itinerary,#stops')) closeStops()
    if (!e.target.closest('#layers,#layer')) $('layers').hidden = true
  })
  let route
  function trace() {
    if (!route) {
      route = routeMesh()
      map.add(route)
    }
    route.visible = $('route').checked && mode === 'explore'
    dirty = true
  }
  $('route').onchange = trace
  $('layer').onclick = () => ($('layers').hidden = !$('layers').hidden)
  $('names').onchange = $('gates').onchange = () => (dirty = true)
  $('quality').onchange = (e) => map.setQuality(e.target.value)
  $('trees').onchange = () => map.trees($('trees').checked)
  $('dismiss').onclick = clearSelection
  $('about').onclick = () => document.querySelector('dialog').showModal()
  $('close').onclick = () => document.querySelector('dialog').close()
  if (!document.fullscreenEnabled) $('full').hidden = true
  $('full').onclick = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()
  $('home').onclick = () => home()
  $('north').onclick = () => {
    const v = cam.position.clone().sub(controls.target)
    fly(controls.target.clone(), controls.target.clone().add(new V(0, v.y, Math.hypot(v.x, v.z))))
  }
  function zoom(f) {
    atHome = false
    flight = null
    cam.position.sub(controls.target).multiplyScalar(f).add(controls.target)
    dirty = true
  }
  $('plus').onclick = () => zoom(0.72)
  $('minus').onclick = () => zoom(1.4)
  let lastMap = null
  function change(next) {
    if (next === mode) return
    if (mode === 'explore') lastMap = { eye: cam.position.clone(), target: controls.target.clone() }
    playing = false
    clearSelection()
    pressed.clear()
    stopPad()
    drag = null
    flight = null
    mode = document.body.dataset.mode = next
    if (cart) cart.rig.visible = mode === 'tour'
    if (mode !== 'tour') {
      showTones(false)
      closeStops()
    }
    controls.enabled = mode === 'explore'
    for (const b of document.querySelectorAll('nav button'))
      b.setAttribute('aria-pressed', b.id === mode)
    $('tip').hidden = true
    if (route) trace()
    resize()
    if (mode === 'explore') fly(lastMap.target, lastMap.eye, true)
  }
  function turn() {
    cam.rotation.order = 'YXZ'
    cam.rotation.set(tilt, angle, 0, 'YXZ')
    dirty = true
  }
  function walk(door) {
    if (mode === 'walk') return
    const start = mode === 'tour'
      ? map.safe(cart.rig.position.x, cart.rig.position.z)
      : null
    if (mode === 'tour' && !start) return notify('Choose a clear spot on the ground to start walking.')
    const p = selected
    if (door) {
      const distance = door.view
      const eye = map.safe(door.x + distance * door.dx, door.z + distance * door.dz)
      if (!eye) return notify('This door view is obstructed.')
      change('walk')
      cam.position.copy(eye)
      angle = Math.atan2(door.dx, door.dz)
      tilt = Math.atan2(door.floor + 1.32 - eye.y, distance)
      turn()
      return
    }
    const aim = p ? new V(p.x, p.floor, p.z) : controls.target.clone()
    let eye = start
    if (p?.arrival) eye = map.safe(...p.arrival)
    if (!eye && (p || cam.position.distanceTo(aim) < 640)) {
      const min = p ? (p.id === '386124604' ? 96 : p.id === '386124249' ? 49 : 32) : 0
      for (let r = min; r < min + 72 && !eye; r += 3)
        for (let i = 0; i < 16 && !eye; i++) {
          const a = ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 8
          eye = map.safe(aim.x + Math.sin(a) * r, aim.z + Math.cos(a) * r)
        }
    }
    change('walk')
    if (eye) {
      if (start) {
        const e = new T.Euler().setFromQuaternion(cam.quaternion, 'YXZ')
        angle = e.y
        tilt = e.x
      } else {
        const [x, z] = p?.lookAt ?? [aim.x, aim.z]
        angle = Math.atan2(eye.x - x, eye.z - z)
        tilt =
          p?.id === 'descent'
            ? -0.35
            : ['college', 'burg'].includes(p?.id)
              ? 0.135
              : p?.gate
                ? 0.04
                : p?.view
                  ? 0.02
                  : p
                    ? 0.18
                    : 0
      }
      cam.position.copy(eye)
    } else {
      cam.position.fromArray(data.walkStart)
      angle = -Math.PI / 2
      tilt = 0.04
      notify('Starting on Chapel Walk')
    }
    turn()
  }
  $('walk').onclick = () => walk()
  $('here').onclick = () => walk()
  $('explore').onclick = () => (mode === 'explore' ? home() : change('explore'))
  $('exitwalk').onclick = $('leave').onclick = () => change('explore')
  function play(value) {
    last = performance.now()
    playing = value
    $('play').innerHTML = svg(value ? 'pause' : 'play')
    $('play').setAttribute('aria-label', value ? 'Pause' : 'Play')
  }
  function clock(t) {
    return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
  }
  const itinerary = $('itinerary'), stops = $('stops')
  let current = -1
  $('stopCount').textContent = landmarks.length + ' tour stops'
  const options = landmarks.map(([label, at]) => {
    const place = points.find(p => p.name === label || p.short === label)
    const button = placeButton(place?.icon ?? 'hall', label, () => {
      closeStops(true)
      jump(at)
    })
    const stamp = document.createElement('time')
    stamp.textContent = clock(at)
    button.append(stamp)
    $('stopList').append(button)
    return button
  })
  function closeStops(restore = false) {
    if (stops.hidden) return
    stops.hidden = true
    itinerary.setAttribute('aria-expanded', 'false')
    if (restore) itinerary.focus({ preventScroll: true })
  }
  function focusStop(index) {
    options[index].focus({ preventScroll: true })
    options[index].scrollIntoView({ block: 'nearest' })
  }
  function openStops() {
    showTones(false)
    closeSearch()
    stops.hidden = false
    itinerary.setAttribute('aria-expanded', 'true')
    focusStop(current)
  }
  itinerary.onclick = () => {
    if (!stops.hidden) return closeStops(true)
    openStops()
  }
  stops.onkeydown = e => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const i = options.indexOf(document.activeElement)
    focusStop((i + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
  }
  stops.onfocusout = e => {
    if (e.relatedTarget && !stops.contains(e.relatedTarget) && e.relatedTarget !== itinerary)
      closeStops()
  }
  $('seek').max = duration
  function sample() {
    cart.sample(time)
    const stop = landmarks.findLastIndex(([, at]) => time >= at)
    if (stop !== current) {
      options[current]?.removeAttribute('aria-current')
      current = stop
      options[current].setAttribute('aria-current', 'location')
      itinerary.querySelector('strong').textContent = landmarks[current][0]
      itinerary.dataset.index = current
    }
    $('elapsed').textContent = clock(time) + ' / ' + clock(duration)
    $('seek').value = time
    dirty = true
  }
  function jump(t) {
    time = t
    cart.reset()
    sample()
    last = performance.now()
  }
  function cameraView(driver) {
    firstPerson = driver
    cart.view(driver)
    $('first').setAttribute('aria-pressed', driver)
    $('third').setAttribute('aria-pressed', !driver)
    sample()
  }
  $('first').onclick = () => cameraView(true)
  $('third').onclick = () => cameraView(false)
  $('speed').onclick = () => {
    rate = rate === 1 ? 2 : rate === 2 ? 4 : 1
    $('speed').textContent = rate + '×'
  }
  function showTones(show) {
    $('tones').hidden = !show
    $('avatar').setAttribute('aria-expanded', show)
  }
  $('avatar').onclick = () => showTones($('tones').hidden)
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#tones,#avatar')) showTones(false)
  })
  const tones = [...$('tones').querySelectorAll('button')]
  for (const button of tones) button.onclick = () => {
    cart.tone(button.style.getPropertyValue('--tone').trim())
    for (const b of tones) b.setAttribute('aria-pressed', b === button)
    dirty = true
  }
  if (cart) tones.find(b => b.getAttribute('aria-pressed') === 'true').click()
  $('tour').onclick = () => {
    if (!cart) return
    if (mode === 'tour') return $('play').click()
    time = 0
    cart.reset()
    change('tour')
    play(true)
  }
  $('seek').oninput = () => jump(+$('seek').value)
  $('play').onclick = () => {
    if (time >= duration) jump(0)
    play(!playing)
  }
  $('replay').onclick = () => {
    jump(0)
    play(true)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) play(false)
    last = 0
  })
  window.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog').open) return
    if (e.key === 'Escape') {
      if (!stops.hidden) {
        e.preventDefault()
        closeStops(true)
      } else if (!$('tones').hidden) showTones(false)
      else if (!$('results').hidden) closeSearch()
      else if (mode !== 'explore') change('explore')
      else clearSelection()
      return
    }
    if (document.activeElement === $('query') || stops.contains(e.target)) return
    if (mode === 'tour' && e.code === 'KeyV' && !e.repeat) cameraView(!firstPerson)
    if (e.key === '/') {
      e.preventDefault()
      if (mode === 'tour') openStops()
      else $('query').focus()
    }
    if (mode === 'tour' && e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      if (!e.repeat) $('play').click()
    }
    if (mode === 'walk') pressed.add(e.key.toLowerCase())
  })
  window.addEventListener('keyup', (e) => {
    pressed.delete(e.key.toLowerCase())
  })
  const pad = $('pad'),
    stick = new T.Vector2()
  let pointer = null
  function stopPad() {
    pointer = null
    stick.set(0, 0)
    pad.classList.remove('moving')
    pad.style.removeProperty('--dx')
    pad.style.removeProperty('--dy')
  }
  function steer(e) {
    if (e.pointerId !== pointer) return
    const rect = pad.getBoundingClientRect()
    stick.set(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2)
    const range = rect.width * 0.31
    stick.divideScalar(range).clampLength(0, 1)
    if (stick.length() < 0.15) stick.set(0, 0)
    pad.style.setProperty('--dx', stick.x * range + 'px')
    pad.style.setProperty('--dy', stick.y * range + 'px')
  }
  pad.onpointerdown = (e) => {
    if (pointer !== null || e.button !== 0) return
    pointer = e.pointerId
    pad.setPointerCapture(pointer)
    pad.classList.add('moving')
    steer(e)
  }
  pad.onpointermove = steer
  pad.onpointercancel =
    pad.onpointerup =
    pad.onlostpointercapture =
      (e) => {
        if (e.pointerId === pointer) stopPad()
      }
  window.onblur = () => {
    pressed.clear()
    stopPad()
    releaseLook()
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag || (!e.isPrimary && mode !== 'walk')) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, a: angle, b: tilt }
    if (mode !== 'explore') canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.id === e.pointerId && mode === 'tour') {
      cart.pan((drag.x-e.clientX)*.004, (drag.y-e.clientY)*.004)
      drag.x = e.clientX
      drag.y = e.clientY
      sample()
    }
    if (drag?.id === e.pointerId && mode === 'walk') {
      angle = drag.a + (drag.x - e.clientX) * 0.004
      tilt = T.MathUtils.clamp(drag.b + (drag.y - e.clientY) * 0.004, -1.28, 1.28)
      turn()
    }
  })
  canvas.addEventListener('pointerup', (e) => {
    if (drag?.id !== e.pointerId) return
    if (drag && mode === 'explore' && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) {
      const hit = map.pick(
        new T.Vector2((e.clientX * 2) / innerWidth - 1, 1 - (e.clientY * 2) / innerHeight),
      )
      const dist = (p) => Math.hypot(p.x - hit.x, p.z - hit.z)
      const p = hit ? [...points].sort((a, b) => dist(a) - dist(b))[0] : null
      if (p && dist(p) < (p.id === '386124604' ? 70 : 23)) choose(p)
      else clearSelection()
    }
    releaseLook()
  })
  function releaseLook() {
    drag = null
    if (mode === 'tour') cart.release()
  }
  canvas.onpointercancel = (e) => {
    if (drag?.id === e.pointerId) releaseLook()
  }
  function move(dt) {
    const key = (a, b) => Number(pressed.has(a) || pressed.has(b))
    const z = stick.y + key('s', 'arrowdown') - key('w', 'arrowup'),
      x = stick.x + key('d', 'arrowright') - key('a', 'arrowleft')
    if (!x && !z) return
    const delta = new V(x, 0, z)
      .clampLength(0, 1)
      .applyAxisAngle(new V(0, 1, 0), angle)
      .multiplyScalar(dt * (pressed.has('shift') ? 4.6 : 1.74))
    const n = Math.ceil(delta.length() / 0.05)
    if (!n) return
    delta.divideScalar(n)
    for (let i = 0; i < n; i++) if (!map.step(cam.position, delta)) break
    dirty = true
  }
  function frame(t) {
    const dt = last ? Math.max(0, (t - last) / 1000) : 0
    last = t
    if (mode === 'explore') {
      if (flight) advance(t)
      if (dirty) {
        controls.update()
        if (cam.position.y < 32 && cam.position.distanceTo(controls.target) < 300) {
          const h = map.safe(cam.position.x, cam.position.z)
          if (h && cam.position.y < h.y) {
            cam.position.y = h.y
            controls.update()
          }
        }
      }
    } else if (mode === 'tour') {
      const turning = cart.recenter(dt)
      if (playing) time = Math.min(duration, time + Math.min(dt, .15) * rate)
      if (turning || playing) sample()
      if (playing && time === duration) play(false)
    } else if (mode === 'walk') move(Math.min(0.1, dt))
    if (dirty || map.dirty()) {
      if (mode === 'explore') labels()
      map.render(mode !== 'explore')
      dirty = false
    }
    requestAnimationFrame(frame)
  }
  $('explore').setAttribute('aria-pressed', 'true')
  home(true)
  frame(performance.now())
  $('loading').hidden = true
  document.body.classList.add('ready')
  if (!cart) notify('Guided tour unavailable. You can still explore and walk.')
}
