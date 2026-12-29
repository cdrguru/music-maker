// What you can play: Calliope's own instruments added to the shared catalogue, the packs, and the sound settings.
import { INSTRUMENTS } from '../../js/catalog.js'
import { ANIMALS } from './animals.js'

Object.assign(INSTRUMENTS, {
  concert_grand: {
    role: 'piano',
    name: 'Concert grand',
    source: 'sampler',
    kind: 'recorded piano',
    gain: 1.35,
    send: 0.2,
    range: [21, 108],
  },
  choir: {
    role: 'strings',
    name: 'Choir',
    source: 'voices',
    voice: 'choir',
    kind: 'synthesized voices',
    gain: 0.9,
    send: 0.45,
    range: [48, 84],
  },
  unison_synth: {
    role: 'piano',
    name: 'Unison synth',
    source: 'voices',
    voice: 'unison',
    kind: 'synthesizer',
    gain: 0.5,
    send: 0.12,
    range: [28, 100],
  },
  // The modelled steel guitar through an amplifier: drive is how hard the amp is pushed.
  electric_guitar: {
    role: 'guitar',
    name: 'Electric guitar',
    wasm: 'acoustic-guitar',
    kind: 'physical model through an amp',
    params: { 0: 0, 5: 0.35, 9: 0 },
    gain: 2.6,
    drive: 26,
    send: 0.07,
    range: [40, 88],
  },
  // Brass, worked out in voices-worklet.js: it opens up as it gets louder.
  trumpet: {
    role: 'melody',
    name: 'Trumpet',
    source: 'voices',
    voice: 'trumpet',
    kind: 'synthesized brass',
    gain: 0.6,
    send: 0.26,
    range: [52, 86],
  },
  horns: {
    role: 'melody',
    name: 'Horn section',
    source: 'voices',
    voice: 'horns',
    kind: 'synthesized brass',
    gain: 0.6,
    send: 0.28,
    range: [41, 79],
  },
  sleigh_bells: {
    role: 'drums',
    name: 'Sleigh bells',
    source: 'voices',
    voice: 'sleigh',
    kind: 'synthesized bells',
    gain: 0.5,
    send: 0.3,
    range: [36, 96],
  },
  low_strings: {
    role: 'strings',
    name: 'Low strings',
    wasm: 'chamber-strings',
    kind: 'modelled section',
    params: { 0: 5, 1: 0.22, 2: 0.6, 9: 0 },
    gain: 3.4,
    send: 0.3,
    range: [36, 67],
  },
  ...Object.fromEntries(
    ANIMALS.map((id) => [
      id,
      {
        role: 'melody',
        name: id[0].toUpperCase() + id.slice(1),
        source: 'animal',
        animal: id,
        kind: 'recorded animal',
        gain: 1,
        send: id === 'whale' || id === 'loon' || id === 'wolf' ? 0.35 : 0.14,
        range: [48, 84],
      },
    ]),
  ),
})

