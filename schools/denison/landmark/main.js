import { viewer, views } from './scene.js'
import { asset } from './assets.js'
import '../home-link.js'

document.querySelector('main').style.backgroundImage = 'url(' + asset('view0.webp') + ')'
const $ = (id) => document.getElementById(id)

const paths = {
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  reset: 'M3 10a9 9 0 1 1 1.5 7M3 4v6h6',
  prev: 'M20 12H4m7-7-7 7 7 7',
  next: 'M4 12h16m-7-7 7 7-7 7',
  full: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  exit: 'M8 4v5H3m18 0h-5V4m0 16v-5h5M3 15h5v5',
  close: 'M6 6l12 12M6 18 18 6',
  about: 'M12 11v6m0-10v.4M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  down: 'm6 9 6 6 6-6',
  daylight:
    'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2.5 2.5m11 11L20 20M20 4l-2.5 2.5m-11 11L4 20',
  sunset: 'M2 17h20M5 21h14M6 14a6 6 0 0 1 12 0M12 2v3M4 6l2 2m12 0 2-2M1 13h2m18 0h2',
  dusk: 'M21 15A9.8 9.8 0 0 1 9 3a9.5 9.5 0 1 0 12 12Z',
}
const icon = (key) => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[key] + '"/></svg>'
for (const name in paths) if ($(name)) $(name).innerHTML = icon(name)
let app,
  index = 0
function select(i) {
  index = (i + views.length) % views.length
  $('counter').innerHTML = '<b>0' + (index + 1) + '</b> <span>/</span> 04 <i></i>' + views[index].name
  thumbs.forEach((el, j) => el.setAttribute('aria-pressed', j === index))
  app?.show(index)
}
const thumbs = views.map(({ name }, i) => {
  const el = document.createElement('button')
  el.className = 'thumb'
  el.style.backgroundImage = 'url(' + asset('view' + i + '.webp') + ')'
  el.title = name
  el.setAttribute('aria-label', name)
  el.onclick = () => select(i)
  $('strip').append(el)
  return el
})
select(0)
$('prev').onclick = () => select(index - 1)
$('next').onclick = () => select(index + 1)
$('reset').onclick = () => select(index)
$('plus').onclick = () => app?.zoom(0.8)
$('minus').onclick = () => app?.zoom(1.25)
const choices = $('choices')
function toggle(open) {
  choices.hidden = !open
  $('time').setAttribute('aria-expanded', open)
}
const options = ['Daylight', 'Golden hour', 'Blue hour'].map((name, i) => {
  const el = document.createElement('button')
  el.innerHTML = icon(['daylight', 'sunset', 'dusk'][i]) + name
  choices.append(el)
  el.onclick = () => {
    $('time').innerHTML = el.innerHTML + icon('down')
    choices.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === el))
    toggle(false)
    app?.light(i)
  }
  return el
})
options[1].click()
$('time').onclick = () => toggle(choices.hidden)
document.addEventListener('click', (e) => {
  if (!e.target.closest('#time,#choices')) toggle(false)
})
const dialog = document.querySelector('dialog')
$('about').onclick = () => dialog.showModal()
$('close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog && !dialog.matches(':hover')) dialog.close()
}
if (!document.fullscreenEnabled) $('full').hidden = true
$('full').onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
document.addEventListener('fullscreenchange', () => {
  const full = !!document.fullscreenElement
  $('full').innerHTML = icon(full ? 'exit' : 'full')
  $('full').setAttribute('aria-label', ($('full').title = full ? 'Exit fullscreen' : 'Enter fullscreen'))
})
document.addEventListener('keydown', (e) => {
  if (!app || dialog.open || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key === 'Escape') toggle(false)
  if (e.key === 'ArrowLeft') select(index - 1)
  if (e.key === 'ArrowRight') select(index + 1)
  if (e.key === '+' || e.key === '=') $('plus').click()
  if (e.key === '-') $('minus').click()
  if (e.key === 'Home') $('reset').click()
})
try {
  app = await viewer(document.querySelector('canvas'), () => $('hint').classList.add('used'))
  document.body.classList.add('ready')
} catch (error) {
  console.error(error)
  $('status').textContent = '3D could not load. Check WebGL 2 support and reload the page.'
}
