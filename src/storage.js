// Everything kept in this browser. Signed-out entries and each account's entries have
// separate places, so two people sharing a browser never see each other's journal.
const STORE = 'my-days-v1'
const USER = 'my-days-user'
export const journalKey = (uid) => (uid ? `${STORE}:${uid}` : STORE)
export const pendingKey = (uid) => `my-days-pending:${uid}` // changes not yet sent to Supabase

export const read = (key) => localStorage.getItem(key)
export const write = (key, raw) => localStorage.setItem(key, raw) // throws when full or blocked
export const erase = (key) => localStorage.removeItem(key)

export function readJSON(key) {
  try { return JSON.parse(read(key)) } catch { return null }
}

// Who is signed in, remembered so the journal also opens offline.
export const readUser = () => readJSON(USER)
export const writeUser = (user) => (user ? write(USER, JSON.stringify(user)) : erase(USER))

export function saveBackup(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
