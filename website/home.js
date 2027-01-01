import { universities } from './universities.js'
import previews from 'virtual:school-previews'

const icons = {
  search: 'M20 20l-5-5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.6M3 12h.6M3 19h.6',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  pin: 'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  cube: 'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  close: 'M6 6l12 12M6 18 18 6',
  reset: 'M4 5v6h6M4 11a8 8 0 1 1 2.1 7',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  sunset: 'M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 3v3M4 7l2 2m12 0 2-2',
  moon: 'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
}
const $ = (selector) => document.querySelector(selector)
function decorate(root) {
  for (const el of root.querySelectorAll('[data-icon]'))
    el.insertAdjacentHTML(
      'afterbegin',
      '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
        icons[el.dataset.icon] +
        '"/></svg>',
    )
}
decorate(document)
decorate($('#listing').content)

const field = $('.search input')
const results = $('#results')
const viewer = $('#viewer')
const explore = $('#explore')
const exploreToggle = $('#explore summary')
const destinations = $('#destinations')
function addDestination(href, image, kind, title) {
  const card = $('#destination').content.firstElementChild.cloneNode(true)
  card.href = href
  card.querySelector('img').src = image
  card.querySelector('small').textContent = kind
  card.querySelector('strong').textContent = title
  destinations.append(card)
}
for (const school of universities) {
  const license = document.createElement('a')
  license.href = school.map + '/licenses.txt'
  license.textContent = universities.length === 1 ? 'Map licenses' : school.name + ' licenses'
  $('#map-licenses').append(license)
  addDestination(school.map, school.mapPoster || school.poster, 'Campus map', school.name)
  if (school.detail && school.landmark)
    addDestination(school.detail, school.landmarkPoster || school.poster, 'Landmark', school.landmark)
}
let closeOnLeave = false
let closeTimer
explore.addEventListener('pointerenter', (event) => {
  if (event.pointerType !== 'mouse') return
  clearTimeout(closeTimer)
  if (!explore.open) {
    closeOnLeave = true
    explore.open = true
  }
})
explore.addEventListener('pointerleave', (event) => {
  if (event.pointerType !== 'mouse' || !closeOnLeave) return
  closeTimer = setTimeout(() => {
    if (closeOnLeave && !destinations.contains(document.activeElement)) explore.open = false
  }, 200)
})
exploreToggle.addEventListener('click', (event) => {
  closeOnLeave = event.pointerType === 'mouse'
  if (!closeOnLeave) return
  event.preventDefault()
  explore.open = true
})
function dismissExplore(event) {
  if (explore.open && !explore.contains(event.target)) explore.open = false
}
document.addEventListener('click', dismissExplore)
document.addEventListener('focusin', dismissExplore)
destinations.addEventListener('click', (event) => {
  if (event.target.closest('a')) explore.open = false
})

function listing(school) {
  const row = $('#listing').content.firstElementChild.cloneNode(true)
  const find = (selector) => row.querySelector(selector)
  find('img').src = school.poster
  find('.name').textContent = school.name
  find('.name').href = find('.open').href = school.map
  find('.open').ariaLabel = 'Open map of ' + school.name
  find('.place span').textContent = school.location
  find('.preview').hidden = !school.preview
  find('.preview').onclick = () => showPreview(school)
  return { row, school }
}

const entries = universities.map(listing)
results.append(...entries.map(({ row }) => row))
function filter() {
  const terms = field.value.toLowerCase().trim().split(/\s+/)
  let count = 0
  for (const { row, school } of entries) {
    const text = [school.name, school.location, school.slug].join(' ').toLowerCase()
    row.hidden = !terms.every((term) => text.includes(term))
    if (!row.hidden) count++
  }
  $('#count').textContent = count
  $('#empty').hidden = count > 0
}
field.value = new URLSearchParams(location.search).get('school') || ''
filter()
field.oninput = filter
field.onkeydown = (event) => {
  if (event.key === 'Enter') $('#results li:not([hidden]) .name')?.click()
}
$('#empty button').onclick = () => {
  field.value = ''
  filter()
  field.focus()
}
for (const view of ['grid', 'list']) {
  $('#' + view).onclick = () => {
    results.classList.toggle('grid', view === 'grid')
    $('#grid').ariaPressed = String(view === 'grid')
    $('#list').ariaPressed = String(view === 'list')
  }
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && explore.open) {
    explore.open = false
    exploreToggle.focus()
  }
  if (!$('dialog[open]') && e.key === '/' && !e.ctrlKey && !e.metaKey && e.target !== field) {
    e.preventDefault()
    field.select()
  }
})
$('#about').onclick = () => $('#project').showModal()
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close()
  dialog.onclick = (e) => {
    if (e.target === dialog && !dialog.matches(':hover')) dialog.close()
  }
}

let current
viewer.onclose = () => {
  current?.dispose()
  current = undefined
  $('#stage').replaceChildren()
}
async function showPreview(school) {
  const poster = new Image()
  poster.src = school.poster
  poster.alt = school.landmark
  const canvas = document.createElement('canvas')
  canvas.tabIndex = 0
  canvas.ariaLabel = 'Rotate the model by dragging or using the arrow keys'
  $('#stage').replaceChildren(poster, canvas)
  $('#landmark').textContent = school.landmark
  $('#campus').textContent = school.name
  $('#landmark').href = $('#detail').href = school.detail
  $('#controls').hidden = true
  viewer.showModal()
  try {
    const { miniature } = await previews[school.slug]()
    if (!canvas.isConnected) return
    const model = await miniature(canvas)
    if (!canvas.isConnected) return model.dispose()
    current = model
    $('#lighting input').checked = true
    model.light(0)
    $('#controls').hidden = false
    poster.remove()
  } catch (error) {
    canvas.remove()
    console.warn('Showing the still preview.', error)
  }
}
$('#lighting').onchange = (e) => current.light(Number(e.target.value))
$('#reset').onclick = () => current.reset()
