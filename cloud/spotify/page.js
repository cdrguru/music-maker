import { Spotify } from './connect.js'
import { ID, SITE } from './setup.js'
const $ = (id) => document.getElementById(id),
  HOME = '/spotify',
  BACK = '/spotify/callback'
const say = (text) => {
  $('said').textContent = text
}
const lock = navigator.locks ? (go) => navigator.locks.request('calliope.spotify', go) : (go) => go()
const spotify = new Spotify({
  id: ID,
  redirect: SITE + BACK,
  store: localStorage,
  fetch: (...a) => fetch(...a),
  lock,
})
let turn = 0
const show = (rows) => {
  $('list').replaceChildren(...rows)
  $('logo').hidden = !rows.length
} // Spotify asks for its logo beside what it finds
function draw() {
  const on = spotify.connected
  $('off').hidden = on
  $('on').hidden = !on
  if (!on) {
    turn++
    show([])
    $('q').value = ''
  }
}
const guard = (go) => async (e) => {
  e?.preventDefault()
  try {
    await go()
  } catch (x) {
    say(x.message)
    if (x.again) draw()
  }
}

$('connect').onclick = guard(async () => {
  say('Opening Spotify.')
  location.assign(await spotify.start())
})
$('disconnect').onclick = guard(() => {
  spotify.disconnect()
  draw()
  say(
    'Disconnected on this browser. To remove Calliope from your Spotify account too, use the Apps page in your Spotify account.',
  )
})
$('form').onsubmit = guard(async () => {
  const mine = ++turn
  say('Looking on Spotify.')
  show([])
  let found
  try {
    found = await spotify.find($('q').value)
  } catch (x) {
    if (mine !== turn) return
    throw x
  }
  if (mine !== turn) return // a newer search, or a disconnect, came first
  show(
    found.map(({ title, by, url }) => {
      const li = document.createElement('li'),
        a = Object.assign(document.createElement('a'), {
          href: url,
          target: '_blank',
          rel: 'noopener noreferrer',
        }),
        b = Object.assign(document.createElement('b'), { textContent: title }),
        s = Object.assign(document.createElement('span'), { textContent: by }),
        go = Object.assign(document.createElement('i'), { textContent: 'Listen on Spotify' })
      a.append(b, s, go)
      li.append(a)
      return li
    }),
  )
  say(
    found.length
      ? `${found.length === 1 ? 'One song' : `${found.length} songs`} from Spotify. Tap one to open it there.`
      : 'Spotify found no songs for that.',
  )
})
addEventListener('storage', draw) // connected or disconnected in another tab

if (location.origin !== SITE)
  location.replace(SITE + HOME) // Spotify only answers to one address
else if (location.pathname.replace(/\/$/, '') === BACK) {
  const answer = location.search
  history.replaceState(null, '', HOME) // The code leaves the address bar before anything else happens.
  say('Finishing with Spotify.')
  await guard(async () => {
    await spotify.finish(answer)
    say('Spotify is connected.')
  })()
  draw()
} else draw()
document.documentElement.dataset.ready = ''
