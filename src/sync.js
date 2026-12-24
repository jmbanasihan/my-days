import { createClient } from '@supabase/supabase-js'
import { fromRows } from './journal.js'
import { ADOPTED, damagedKey, erase, journalKey, pendingKey, read, readJSON, readUser, write } from './storage.js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY

// Coming back from Google, the address holds either a one-time code or an error. The error is
// taken out here. Only its short code is kept, because anyone can put text in a link.
const address = new URL(window.location.href)
const returned = address.searchParams.has('error') ? address.searchParams : new URLSearchParams(address.hash.slice(1))
const returnError = returned.get('error_code') || returned.get('error')
if (returnError) window.history.replaceState(null, '', address.pathname)

// null until .env is filled in. The journal then simply stays in this browser.
const SESSION = url && `sb-${new URL(url).hostname.split('.')[0]}-auth-token`
export const supabase = url && key
  ? createClient(url, key, { auth: { flowType: 'pkce', storageKey: SESSION, storage: { getItem: read, setItem: write, removeItem: erase } } })
  : null

// Why signing in with Google didn't work, or null.
export async function googleProblem() {
  if (returnError) return { code: returnError, status: 400 }
  if (!supabase || !address.searchParams.has('code')) return null
  const { error } = await supabase.auth.initialize() // already running; this waits for its result
  if (!error) return null
  window.history.replaceState(null, '', address.pathname)
  return error.status ? { code: 'google_unfinished', status: 400 } : error
}

// Leaves for Google's page, which sends the person back here.
export const signInWithGoogle = () => supabase.auth.signInWithOAuth({
  provider: 'google',
  options: { redirectTo: window.location.origin + window.location.pathname, queryParams: { prompt: 'select_account' } },
})

// Who this tab's own saved session belongs to. Supabase also announces sign-ins from other tabs.
export const sessionOwner = () => readJSON(SESSION)?.user?.id

const pending = (uid) => readJSON(pendingKey(uid)) || {}
export const hasPending = (uid) => Object.keys(pending(uid)).length > 0

export function addPending(uid, changes) {
  write(pendingKey(uid), JSON.stringify({ ...pending(uid), ...changes }))
}

const check = ({ data, error }) => {
  if (error) throw error
  return data
}

async function send(uid) {
  const sent = pending(uid)
  const rows = Object.values(sent).filter(Boolean).map((r) => ({ ...r, user_id: uid }))
  const gone = Object.keys(sent).filter((id) => !sent[id])
  for (let i = 0; i < rows.length; i += 500) {
    check(await supabase.from('bullets').upsert(rows.slice(i, i + 500), { onConflict: 'user_id,id' }))
  }
  for (let i = 0; i < gone.length; i += 100) {
    check(await supabase.from('bullets').delete().in('id', gone.slice(i, i + 100)))
  }
  // Forget what was sent, but keep anything changed again in the meantime.
  const left = Object.entries(pending(uid)).filter(([id, row]) => !(id in sent) || JSON.stringify(row) !== JSON.stringify(sent[id]))
  if (left.length) write(pendingKey(uid), JSON.stringify(Object.fromEntries(left)))
  else erase(pendingKey(uid))
}

async function fetchAll() {
  const rows = new Map()
  let last = ''
  for (;;) {
    const page = check(await supabase.from('bullets').select('id, period, text, star, pos').gt('id', last).order('id').limit(1000))
    if (!page.length) return rows
    for (const row of page) rows.set(row.id, row)
    last = page.at(-1).id
  }
}

async function exchange(uid) {
  const { data } = await supabase.auth.getSession()
  if (data.session?.user.id !== uid) throw new Error('signin')
  await send(uid)
  const rows = await fetchAll()
  if (readUser()?.id !== uid) return // signed out while waiting
  // Changes made while waiting win over what was just fetched.
  for (const [id, row] of Object.entries(pending(uid))) {
    if (row) rows.set(id, row)
    else rows.delete(id)
  }
  write(journalKey(uid), JSON.stringify(fromRows(rows)))
}

// Sends local changes, then takes the account's latest copy. One tab at a time.
export const sync = (uid) => navigator.locks.request('my-days-sync', () => exchange(uid))

// Leaves no copy of the entries here after signing out, spare copies included.
// Changes that were never sent are the exception: everything stays put, and they are
// sent the next time this person signs in here.
export function forget(uid) {
  if (!uid || hasPending(uid)) return
  for (const key of [journalKey(uid), damagedKey(uid), ADOPTED]) erase(key)
}

// Deletes the account and its entries for good. Gives back an error, or null.
export async function deleteAccount(uid) {
  const { error, status } = await supabase.rpc('delete_my_account')
  if (error) return { code: error.code, message: error.message, status }
  erase(pendingKey(uid)) // nothing is left to send these to
  forget(uid)
  return null
}

// "everywhere" also ends the sessions on every other device.
export async function signOut(uid, everywhere) {
  await sync(uid).catch(() => {})
  const { error } = await supabase.auth.signOut({ scope: everywhere ? 'global' : 'local' })
  if (error) return false // offline: still signed in, so leave everything in place
  forget(uid)
  return true
}
