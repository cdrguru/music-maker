// The sheet music on a screen and on paper. score.js draws it. This keeps the drawing in step with the song, its verse and its key.
import { score } from './score.js'
import { lines } from './lessons.js'

// The words are measured to be placed, so the lettering has to be there first.
let ready = false
document.fonts
  .load("700 16px 'Libre Baskerville'")
  .catch(() => {})
  .then(() => (ready = true))

export class Sheet {
  constructor(box) {
    Object.assign(this, { box, key: '', page: null })
  }
  show(song, verse, shift, i) {
    const width = this.box.clientWidth,
      key = `${song.title}|${song.to ?? ''}|${verse}|${shift}|${width}`
    if (!ready || !width) return
    if (key !== this.key) {
      this.key = key
      this.page = score(song, { verse, shift, width })
      this.box.replaceChildren(this.page.el)
      this.box.scrollTop = 0
    }
    this.page.at(i)
  }
}

// On paper every line of music is its own picture, so a page never ends in the middle of one. The other verses follow as words.
export function printSheet(song, verse, shift) {
  document.getElementById('print')?.remove()
  const page = document.createElement('div')
  page.id = 'print'
  const { el } = score(song, { verse, shift, width: 860 }),
    svg = el.querySelector('svg'),
    [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number)
  const rows = [...svg.querySelectorAll('.row')],
    top = rows.map((r) => +r.querySelector('.wash').getAttribute('y') - 6),
    slice = (parts, y, end) => {
      const s = svg.cloneNode(false)
      s.setAttribute('viewBox', `0 ${y} ${w} ${end - y}`)
      s.append(...parts.map((x) => x.cloneNode(true)))
      return s
    }
  page.append(
    el.querySelector('style'),
    slice(
      [...svg.children].filter((x) => !x.matches('.row')),
      0,
      top[0],
    ),
    ...rows.map((r, i) => slice([r], top[i], top[i + 1] ?? h)),
  )
  song.verses.forEach((_, v) => {
    if (v === verse) return
    const p = document.createElement('p')
    p.innerHTML = `<b>Verse ${v + 1}</b><br>`
    p.append(
      ...lines(song, v).flatMap((row) => [
        row.map((x) => x.text).join(' '),
        document.createElement('br'),
      ]),
    )
    page.append(p)
  })
  document.body.append(page)
  window.print()
}
