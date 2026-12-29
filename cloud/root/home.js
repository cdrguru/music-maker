// The short address, and /studio, which goes on to the Studio. A browser that has opened the full link once goes straight to the app. Any other visitor sees a plain page.
let home = null
try {
  home = localStorage.getItem('calliope.home')
} catch {}
if (/^\/c-[0-9a-f]{16}\/(index\.html)?#k=[\w-]+$/.test(home ?? '')) {
  if (/^\/studio\/?$/.test(location.pathname))
    try {
      sessionStorage.setItem('calliope.to', 'studio')
    } catch {}
  location.replace(home)
} else document.getElementById('note').hidden = false
