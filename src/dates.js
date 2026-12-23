// Days are stored as local "YYYY-MM-DD" strings, so they never shift with time zones.
const pad = (n) => String(n).padStart(2, '0')
export const key = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`
export const todayKey = () => {
  const d = new Date()
  return key(d.getFullYear(), d.getMonth(), d.getDate())
}
export const toDate = (k) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const format = (k, options) => toDate(k).toLocaleDateString(undefined, options)
export const longDate = (k) => format(k, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
export const monthName = (m, style = 'long') => new Date(2024, m, 1).toLocaleDateString(undefined, { month: style })

// Works for a day ("2026-12-24"), a month ("2026-12") or a year ("2026").
export function periodName(k, month = 'long') {
  if (k.length === 4) return k
  if (k.length === 7) return format(`${k}-01`, { month, year: 'numeric' })
  return format(k, { month, day: 'numeric', year: 'numeric' })
}

// Weeks start on Sunday. Blank slots before the 1st are null.
export function monthDays(y, m) {
  const blanks = Array(new Date(y, m, 1).getDay()).fill(null)
  const count = new Date(y, m + 1, 0).getDate()
  return [...blanks, ...Array.from({ length: count }, (_, i) => key(y, m, i + 1))]
}
