// One-shot rename of the project's namespace across every file that carries it.
//
//   node scripts/rename-namespace.mjs --dry     show what would change
//   node scripts/rename-namespace.mjs           apply
//
// RUN THIS AFTER the GitHub transfer and repo rename, not before. The new URLs
// 404 until the repo actually lives there, and a commit that points the paper at a
// repository that does not exist yet is worse than one that points at the old name.
//
// Why a script and not sed: the substitutions are ordered and overlapping.
// `brettleehari/tokencalci` must be rewritten before the bare `tokencalci`, or the
// first pass turns the owner path into `brettleehari/plimsoll` and the second leaves
// it there. Doing it in one pass with an explicit order makes that impossible, and
// makes the whole rename reviewable as a single diff.
//
// Deliberately NOT renamed: `test/golden/paper-figures.txt` (a generated transcript
// — regenerate it instead), `CHANGELOG.md` and `docs/measurement-log.md` history
// entries that describe what the project was called at the time, and
// `LICENSE-MIT-HISTORICAL`. A record of the past should keep the past's names.

import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DRY = process.argv.includes('--dry')

const OLD_OWNER = 'brettleehari'
const OLD_REPO = 'tokencalci'
const NEW_OWNER = 'openplimsoll'
const NEW_REPO = 'plimsoll'
const OLD_HOST = 'tokencalci.onrender.com'
const NEW_HOST = 'plimsoll.onrender.com'

// Order matters. Longest and most specific first.
const RULES = [
  // Repository URLs and slugs, in every form they appear in.
  [`${OLD_OWNER}/${OLD_REPO}.wiki`, `${NEW_OWNER}/${NEW_REPO}.wiki`],
  [`${OLD_OWNER}/${OLD_REPO}.git`, `${NEW_OWNER}/${NEW_REPO}.git`],
  [`${OLD_OWNER}/${OLD_REPO}`, `${NEW_OWNER}/${NEW_REPO}`],
  // The deploy hostname.
  [OLD_HOST, NEW_HOST],
  // Bare mentions of the project name: package name, prose, the npm scope.
  [`"name": "${OLD_REPO}"`, `"name": "@${NEW_OWNER}/${NEW_REPO}"`],
  [OLD_REPO, NEW_REPO]
]

// Strings that must survive the rename because they are IDENTIFIERS, not names.
//
// `tokencalci/benchmark@1` is the schema version every contributed measurement
// declares, and `schema/measurement.schema.json` pins it as a `const`. Renaming it
// would rewrite the declared provenance of two committed measurement records — which
// this project's own conventions forbid — and reject any submission a contributor
// already has in flight, in exchange for nothing. A schema id is a stable handle. It
// changes when the schema changes, not when the project does.
const PRESERVE = [
  'tokencalci/benchmark@1'
]

// Files whose historical names are the point, and generated files that should be
// regenerated rather than edited.
const SKIP = [
  'test/golden/paper-figures.txt',
  'LICENSE-MIT-HISTORICAL',
  'CHANGELOG.md',
  'docs/measurement-log.md',
  'scripts/rename-namespace.mjs',
  // The blueprint. Its service names are HOSTNAMES and deploy identities, not
  // branding, and one of them is deliberately the old name because that is the
  // whole point of the forwarder. This pass renamed it, leaving two services called
  // `plimsoll` and a forwarder aimed at itself — and the same commit handed that
  // service the forwarder's no-build command, so Render stopped building dist/ on
  // the service that was still the real site. GET / returned 404 while every API
  // route answered 200: the page was down and nothing failed. Deploy topology is a
  // deliberate edit, never a bulk substitution.
  'render.yaml',
  // Committed measurement artefacts. Their only occurrence is the schema id above,
  // and a measurement record is a dated fact, not a document to keep current.
  'data/benchmarks/2026-11-30-nvidia-rtx-a4000-qwen3-0.6b.json',
  'data/benchmarks/2026-12-01-nvidia-geforce-rtx-4060-ti-qwen3-0.6b.json',
  'notes.md',
  'compass.mjs',
  'compass.html'
]

// git ls-files, so node_modules, dist and anything ignored are excluded by
// construction rather than by a pattern list that drifts.
const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter(Boolean)

const BINARY = /\.(png|jpg|jpeg|gif|pdf|ico|woff2?|ttf|zip)$/i

let changedFiles = 0
let changedHits = 0
const report = []

for (const rel of tracked) {
  if (SKIP.includes(rel) || BINARY.test(rel)) continue
  const abs = join(ROOT, rel)

  // Read and handle failure, rather than existsSync-then-read. The check-then-use
  // pair is a race CodeQL flags correctly: the file can vanish between the two, and
  // the `continue` makes a deleted-but-still-tracked file look like one with nothing
  // to rename — a silent skip in a tool whose whole job is to miss nothing.
  let before
  try {
    before = readFileSync(abs, 'utf8')
  } catch (err) {
    if (err.code === 'ENOENT') continue
    throw err
  }
  let after = before
  const hits = {}

  // Mask the identifiers so no rule can see them, then restore. A sentinel rather
  // than clever regex, because the thing being protected contains the thing being
  // replaced and any lookaround here would be a bug waiting to happen.
  const masks = PRESERVE.map((v, i) => [v, `\u0000PRESERVE${i}\u0000`])
  for (const [v, m] of masks) after = after.split(v).join(m)

  for (const [from, to] of RULES) {
    const n = after.split(from).length - 1
    if (n > 0) {
      hits[from] = n
      after = after.split(from).join(to)
    }
  }
  for (const [v, m] of masks) after = after.split(m).join(v)
  if (after === before) continue

  changedFiles++
  const total = Object.values(hits).reduce((a, b) => a + b, 0)
  changedHits += total
  report.push(`${String(total).padStart(3)}  ${rel}`)
  if (!DRY) writeFileSync(abs, after)
}

console.log(report.sort((a, b) => Number(b.slice(0, 3)) - Number(a.slice(0, 3))).join('\n'))
console.log(`\n${DRY ? 'would change' : 'changed'}: ${changedHits} occurrences in ${changedFiles} files`)

// A rename that leaves one stale URL behind is a rename that looks done. Report
// every survivor so the diff can be checked against something.
const survivors = []
for (const rel of tracked) {
  if (SKIP.includes(rel) || BINARY.test(rel)) continue
  const abs = join(ROOT, rel)
  let txt = ''
  if (!DRY) {
    try {
      txt = readFileSync(abs, 'utf8')
    } catch (err) {
      if (err.code === 'ENOENT') continue
      throw err
    }
  }
  if (txt.includes(OLD_REPO)) survivors.push(rel)
}
if (!DRY) {
  console.log(survivors.length
    ? `\nSTILL MENTION '${OLD_REPO}' — check each is deliberate:\n  ${survivors.join('\n  ')}`
    : `\nNo file outside the skip list still mentions '${OLD_REPO}'.`)
  console.log(`\nNot yet done, and not automatable from here:
  - regenerate: npm run docs:methodology && npm run report:kv && npm run paper:charts
  - regenerate the OG card: node scripts/make-og-card.mjs
  - update the golden transcript only if a figure moved: npm run test:update
  - the GitHub wiki is a separate repo; push docs/wiki/* to it
  - Zenodo: the existing DOI is immutable. The new name lands in the NEXT version.`)
}
