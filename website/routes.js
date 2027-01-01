import { universities } from './universities.js'

export function route(path, schools = universities) {
  if (path === '/') return { asset: '/index.html' }
  if (path === '/index.html') return { redirect: '/' }
  const slug = path.split('/')[1]
  const school = schools.find(s => s.slug === slug)
  if (!school) return null
  const { map, detail } = school
  if (path === map + '/' || path === map + '/index.html') return { redirect: map }
  if (path === map) return { asset: map + '/index.html' }
  if (detail && path === detail.slice(0, -5)) return { asset: detail }
  return { asset: path }
}
