const home = document.querySelector('.site-home')
if (home && (location.protocol === 'file:' || !location.pathname.startsWith('/denison'))) {
  home.href = 'https://seemyuniversity.space/'
}
