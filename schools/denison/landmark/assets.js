const files = JSON.parse(document.querySelector('#embedded')?.textContent || '{}')

export function asset(name) {
  return files[name] ?? './' + name
}
