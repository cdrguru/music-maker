// Prints docs/START-GUIDE.html as a one-page PDF beside it, and stops if it has grown past one page. node docs/start-guide.mjs
import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
const at = (f) => new URL(f, import.meta.url),
  b = await chromium.launch({ channel: 'chrome' }),
  p = await b.newPage()
await p.goto(at('START-GUIDE.html').href)
await p.evaluate(() => document.fonts.ready)
const pdf = await p.pdf({
  path: fileURLToPath(at('START-GUIDE.pdf')),
  preferCSSPageSize: true,
  printBackground: true,
})
await b.close()
const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length
if (pages !== 1) throw Error(`The guide is ${pages} pages. It should be one.`)
console.log('docs/START-GUIDE.pdf, one page')
