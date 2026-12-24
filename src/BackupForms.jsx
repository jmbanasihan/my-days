import { useState } from 'react'
import { lock, unlock } from './backup.js'
import { Modal } from './Modal.jsx'
import { PasswordField } from './PasswordField.jsx'
import { dialogButtons, solid } from './ui.js'

const MIN_PASSWORD = 12
// Its own name, so a password manager doesn't mix it up with the journal's sign-in.
const Name = () => <input type="text" autoComplete="username" value="My days backup" readOnly hidden />

const CHOICES = [
  [true, 'With a password', 'Only someone with the password can open it.'],
  [false, 'Without a password', 'Anyone who gets the file can read it.'],
]

export function SaveBackup({ days, onSave, onClose }) {
  const [locked, setLocked] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Modal title="Save a backup" onClose={onClose}>
      {(close) => {
        async function submit(e) {
          e.preventDefault()
          if (!locked) {
            onSave(JSON.stringify(days, null, 2), false)
            close()
            return
          }
          const form = new FormData(e.currentTarget)
          if (form.get('backup-password') !== form.get('backup-again')) { setError('Those passwords don’t match.'); return }
          setBusy(true)
          setError('')
          try {
            onSave(await lock(days, form.get('backup-password')), true)
            close()
          } catch {
            setError('The backup could not be made. Nothing was saved.')
            setBusy(false)
          }
        }
        return (
          <form className="grid gap-2.5" onSubmit={submit}>
            <fieldset className="grid gap-2" disabled={busy}>
              <legend className="mb-2.5">How do you want to save it?</legend>
              {CHOICES.map(([value, label, hint]) => (
                <label key={label} className="flex cursor-pointer items-start gap-3 rounded-[14px] p-3.5 ring-1 ring-mid ring-inset has-checked:ring-3 has-checked:ring-ink">
                  <input className="m-0 mt-0.5 size-5 min-h-5 flex-none accent-ink" type="radio" name="kind" checked={locked === value} onChange={() => { setLocked(value); setError('') }} />
                  <span><b className="block">{label}</b>{hint}</span>
                </label>
              ))}
            </fieldset>
            {locked && (
              <>
                <Name />
                <PasswordField name="backup-password" label="Backup password" autoComplete="new-password" minLength={MIN_PASSWORD} aria-describedby="backup-hint" />
                <p id="backup-hint">At least {MIN_PASSWORD} characters. <b>It can’t be reset,</b> so if you forget it, the file can’t be opened.</p>
                <PasswordField name="backup-again" label="Type it again" autoComplete="new-password" />
              </>
            )}
            {error && <p role="alert" className="text-accent">{error}</p>}
            <div className={dialogButtons}>
              <button type="button" onClick={close}>Cancel</button>
              <button className={solid} disabled={busy}>{busy ? 'One moment…' : 'Save backup'}</button>
            </div>
          </form>
        )
      }}
    </Modal>
  )
}

export function OpenBackup({ file, onOpen, onClose }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Modal title="Open your backup" onClose={onClose}>
      {(close) => {
        async function submit(e) {
          e.preventDefault()
          const password = new FormData(e.currentTarget).get('backup-password')
          setBusy(true)
          setError('')
          let days
          try {
            days = await unlock(file, password)
          } catch {
            setError('That password didn’t open this backup. Check it and try again.')
            setBusy(false)
            return
          }
          onOpen(days)
          close()
        }
        return (
          <form className="grid gap-2.5" onSubmit={submit}>
            <p>Type the password you chose when you saved this file.</p>
            <Name />
            <PasswordField name="backup-password" label="Backup password" autoComplete="current-password" />
            {error && <p role="alert" className="text-accent">{error}</p>}
            <div className={dialogButtons}>
              <button type="button" onClick={close}>Cancel</button>
              <button className={solid} disabled={busy}>{busy ? 'One moment…' : 'Restore'}</button>
            </div>
          </form>
        )
      }}
    </Modal>
  )
}
