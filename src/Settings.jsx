import { useEffect, useRef, useState } from 'react'
import { explain } from './Account.jsx'
import { AVATARS } from './avatars.jsx'
import { supabase } from './sync.js'
import { THEMES, applyTheme, currentTheme } from './themes.js'

// The chosen picture, or the first letter of the name.
export function Avatar({ user, picture = user.avatar }) {
  if (!Object.hasOwn(AVATARS, picture || '')) {
    return <span className="avatar" aria-hidden="true">{[...(user.name || user.email || '?')][0].toUpperCase()}</span>
  }
  const [, color, drawing] = AVATARS[picture]
  return <span className="avatar" aria-hidden="true"><svg viewBox="0 0 40 40" style={{ background: color }}>{drawing}</svg></span>
}

function NameForm({ id, saved, onSaved, onCancel }) {
  const [name, setName] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ data: { name: name.trim() } })
    setSaving(false)
    if (error) setError(`Your name wasn’t saved. ${explain(error)}`)
    else onSaved()
  }

  return (
    <form onSubmit={save}>
      <label htmlFor={id}>Name</label>
      <input id={id} value={name} maxLength={60} autoComplete="name" placeholder="What should we call you?"
        onChange={(e) => { setName(e.target.value); setError('') }} />
      {error && <p role="alert">{error}</p>}
      <div>
        {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
        <button className="solid" disabled={saving || !name.trim() || name.trim() === saved}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  )
}

function Modal({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    if (ref.current.open) return
    ref.current.showModal()
    const field = ref.current.querySelector('input:checked, input:not([type=radio])')
    field?.focus()
    if (field?.type === 'text') field.select()
  }, [])
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="modal-title">
      <h2 id="modal-title">{title}</h2>
      {children(() => ref.current?.close())}
    </dialog>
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
    <form onSubmit={save}>
      <div className="avatars" role="radiogroup" aria-labelledby="modal-title">
        {[['', 'Letter'], ...Object.entries(AVATARS).map(([id, [label]]) => [id, label])].map(([id, label]) => (
          <label key={id} title={label}>
            <input type="radio" name="avatar" value={id} aria-label={label} checked={picture === id} onChange={() => { setPicture(id); setError('') }} />
            <Avatar user={user} picture={id} />
          </label>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div>
        <button type="button" onClick={onCancel}>Cancel</button>
        <button className="solid" disabled={saving || picture === saved}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </form>
  )
}

// Name, avatar and theme are kept in the Supabase account, so they follow you to every device.
export function Settings({ user, onSignOut }) {
  const savedName = user.name || ''
  const [editing, setEditing] = useState(null) // 'name' or 'avatar'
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

  return (
    <div className="settings">
      <section>
        <div className="who">
          <button className="change-avatar" aria-label="Change your avatar" title="Change your avatar" onClick={() => { setNote(''); setEditing('avatar') }}>
            <Avatar user={user} /><i><Pencil /></i>
          </button>
          <div>
            <div className="name">
              <h2>{savedName || 'Your profile'}</h2>
              {savedName && (
                <button aria-label="Change your name" title="Change your name" onClick={() => { setNote(''); setEditing('name') }}><Pencil /></button>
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
        <p role="status">{note}</p>
        <dl>
          <dt>Email</dt><dd>{user.email}</dd>
          <dt>Account created</dt>
          <dd>{user.created ? new Date(user.created).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : 'Shown once you’re online'}</dd>
        </dl>
      </section>

      <section>
        <fieldset>
          <legend><h2>Color theme</h2></legend>
          <div className="themes">
            {THEMES.map(([id, label]) => (
              <label key={id}>
                <input type="radio" name="theme" value={id} checked={theme === id} onChange={() => pick(id)} />
                <span className="swatch" data-theme={id} aria-hidden="true"><i /><i /></span>
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <p role="status">{themeNote}</p>
      </section>

      <section>
        <h2>Sign out</h2>
        <p>Your entries stay in your account. Sign in again any time to see them.</p>
        <button className="solid" disabled={leaving} onClick={async () => { setLeaving(true); await onSignOut(); setLeaving(false) }}>
          {leaving ? 'Signing out…' : 'Sign out'}
        </button>
      </section>
    </div>
  )
}

const Pencil = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3 0l.5.5a2.100 2.100 0 0 1 0 3L8.500 19z M14.500 6l3.500 3.500" />
  </svg>
)
