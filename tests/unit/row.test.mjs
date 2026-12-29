// Songs in a row: what counts as asking for several, and what follows what.
import test from 'node:test'
import assert from 'node:assert/strict'
import '../../public/parlor/js/song.js'
import { read, TOOLS } from '../../public/parlor/js/mate.js'
import { SONGS, CAROLS, find, findAll } from '../../public/parlor/js/lessons.js'

const T = (...x) => x.map((t) => find(t).title),
  CAROL = 'all the carols',
  SHOW = 'all the Broadway songs',
  ALL = 'every song'
const home = { simple: true, playing_parts: [] },
  singing = {
    simple: true,
    singing: true,
    playing: true,
    lesson: 'Silent Night',
    playing_parts: ['keys', 'drums'],
  }
const one = (t, ctx = home) => {
  const c = read(t, ctx)
  assert.equal(c?.length, 1, `${t}: ${JSON.stringify(c)}`)
  return c[0]
}

test('titles are found in the order they were said, once each', () => {
  assert.deepEqual(
    findAll('Silent Night then O Holy Night and Jingle Bells').map((s) => s.title),
    T('silent night', 'o holy night', 'jingle bells'),
  )
  assert.deepEqual(
    findAll('Twinkle, Twinkle, Little Star').map((s) => s.title),
    T('twinkle'),
  )
  assert.deepEqual(
    findAll('Hark! The Herald Angels Sing').map((s) => s.title),
    T('hark'),
  )
  assert.deepEqual(findAll('the weather is nice'), [])
  assert.ok(CAROLS.length === 7 && CAROLS.every((s) => !s.show && SONGS.includes(s)))
})
test('several songs, named or not, are played in a row', () => {
  for (const [t, songs] of Object.entries({
    'play all the carols': [CAROL],
    'Kai, play all of the Christmas songs': [CAROL],
    'can you play every carol': [CAROL],
    'sing all the carols one after another': [CAROL],
    'play some Christmas music': [CAROL],
    'play Christmas songs back to back': [CAROL],
    'play the carols in a row': [CAROL],
    'play them all': [ALL],
    'play everything': [ALL],
    'play the whole program': [ALL],
    'play all the songs': [ALL],
    'play all of them': [ALL],
    'play all the Broadway songs': [SHOW],
    'sing all the show tunes': [SHOW],
    'play Silent Night then O Holy Night': T('silent night', 'o holy night'),
    'play Silent Night and then O Holy Night and then Joy to the World': T(
      'silent night',
      'o holy night',
      'joy to the world',
    ),
    'Hey Kai, play Jingle Bells, Deck the Halls and Silent Night': T(
      'jingle bells',
      'deck the halls',
      'silent night',
    ),
    'start with Away in a Manger, then Amazing Grace': T('manger', 'amazing grace'),
    'Silent Night followed by Jingle Bells': T('silent night', 'jingle bells'),
    'sing Embraceable You and Someone to Watch Over Me': T('embraceable you', 'watch over me'),
  }))
    assert.deepEqual(one(t), { name: 'songs', args: { songs, when: 'now' } }, t)
})
test('while a song plays, the next one can wait its turn', () => {
  for (const t of [
    'play O Holy Night next',
    'then O Holy Night',
    'and then play O Holy Night',
    'after this play O Holy Night',
    'O Holy Night after this one',
  ])
    assert.deepEqual(
      one(t, singing),
      { name: 'songs', args: { songs: T('o holy night'), when: 'after_this' } },
      t,
    )
  assert.deepEqual(one('then Jingle Bells and Deck the Halls', singing), {
    name: 'songs',
    args: { songs: T('jingle bells', 'deck the halls'), when: 'after_this' },
  })
  for (const t of ['fade into O Holy Night', 'switch to O Holy Night'])
    assert.deepEqual(one(t, singing), { name: 'sing', args: { song: 'O Holy Night', fade: true } }, t)
})
test('skip goes to the next song in the row, and she can say what is next', () => {
  const row = { ...singing, next: ['O Holy Night', 'Jingle Bells'] }
  for (const t of ['next song', 'skip this one', 'skip', 'Kai, next'])
    assert.deepEqual(one(t, row), { name: 'transport', args: { action: 'skip' } }, t)
  for (const t of ["what's next", 'what is next', 'what song is next', 'what comes next'])
    assert.match(one(t, row).args.reply, /O Holy Night.*Jingle Bells/, t)
  assert.match(one("what's next", singing).args.reply, /last/)
  assert.equal(one('next song', singing).name, 'sing')
})
test('other requests that sound close are left alone', () => {
  for (const [t, name] of [
    ['make it a whole song', 'say'],
    ['play it all again', 'transport'],
    ['turn everything down', 'band'],
    ['Christmas carols', 'say'],
    ['what songs do you know', 'say'],
    ['play a Broadway song', 'say'],
    ['play Silent Night', 'sing'],
    ['play Twinkle, Twinkle, Little Star', 'sing'],
    ['take it all away', 'band'],
  ])
    assert.equal(read(t, t === 'play it all again' ? singing : home)?.[0].name, name, t)
  assert.notEqual(read('play everything louder', singing)?.[0].name, 'songs')
})
test('the tool only takes songs that are here', () => {
  const tool = TOOLS.find((x) => x.name === 'songs')
  assert.deepEqual(tool.parameters.properties.songs.items.enum, [
    CAROL,
    SHOW,
    ALL,
    ...SONGS.map((s) => s.title),
  ])
  assert.ok(TOOLS.find((x) => x.name === 'transport').parameters.properties.action.enum.includes('skip'))
})
test('nothing she says sends anyone away to a computer: the Studio is on the phone too', () => {
  for (const t of [
    'record a loop',
    'turn on the click',
    'make it a whole song',
    'start over',
    'how do I record a loop',
    'save my loop',
  ]) {
    const { args } = one(t)
    assert.match(args.reply, /Studio/, t)
    assert.doesNotMatch(args.reply, /computer/, t)
  }
})
