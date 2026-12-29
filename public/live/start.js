// What the online copy starts with: the live voice, and a note in this browser of its own private link, so the short address can bring her straight back.
import '../parlor/js/live-start.js'
try {
  if (/^#k=[\w-]+$/.test(location.hash))
    localStorage.setItem('calliope.home', location.pathname + location.hash)
} catch {}
// Someone who came by way of /studio goes there as soon as the curtain has opened, once.
try {
  if (sessionStorage.getItem('calliope.to') === 'studio') {
    sessionStorage.removeItem('calliope.to')
    const wait = setInterval(() => {
      if (document.getElementById('cover')?.hidden && !document.getElementById('sing').hidden) {
        clearInterval(wait)
        document.getElementById('s-studio').click()
      }
    }, 100)
  }
} catch {}