export const ABOUT = {
  concert_grand: [
    'from a Yamaha C5 grand',
    'A Yamaha C5 grand piano, recorded every third key by Alexander Holm.',
    'Recordings: Salamander Grand Piano by Alexander Holm, CC BY 3.0.',
  ],
  piano: [
    'a soft upright',
    'An upright with felt between the hammers and the strings. Close and quiet.',
  ],
  electric_piano: [
    'tines and a pickup',
    'A 1970s style electric piano. Warm when soft, a little bark when you dig in.',
  ],
  nylon_guitar: ['nylon strings', 'A classical guitar with soft, round notes.'],
  steel_guitar: ['steel strings', 'A flat top guitar, bright enough to strum over a band.'],
  electric_guitar: [
    'a loud amp',
    'A steel string guitar through an amp turned all the way up. Two or three notes at a time sound best.',
  ],
  upright_bass: ['a double bass', 'A plucked double bass. Play it with your left hand.'],
  choir: ['voices singing ah', 'A small choir that swells in slowly. Hold the keys and let it bloom.'],
  strings: ['a chamber section', 'Violins, violas and cellos playing together.'],
  organ: ['pipes', 'A small chapel organ. It sounds for as long as you hold the key.'],
  flute: ['a wooden flute', 'One flute, best above middle C.'],
  clarinet: ['a clarinet', 'Dark at the bottom, sweet at the top.'],
  trumpet: ['one player', 'Round when you play softly, and it shines when you lean in.'],
  horns: ['three players', 'Three horns side by side. Hold a chord, or hit it short.'],
  sub_bass: ['an analog style bass', 'A deep synthesizer bass for the left hand.'],
  unison_synth: ['seven oscillators', 'Seven slightly different copies of one note. Big and bright.'],
  studio_drums: [
    'a tight kit',
    'Every key is a drum. C is the kick, E is the snare, F sharp is the hat.',
  ],
  bear: [
    'growls and grumbles',
    'A black bear growling on a mountain in British Columbia, and two calls from cubs in Denali. Low keys make a bigger bear.',
    'Recordings: celldroid on Freesound, CC0, and the National Park Service.',
  ],
  hedgehog: [
    'huffs and snuffles',
    'A long-eared hedgehog, huffing because somebody came too close. Tap it in time and it is a shaker.',
    'Recording: Ullus on Wikimedia Commons, CC0.',
  ],
  owl: [
    'hoots in tune',
    'A spotted owl in Yosemite. It holds one clear note, so you can play a tune on it.',
    'Recording: National Park Service.',
  ],
  walrus: [
    'bellows',
    'Walruses on a beach in Alaska. The bellow is close to middle C.',
    'Recording: Anthony Fischbach, U.S. Geological Survey.',
  ],
  elephant: [
    'trumpets and rumbles',
    'A trumpet call, another one, then a long low rumble. Play again for the next.',
    'Recordings: ikbenraar on Freesound, CC0, and Wikimedia Commons, CC0.',
  ],
  whale: [
    'sings under water',
    'A humpback whale in Alaska, sped up ten times so that people can hear it. Hold two or three keys and let them drift.',
    'Recording: from Wikimedia Commons, public domain.',
  ],
  parrot: [
    'talks and whistles',
    'An African grey parrot at home. One of its three calls sounds like cuckoo.',
    'Recording: BeeProductive on Freesound, CC0.',
  ],
  songbird: [
    'a hermit thrush',
    'A hermit thrush in Yosemite: one long note, then a flourish.',
    'Recording: National Park Service.',
  ],
  wolf: [
    'one long howl',
    'A wolf in Denali. Tap once and let the whole howl go by.',
    'Recording: National Park Service.',
  ],
  loon: [
    'laughs across a lake',
    'A common loon on Yellowstone Lake, with its wavering laugh.',
    'Recording: NPS and MSU Acoustic Atlas, Jennifer Jerrett.',
  ],
  frog: [
    'ribbits',
    'A pig frog in the Everglades. Short and low, good for a beat.',
    'Recording: National Park Service.',
  ],
  cat: [
    'meows in tune',
    'A cat who wants to go outside. Yes, you can play Jingle Bells on it.',
    'Recording: Heismark on Wikimedia Commons, public domain.',
  ],
}
// Measured so that changing instruments does not change how loud you are. In decibels.
export const LEVEL = {
  sleigh_bells: 15,
  concert_grand: 6,
  piano: -4,
  electric_piano: 3,
  choir: 5,
  strings: -5.5,
  organ: 10,
  flute: 11,
  clarinet: 12,
  trumpet: 9,
  horns: 6,
  nylon_guitar: 0,
  steel_guitar: -1.5,
  electric_guitar: -6,
  upright_bass: 4,
  sub_bass: 6,
  unison_synth: 6,
  studio_drums: 13,
  bear: 7,
  hedgehog: 7,
  owl: 7,
  walrus: 7,
  elephant: 7,
  whale: 7,
  parrot: 7,
  songbird: 7,
  wolf: 7,
  loon: 7,
  frog: 7,
  cat: 7,
}
export const PACKS = [
  { id: 'pianos', name: 'Pianos', items: ['concert_grand', 'piano', 'electric_piano'] },
  { id: 'chapel', name: 'Winter Chapel', items: ['choir', 'strings', 'organ', 'flute', 'clarinet'] },
  { id: 'porch', name: 'Front Porch', items: ['nylon_guitar', 'steel_guitar', 'upright_bass'] },
  {
    id: 'club',
    name: 'Night Club',
    items: ['trumpet', 'horns', 'sub_bass', 'unison_synth', 'electric_guitar', 'studio_drums'],
  },
  { id: 'animals', name: 'Animals', items: ANIMALS },
]
export const packOf = (ins) => PACKS.find((p) => p.items.includes(ins)) ?? PACKS[0]

