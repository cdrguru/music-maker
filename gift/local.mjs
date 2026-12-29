// Values for your own builds, kept out of Git: the name and message on the sign, the app's identity, the site's address.
// They sit in .env, beside package.json, with the other settings. Only the names asked for are read, so nothing else in that file goes anywhere.
//   node gift/local.mjs CALLIOPE_BUNDLE com.example.calliope    prints the value, or the one given after it when there is none
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
export function local(file, names) {
  if (!file || !fs.existsSync(file)) return {}
  const rows = fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((r) => /^\s*(?:export\s+)?([A-Z_]+)=(.*)$/.exec(r))
    .filter((m) => m && names.includes(m[1]))
  return Object.fromEntries(rows.map(([, k, v]) => [k, v.trim().replace(/^(['"])(.*)\1$/, '$2')]))
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [name, other = ''] = process.argv.slice(2)
  console.log(
    process.env[name] ||
      local(fileURLToPath(new URL('../.env', import.meta.url)), [name])[name] ||
      other,
  )
}
