import test from 'node:test'
import assert from 'node:assert/strict'
import { write, cardBody, cardFile, fileName, CHOICES } from '../../public/parlor/js/giftmaker.js'

const every = (f) => {
  for (const occasion of CHOICES.occasions)
    for (const feeling of CHOICES.feelings)
      for (const kind of ['poem', 'song'])
        for (let n = 0; n < 4; n++) f({ occasion, feeling, kind, to: 'Robin' }, n)
}

test('every occasion, feeling and kind has words, with nothing left unfilled', () => {
  every((g, n) => {
    const t = write(g, n),
      what = JSON.stringify([g, n])
    assert.ok(t.split('\n').length >= 9, what)
    assert.doesNotMatch(t, /undefined|null|[{}]/, what)
    for (const c of [0x2013, 0x2014]) assert.ok(!t.includes(String.fromCharCode(c)), what)
    for (const l of t.split('\n')) assert.ok(l.length <= 48, `${l.length}: ${l}`)
  })
})
test('the same choices give the same words, and Try another gives different ones', () => {
  every((g, n) => {
    assert.equal(write(g, n), write(g, n))
    assert.notEqual(write(g, n), write(g, n + 1))
  })
})
test('a song has a chorus that comes round twice and names the person', () => {
  const t = write({ occasion: 'birthday', feeling: 'love', kind: 'song', to: 'Ray' })
  assert.equal(t.match(/^Chorus$/gm).length, 2)
  assert.match(t, /Ray/)
})
test('the only name in the words is the one the person gave, and without one there is a gentle stand-in', () => {
  every((g, n) => {
    const t = write({ ...g, to: '' }, n)
    assert.doesNotMatch(t, /Robin/)
    assert.doesNotMatch(t, / ,|,,/)
  })
  assert.match(write({ occasion: 'christmas', feeling: 'love', kind: 'poem', to: '  ' }), /my dear/)
})
test('my own words start as an empty page', () => assert.equal(write({ kind: 'own', to: 'Ray' }), ''))

const nasty = {
  occasion: 'christmas',
  to: '<img src=x onerror=alert(1)>',
  from: '"><script>alert(2)</script>',
  words: 'Hello & <b>bold</b>\nline two',
  music: { by: 'own', title: '</audio><script>' },
}
test('whatever is typed is shown as text, never run', () => {
  const html = cardFile(nasty, {
    picture: 'data:image/jpeg;base64,AAAA',
    music: 'data:audio/mp4;base64,AAAA',
    video: '"onerror="alert(3)',
  })
  assert.doesNotMatch(html, /<script|<img src=x|<b>|"onerror/)
  assert.match(html, /Hello &#38; &#60;b&#62;bold/)
})
test('a saved card can reach nothing: no scripts, no addresses, and a policy that says so', () => {
  const html = cardFile(
    { occasion: 'birthday', to: 'Ray', words: 'Hi' },
    {},
    'url(https://example.com/x.woff2)',
  )
  assert.match(html, /default-src 'none'/)
  assert.doesNotMatch(html, /https?:|<script|<link|<iframe|@import/)
})
test('the preview and the saved file hold the same card', () => {
  const g = { occasion: 'thanks', to: 'Ray', from: 'Sam', words: 'One\nTwo' }
  assert.ok(cardFile(g).includes(cardBody(g)))
})
test('an empty card still stands, and leaves out what is not there', () => {
  const b = cardBody({ occasion: 'because' })
  assert.match(b, /Just Because/)
  assert.doesNotMatch(b, /undefined|<audio|<img|<video|g-from|g-to/)
})
test('the file has a safe name', () => {
  assert.equal(fileName({ to: 'Mom & Dad' }), 'Card for Mom & Dad.html')
  assert.equal(fileName({ to: '../../etc/passwd\n' }), 'Card for etc passwd.html')
  assert.equal(fileName({}), 'Card for you.html')
})
