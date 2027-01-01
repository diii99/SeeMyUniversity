import { existsSync, readFileSync } from 'node:fs'

const site = new URL('../../website/public/SeeMyUniversity-Charcoal-Stone.svg', import.meta.url)
const school = new URL('./map/denison-wordmark.png', import.meta.url)

function imageUrl(file, type) {
  return `data:image/${type};base64,${readFileSync(file).toString('base64')}`
}

export const branding = {
  name: 'denison-branding',
  transformIndexHtml(html) {
    const logo = existsSync(site) && imageUrl(site, 'svg+xml')
    const home = logo
      ? `<a class="site-home" href="/"><img src="${logo}" alt="See My University"></a>`
      : ''
    const mark = process.env.DENISON_WORDMARK === '1'
      ? `<img src="${imageUrl(school, 'png')}" alt="Denison">`
      : 'Denison'
    return {
      html: html.replace('<!-- viewer-brand -->', home + `<span class="school-mark">${mark}</span>`),
      tags: logo ? [{
        tag: 'link',
        attrs: { rel: 'icon', type: 'image/svg+xml', sizes: 'any', href: logo },
        injectTo: 'head',
      }] : [],
    }
  },
}
