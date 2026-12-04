// Assembles the two data files the dashboard reads besides parity.json:
//
//   history.json  one entry per committed snapshot, plus what moved between the last two
//   feeds.json    everything under feeds/, newest first, grouped by source
//
// parity.json is written by `python3 -m parity --json web/public/data/parity.json`. This
// script only reads files that are already in the repository, so it runs anywhere,
// including where the source checkouts the analyser needs are not present.

import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const out = join(root, 'web/public/data')
mkdirSync(out, { recursive: true })

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))

// ---------------------------------------------------------------- history

const RANK = { missing: 0, unknown: 1, partial: 2, supported: 3, na: 4 }

function diff(before, after) {
  const added = []
  const improvements = []
  const regressions = []
  const removed = []
  for (const [uid, cap] of Object.entries(after.capabilities).sort()) {
    const was = before.capabilities[uid]
    if (!was) {
      added.push({ uid, axis: cap.axis, name: cap.name, sdks: cap.sdks })
      continue
    }
    for (const [sdk, status] of Object.entries(cap.sdks)) {
      const prev = was.sdks[sdk]
      // "na" sits outside the scale: moving to or from it is a reclassification, not an
      // SDK gaining or losing anything.
      if (prev === undefined || prev === status || prev === 'na' || status === 'na') continue
      const move = { uid, axis: cap.axis, name: cap.name, sdk, from: prev, to: status }
      ;(RANK[status] < RANK[prev] ? regressions : improvements).push(move)
    }
  }
  for (const [uid, cap] of Object.entries(before.capabilities).sort()) {
    if (!after.capabilities[uid]) removed.push({ uid, axis: cap.axis, name: cap.name })
  }
  return { baseline: before.generated, added, improvements, regressions, removed }
}

const snapshotDir = join(root, 'snapshots')
const dated = existsSync(snapshotDir)
  ? readdirSync(snapshotDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort()
  : []
const snapshots = dated.map((file) => ({ date: file.slice(0, 10), ...readJson(join(snapshotDir, file)) }))

const history = {
  snapshots: snapshots.map((s) => {
    const sdks = {}
    for (const cap of Object.values(s.capabilities)) {
      for (const [sdk, status] of Object.entries(cap.sdks)) {
        sdks[sdk] ??= { supported: 0, partial: 0, missing: 0, unknown: 0, na: 0 }
        sdks[sdk][status] = (sdks[sdk][status] ?? 0) + 1
      }
    }
    return {
      date: s.date,
      generated: s.generated,
      product: s.product,
      capabilities: Object.keys(s.capabilities).length,
      sdks,
    }
  }),
  diff: snapshots.length > 1 ? diff(snapshots.at(-2), snapshots.at(-1)) : null,
}
writeFileSync(join(out, 'history.json'), JSON.stringify(history))

// ------------------------------------------------------------------ feeds

const feedsDir = join(root, 'feeds')
const feeds = {}
if (existsSync(feedsDir)) {
  for (const source of readdirSync(feedsDir, { withFileTypes: true })) {
    if (!source.isDirectory()) continue
    const entries = []
    for (const file of readdirSync(join(feedsDir, source.name)).sort().reverse()) {
      if (!file.endsWith('.json')) continue
      try {
        const entry = readJson(join(feedsDir, source.name, file))
        entries.push({
          date: entry.date ?? file.slice(0, 10),
          summary: entry.summary ?? '',
          items: Array.isArray(entry.items) ? entry.items : [],
        })
      } catch (error) {
        // One malformed entry must not blank the whole feed, or the page it is on.
        console.warn(`warning: feeds/${source.name}/${file} is not valid JSON: ${error.message}`)
      }
    }
    feeds[source.name] = entries
  }
}
writeFileSync(join(out, 'feeds.json'), JSON.stringify(feeds))

console.log(
  `data: ${history.snapshots.length} snapshots, ` +
    `${Object.entries(feeds).map(([k, v]) => `${k} ${v.length}`).join(', ') || 'no feeds'}`,
)
if (!existsSync(join(out, 'parity.json'))) {
  console.warn('warning: web/public/data/parity.json is missing; run `python3 -m parity --json web/public/data/parity.json`')
}
