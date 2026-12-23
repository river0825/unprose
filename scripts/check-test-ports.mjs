// Part of `npm run lint`: a test server must listen on 127.0.0.1, not on every address.
// A server on every address with port 0 can be given a port another program already holds on 127.0.0.1; requests to
// 127.0.0.1 then reach that program (a 403 or 404 out of nowhere, about 0.9% of servers on a busy machine).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** The lines of a test file that open a server without `127.0.0.1` (1-based). */
export function openServers(source) {
  return source.split('\n').flatMap((line, i) => {
    const opens = /\bport: 0\b/.test(line) || /\.listen\((0|port)\b/.test(line)
    return opens && !/127\.0\.0\.1|\bhost\b/.test(line) ? [i + 1] : []
  })
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const dirs = [...fs.readdirSync(path.join(root, 'packages')).map((p) => `packages/${p}/test`), 'scripts/test'].filter((d) => fs.existsSync(path.join(root, d)))
  const files = dirs.flatMap((d) => fs.readdirSync(path.join(root, d)).filter((f) => /\.test\.(ts|mjs)$/.test(f)).map((f) => `${d}/${f}`))
  const found = files.flatMap((f) => openServers(fs.readFileSync(path.join(root, f), 'utf8')).map((n) => `${f}:${n}`))
  for (const at of found) console.error(`${at}: a test server on every address — add host: '127.0.0.1' (or .listen(port, '127.0.0.1'))`)
  if (found.length) process.exit(1)
  console.log(`test servers: ${files.length} test files, all on 127.0.0.1`)
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main()
