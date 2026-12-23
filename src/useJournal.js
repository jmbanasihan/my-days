import { useEffect, useRef, useState } from 'react'
import { clean, difference, load } from './journal.js'
import { journalKey, pendingKey, read, thisTabOnly, write } from './storage.js'
import { addPending, hasPending, sync } from './sync.js'

// The journal always saves in this browser first. With a signed-in user it also syncs.
export function useJournal(uid) {
  const [days, setDays] = useState(() => load(uid))
  const [error, setError] = useState('')
  const [status, setStatus] = useState('syncing') // syncing, saved, offline, signin or error
  const syncSoon = useRef(null)

  // Stay in step with the journal open in another tab.
  useEffect(() => {
    const onStorage = (e) => (e.key === journalKey(uid) || e.key === null) && setDays(load(uid))
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [uid])

  useEffect(() => {
    if (!uid) return
    let alive = true
    let busy = false
    let timer
    async function run() {
      clearTimeout(timer)
      if (busy) { timer = setTimeout(run, 500); return }
      busy = true
      try {
        await sync(uid)
        if (!alive) return
        setDays(load(uid))
        setStatus(hasPending(uid) ? 'syncing' : 'saved')
      } catch (e) {
        if (!alive) return
        if (e.message !== 'signin') console.error('Sync failed:', e)
        setStatus(!navigator.onLine ? 'offline' : e.message === 'signin' ? 'signin' : 'error')
      } finally {
        busy = false
      }
    }
    syncSoon.current = () => {
      setStatus('syncing')
      clearTimeout(timer)
      timer = setTimeout(run, 800)
    }
    // Closing a tab that forgets everything would lose changes that aren't sent yet.
    const warn = (e) => { if (thisTabOnly() && hasPending(uid)) e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    run()
    const every = setInterval(() => document.visibilityState === 'visible' && run(), 60000)
    window.addEventListener('online', run)
    document.addEventListener('visibilitychange', run)
    return () => {
      alive = false
      clearTimeout(timer)
      clearInterval(every)
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('online', run)
      document.removeEventListener('visibilitychange', run)
    }
  }, [uid])

  function change(fn) {
    const before = load(uid)
    const next = clean(fn(before))
    const unsent = uid && read(pendingKey(uid))
    try {
      if (uid) addPending(uid, difference(before, next))
      write(journalKey(uid), JSON.stringify(next))
      setDays(next)
      setError('')
      syncSoon.current?.()
      return true
    } catch {
      if (uid) try { write(pendingKey(uid), unsent || '{}') } catch { /* still full */ }
      setError('Your last change could not be saved because storage is full or blocked. Save a backup now.')
      return false
    }
  }

  return { days, change, error, status }
}
