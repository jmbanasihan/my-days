import { useState } from 'react'
import { explain } from './Account.jsx'
import { AVATARS } from './avatars.jsx'
import { Modal } from './Modal.jsx'
import { supabase } from './sync.js'
import { THEMES, applyTheme, currentTheme } from './themes.js'
import { card, dialogButtons, dialogLabel, hiddenRadio, iconButton, solid } from './ui.js'

const section = `${card} grid justify-items-start gap-3.5 p-[clamp(18px,3vw,30px)]`

// The chosen picture, or the first letter of the name.
export function Avatar({ user, picture = user.avatar, className = 'size-[30px]' }) {
  const circle = `grid flex-none place-items-center rounded-full bg-accent font-[750] text-on-accent ${className}`
  if (!Object.hasOwn(AVATARS, picture || '')) {
    return <span className={circle} aria-hidden="true">{[...(user.name || user.email || '?')][0].toUpperCase()}</span>
  }
  const [, color, drawing] = AVATARS[picture]
  return <span className={circle} aria-hidden="true"><svg className="size-full rounded-full" viewBox="0 0 40 40" style={{ background: color }}>{drawing}</svg></span>
}

function NameForm({ id, saved, onSaved, onCancel }) {
  const [name, setName] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ data: { display_name: name.trim() } })
    setSaving(false)
    if (error) setError(`Your name wasn’t saved. ${explain(error)}`)
    else onSaved()
  }

  return (
    <form className="grid w-full gap-2.5" onSubmit={save}>
      <label htmlFor={id} className={onCancel ? dialogLabel : 'mb-1.5 block font-[650]'}>Name</label>
      <input id={id} value={name} maxLength={60} autoComplete="name" placeholder="What should we call you?"
        onChange={(e) => { setName(e.target.value); setError('') }} />
      {error && <p role="alert" className="text-accent">{error}</p>}
      <div className={onCancel ? dialogButtons : 'flex gap-2'}>
        {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
        <button className={solid} disabled={saving || !name.trim() || name.trim() === saved}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  )
}

function AvatarForm({ user, onSaved, onCancel }) {
  const saved = Object.hasOwn(AVATARS, user.avatar || '') ? user.avatar : ''
  const [picture, setPicture] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ data: { avatar: picture } })
    setSaving(false)
    if (error) setError(`Your avatar wasn’t saved. ${explain(error)}`)
    else onSaved()
  }

  return (
    <form className="grid gap-2.5" onSubmit={save}>
      <div className="mt-1 mb-2 grid grid-cols-4 justify-items-center gap-x-2 gap-y-4" role="radiogroup" aria-labelledby="modal-title">
        {[['', 'Letter'], ...Object.entries(AVATARS).map(([id, [label]]) => [id, label])].map(([id, label]) => (
          <label key={id} title={label} className="relative cursor-pointer rounded-full">
            <input className={hiddenRadio} type="radio" name="avatar" value={id} aria-label={label} checked={picture === id} onChange={() => { setPicture(id); setError('') }} />
            <Avatar user={user} picture={id}
              className="size-[58px] text-[27px] outline-ink peer-checked:outline-4 peer-checked:outline-offset-3 peer-focus-visible:shadow-[0_0_0_3px_var(--paper),0_0_0_11px_var(--mid)]" />
          </label>
        ))}
      </div>
      {error && <p role="alert" className="text-accent">{error}</p>}
      <div className={dialogButtons}>
        <button type="button" onClick={onCancel}>Cancel</button>
        <button className={solid} disabled={saving || picture === saved}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  )
}

// Name, avatar and theme are kept in the Supabase account, so they follow you to every device.
function DeleteAccount({ onDelete, onBackup, close }) {
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    setDeleting(true)
    setError('')
    const problem = await onDelete()
    if (!problem) return // signed out, so this is gone
    setDeleting(false)
    setError(`Your account wasn’t deleted. ${explain(problem)}`)
  }

  return (
    <form className="grid gap-2.5" onSubmit={submit}>
      <p>This deletes your account and <b>all your entries on every device</b>. It can’t be undone.</p>
      {onBackup && (
        <p>Want to keep a copy? <button type="button" className="inline min-h-0 bg-transparent p-0 underline underline-offset-[3px] shadow-none hover:decoration-2" disabled={deleting} onClick={() => { close(); onBackup() }}>Save a backup first</button></p>
      )}
      <label htmlFor="delete-check" className={dialogLabel}>Type DELETE to confirm</label>
      <input id="delete-check" value={typed} autoComplete="off" autoCapitalize="characters" spellCheck="false" onChange={(e) => setTyped(e.target.value)} />
      {error && <p role="alert" className="text-accent">{error}</p>}
      <div className={dialogButtons}>
        <button type="button" disabled={deleting} onClick={close}>Cancel</button>
        <button className={solid} disabled={deleting || typed.trim().toUpperCase() !== 'DELETE'}>{deleting ? 'Deleting…' : 'Delete my account'}</button>
      </div>
    </form>
  )
}