const pct = (v) => `${Math.round(v)}%`,
  signed = (v) => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`),
  secs = (v) => `${v < 0.1 ? v.toFixed(3) : v.toFixed(2)} s`
// Each slider: key, label, low, high, default, how the value reads, and a curve so short times are easy to set.
export const PIANO = [
  ['loudness', 'Loudness', 0, 150, 75, pct],
  ['brightness', 'Brightness', -50, 50, 0, signed],
  ['hammers', 'Hammers', -50, 50, 0, signed],
  ['warmth', 'Warmth', -50, 50, 0, signed],
  ['rings', 'Rings for', 5, 100, 100, pct],
  ['dampers', 'Dampers', 0.05, 3, 0.35, secs, 3],
  ['room', 'Room', 0, 100, 30, pct],
  ['tune', 'Out of tune', 0, 100, 0, pct],
  ['width', 'Width', 0, 150, 100, pct],
  ['dynamics', 'Dynamics', 0, 100, 100, pct],
]
export const PLAIN = [
  ['loudness', 'Loudness', 0, 150, 75, pct],
  ['attack', 'Starts in', 0.004, 2, 0.004, secs, 3],
  ['rings', 'Rings for', 0, 4, 0, secs, 3],
  ['brightness', 'Brightness', 0, 100, 100, (v) => (v >= 99.5 ? 'as recorded' : pct(v))],
  ['room', 'Room', 0, 100, 30, pct],
]
export const PRESETS = {
  Concert: {},
  Studio: { room: 8, width: 70, brightness: 8, dampers: 0.22, dynamics: 80 },
  Felt: { brightness: -32, hammers: -38, warmth: 18, room: 22, dampers: 0.5, loudness: 95 },
  'Bright pop': { brightness: 30, hammers: 24, warmth: -12, room: 14, dynamics: 55, dampers: 0.2 },
  'Honky-tonk': { tune: 62, hammers: 34, brightness: 16, room: 10, rings: 55, width: 60, dynamics: 70 },
}
export const isPiano = (ins) => INSTRUMENTS[ins].source === 'sampler',
  isAnimal = (ins) => INSTRUMENTS[ins].source === 'animal'
export const sliders = (ins) => (isPiano(ins) ? PIANO : PLAIN)
export const soundFor = (ins) => ({
  ...Object.fromEntries(sliders(ins).map(([k, , , , d]) => [k, d])),
  ...(isPiano(ins) ? {} : { hold: !isAnimal(ins) }),
}) // one tap is one whole call
// Slider position 0 to 1, and back, with the curve applied.
export const toValue = ([, , lo, hi, , , curve = 1], p) => lo + (hi - lo) * p ** curve
export const toPos = ([, , lo, hi, , , curve = 1], v) =>
  Math.max(0, Math.min(1, (v - lo) / (hi - lo))) ** (1 / curve)
