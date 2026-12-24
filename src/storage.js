// Everything kept in this browser. Signed-out entries and each account's entries have
// separate places, so two people sharing a browser never see each other's journal.
const STORE = 'my-days-v1'
const USER = 'my-days-user'
export const journalKey = (uid) => (uid ? `${STORE}:${uid}` : STORE)
export const damagedKey = (uid) => `${journalKey(uid)}-damaged` // a journal that couldn't be read
export const ADOPTED = `${STORE}-before-account` // signed-out entries that were added to an account
export const pendingKey = (uid) => `my-days-pending:${uid}` // changes not yet sent to Supabase

// Without "Stay signed in", everything about the account lives in sessionStorage instead,
// which belongs to this tab and disappears when it closes.
const THIS_TAB_ONLY = 'my-days-this-tab-only'
export const thisTabOnly = () => sessionStorage.getItem(THIS_TAB_ONLY) === '1'
export function staySignedIn(yes) {
  if (yes) sessionStorage.removeItem(THIS_TAB_ONLY)
  else sessionStorage.setItem(THIS_TAB_ONLY, '1')
}
const aboutAccount = (key) => key === USER || /^(sb-|my-days-pending:|my-days-v1:)/.test(key)
const place = (key) => (aboutAccount(key) && thisTabOnly() ? sessionStorage : localStorage)

export const read = (key) => place(key).getItem(key)
export const write = (key, raw) => place(key).setItem(key, raw) // throws when full or blocked
export const erase = (key) => place(key).removeItem(key)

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
