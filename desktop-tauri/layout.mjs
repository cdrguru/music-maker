// Writes the .DS_Store that sets how the disk image opens in Finder: large icons, Calliope on the left, Applications on the right.
//   node layout.mjs /path/to/the/mounted/disk
// The usual way is to script Finder, which opens windows on the screen of whoever is building. This writes the same file and opens nothing.
// The format is Finder's own, a small tree in one page. If Finder ever stops reading it, the disk opens with plain icons and still works.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const u32 = (...n) => {
  const b = Buffer.alloc(n.length * 4)
  n.forEach((x, i) => b.writeUInt32BE(x, i * 4))
  return b
}
const utf16 = (s) => Buffer.from(s, 'utf16le').swap16()
const value = (v) =>
  typeof v === 'boolean'
    ? `<${v}/>`
    : typeof v === 'string'
      ? `<string>${v}</string>`
      : Number.isInteger(v)
        ? `<integer>${v}</integer>`
        : `<real>${v.of}</real>`
const plist = (o) =>
  execFileSync('plutil', ['-convert', 'binary1', '-o', '-', '-'], {
    input: `<?xml version="1.0"?><plist version="1.0"><dict>${Object.entries(o)
      .map(([k, v]) => `<key>${k}</key>${value(v)}`)
      .join('')}</dict></plist>`,
  })
const real = (of) => ({ of }),
  blob = (b) => Buffer.concat([Buffer.from('blob'), u32(b.length), b])
const place = (x, y) => blob(u32(x, y, 0xffffffff, 0xffff0000))

// Sorted by name and then by kind, as the format asks.
const records = [
  [
    '.',
    'bwsp',
    blob(
      plist({
        WindowBounds: '{{240, 240}, {560, 360}}',
        ShowSidebar: false,
        ContainerShowSidebar: false,
        ShowStatusBar: false,
        ShowPathbar: false,
        ShowTabView: false,
        ShowToolbar: false,
      }),
    ),
  ],
  [
    '.',
    'icvp',
    blob(
      plist({
        viewOptionsVersion: 1,
        backgroundType: 0,
        backgroundColorRed: real(1),
        backgroundColorGreen: real(1),
        backgroundColorBlue: real(1),
        gridOffsetX: real(0),
        gridOffsetY: real(0),
        gridSpacing: real(100),
        arrangeBy: 'none',
        showIconPreview: false,
        showItemInfo: false,
        labelOnBottom: true,
        textSize: real(14),
        iconSize: real(128),
      }),
    ),
  ],
  ['.', 'vSrn', Buffer.concat([Buffer.from('long'), u32(1)])],
  ['Applications', 'Iloc', place(410, 160)],
  ['Calliope.app', 'Iloc', place(150, 160)],
]

// Four blocks at fixed places: the header, the tree's own description, the index, and one page of records.
const TREE = 32,
  INDEX = 2048,
  PAGE = 4096
const page = Buffer.concat([
  u32(0, records.length),
  ...records.map(([name, kind, data]) =>
    Buffer.concat([u32(name.length), utf16(name), Buffer.from(kind), data]),
  ),
])
if (page.length > PAGE) throw Error('The layout no longer fits in one page.')
const free = Array.from({ length: 32 }, (_, n) =>
  (n >= 6 && n <= 10) || (n >= 13 && n <= 30) ? u32(1, 2 ** n) : u32(0),
)
const index = Buffer.concat([
  u32(3, 0),
  u32(INDEX | 11, TREE | 5, PAGE | 12, ...Array(253).fill(0)),
  u32(1),
  Buffer.from([4]),
  Buffer.from('DSDB'),
  u32(1),
  ...free,
])
const file = Buffer.alloc(4 + PAGE * 2)
Buffer.concat([
  u32(1),
  Buffer.from('Bud1'),
  u32(INDEX, 2048, INDEX),
  Buffer.from('0000100c000000870000200b00000000', 'hex'),
]).copy(file)
u32(2, 0, records.length, 1, 0x1000).copy(file, 4 + TREE)
index.copy(file, 4 + INDEX)
page.copy(file, 4 + PAGE)
fs.writeFileSync(path.join(process.argv[2], '.DS_Store'), file)
