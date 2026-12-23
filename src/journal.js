import { journalKey, read, write } from './storage.js'

// Shape: { "2026-12-24": [{ id, text, star, pos }] }, sorted by pos.
// A day is "2026-12-24", a month's own list is "2026-12" and a year's is "2026".
const PERIOD = /^\d{4}(-\d{2}){0,2}$/

// Keeps only well-formed lists and bullets, so a bad file can't break the app.
export function clean(data) {
  const out = {}
  if (!data || typeof data !== 'object') return out
  const seen = new Set()
  for (const [period, items] of Object.entries(data)) {
    if (!PERIOD.test(period) || !Array.isArray(items)) continue
    let last = 0
    const good = []
    for (const i of items) {
      const text = typeof i?.text === 'string' ? i.text.replaceAll('\0', '') : ''
      if (!text.trim()) continue
      const id = i.id && !seen.has(String(i.id)) ? String(i.id) : crypto.randomUUID()
      seen.add(id)
      // New bullets go last. Using the time keeps bullets from two devices in the order they were written.
      const pos = Number.isSafeInteger(i.pos) ? i.pos : Math.max(Date.now(), last + 1)
      last = Math.max(last, pos)
      good.push({ id, text, star: !!i.star, pos })
    }
    if (good.length) out[period] = good.sort((a, b) => a.pos - b.pos)
  }
  return out
}

export function load(uid) {
  const raw = read(journalKey(uid))
  if (!raw) return {}
  try {
    return clean(JSON.parse(raw))
  } catch {
    try { write(`${journalKey(uid)}-damaged`, raw) } catch { /* no room for a copy */ } // keep the original
    return {}
  }
}

// Anything already in "mine" stays, and missing bullets are added.
export function merge(mine, incoming) {
  const have = new Set(Object.values(mine).flat().map((i) => i.id))
  const merged = { ...mine }
  for (const [period, items] of Object.entries(incoming)) {
    merged[period] = [...(merged[period] || []), ...items.filter((i) => !have.has(i.id))]
  }
  return merged
}

// The database holds one row per bullet.
export function toRows(days) {
  const rows = new Map()
  for (const [period, items] of Object.entries(days)) {
    for (const { id, text, star, pos } of items) rows.set(id, { id, period, text, star, pos })
  }
  return rows
}

export function fromRows(rows) {
  const days = {}
  for (const { period, ...item } of rows.values()) (days[period] ||= []).push(item)
  return clean(days)
}

// What changed, as { id: row } with null for a deleted bullet.
export function difference(before, after) {
  const old = toRows(before)
  const now = toRows(after)
  const changes = {}
  for (const [id, row] of now) if (JSON.stringify(old.get(id)) !== JSON.stringify(row)) changes[id] = row
  for (const id of old.keys()) if (!now.has(id)) changes[id] = null
  return changes
}