export function Settings({ user, onSignOut, onDelete, onBackup }) {
  const savedName = user.name || ''
  const [editing, setEditing] = useState(null) // the open pop-up: 'name', 'avatar', 'everywhere' or 'delete'
  const [note, setNote] = useState('')
  const [theme, setTheme] = useState(currentTheme)
  const [themeNote, setThemeNote] = useState('')
  const [leaving, setLeaving] = useState(false)

  // A theme changed on another device arrives through the account.
  const [seen, setSeen] = useState(user.theme)
  if (user.theme !== seen) {
    setSeen(user.theme)
    if (user.theme) setTheme(user.theme)
  }

  async function pick(id) {
    setTheme(id)
    applyTheme(id)
    setThemeNote('')
    const { error } = await supabase.auth.updateUser({ data: { theme: id } })
    if (error) setThemeNote(`This color is only on this device for now. ${explain(error)}`)
  }

  async function leave(everywhere) {
    setLeaving(true)
    await onSignOut(everywhere)
    setLeaving(false)
  }

  return (
    <div className="mx-auto grid max-w-[780px] gap-5">
      <section className={section}>
        <div className="flex max-w-full items-center gap-4 wrap-anywhere">
          <button className="relative flex-none rounded-full p-0" aria-label="Change your avatar" title="Change your avatar" onClick={() => { setNote(''); setEditing('avatar') }}>
            <Avatar user={user} className="size-16 text-[30px]" />
            <i className="absolute -right-[5px] -bottom-[5px] grid size-7 place-items-center rounded-full bg-ink text-card ring-3 ring-card"><Pencil className="size-[15px]" /></i>
          </button>
          <div>
            <div className="flex items-center gap-1.5">
              <h2>{savedName || 'Your profile'}</h2>
              {savedName && (
                <button className={iconButton} aria-label="Change your name" title="Change your name" onClick={() => { setNote(''); setEditing('name') }}><Pencil /></button>
              )}
            </div>
            <p>{user.email}</p>
          </div>
        </div>
        {!savedName && <NameForm id="name" saved="" onSaved={() => setNote('Name saved.')} />}
        {editing === 'name' && (
          <Modal title="Change your name" onClose={() => setEditing(null)}>
            {(close) => <NameForm id="edit-name" saved={savedName} onSaved={() => { setNote('Name changed.'); close() }} onCancel={close} />}
          </Modal>
        )}
        {editing === 'avatar' && (
          <Modal title="Choose your avatar" onClose={() => setEditing(null)}>
            {(close) => <AvatarForm user={user} onSaved={() => { setNote('Avatar changed.'); close() }} onCancel={close} />}
          </Modal>
        )}
        <p role="status" className="empty:hidden">{note}</p>
        <dl className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2">
          <dt className="font-[650]">Email</dt><dd className="wrap-anywhere">{user.email}</dd>
          <dt className="font-[650]">Account created</dt>
          <dd className="wrap-anywhere">{user.created ? new Date(user.created).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : 'Shown once you’re online'}</dd>
        </dl>
      </section>

      <section className={section}>
        <fieldset className="w-full">
          <legend className="mb-4"><h2>Color theme</h2></legend>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-x-2.5 gap-y-4.5">
            {THEMES.map(([id, label]) => (
              <label key={id} className="relative grid cursor-pointer justify-items-center gap-2 rounded-xl text-center outline-ink has-checked:font-[750] has-focus-visible:outline-3 has-focus-visible:outline-offset-6">
                <input className={hiddenRadio} type="radio" name="theme" value={id} checked={theme === id} onChange={() => pick(id)} />
                <span data-theme={id} aria-hidden="true"
                  className="relative size-16 overflow-hidden rounded-full bg-page ring-2 ring-mid peer-checked:outline-4 peer-checked:outline-offset-5">
                  <i className="absolute bottom-0 left-0 size-1/2 bg-card" /><i className="absolute right-0 bottom-0 size-1/2 bg-accent" />
                </span>
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <p role="status" className="empty:hidden">{themeNote}</p>
      </section>

      <section className={section}>
        <h2>Sign out</h2>
        <p>Your entries stay in your account. Sign in again any time to see them.</p>
        <div className="flex flex-wrap gap-2">
          <button className={solid} disabled={leaving} onClick={() => leave(false)}>{leaving ? 'Signing out…' : 'Sign out'}</button>
          <button disabled={leaving} onClick={() => setEditing('everywhere')}>Sign out everywhere</button>
        </div>
        {editing === 'everywhere' && (
          <Modal title="Sign out everywhere?" onClose={() => setEditing(null)}>
            {(close) => (
              <>
                <p>This signs you out on all your devices, including this one. A device that’s offline signs out once it’s back online, and it can take up to an hour.</p>
                <div className={`${dialogButtons} pt-2.5`}>
                  <button onClick={close}>Cancel</button>
                  <button className={solid} onClick={() => { close(); leave(true) }}>Sign out everywhere</button>
                </div>
              </>
            )}
          </Modal>
        )}
      </section>

      <section className={section}>
        <h2>Delete my account</h2>
        <p>Removes your account and all its entries for good.</p>
        <button onClick={() => setEditing('delete')}>Delete my account</button>
        {editing === 'delete' && (
          <Modal title="Delete your account?" onClose={() => setEditing(null)}>
            {(close) => <DeleteAccount onDelete={onDelete} onBackup={onBackup} close={close} />}
          </Modal>
        )}
      </section>
    </div>
  )
}

const Pencil = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 0l.5.5a2.100 2.100 0 0 1 0 3L8.500 19z M14.500 6l3.500 3.500" />
  </svg>
)
