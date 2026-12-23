import { useState } from 'react'
import { explain } from './Account.jsx'
import { supabase } from './sync.js'
import { THEMES, applyTheme, currentTheme } from './themes.js'

export function Avatar({ user }) {
  return <span className="avatar" aria-hidden="true">{[...(user.name || user.email || '?')][0].toUpperCase()}</span>
}

// Name and theme are kept in the Supabase account, so they follow you to every device.
export function Settings({ user, onSignOut }) {
  const savedName = user.name || ''
  const [name, setName] = useState(savedName)
  const [saving, setSaving] = useState(false)
  const [nameNote, setNameNote] = useState('')
  const [theme, setTheme] = useState(currentTheme)
  const [themeNote, setThemeNote] = useState('')
  const [leaving, setLeaving] = useState(false)

  // Changes made on another device arrive through the account. Don't replace a name being typed.
  const [seen, setSeen] = useState({ name: savedName, theme: user.theme })
  if (savedName !== seen.name || user.theme !== seen.theme) {
    setSeen({ name: savedName, theme: user.theme })
    if (name === seen.name) setName(savedName)
    if (user.theme && user.theme !== seen.theme) setTheme(user.theme)
  }

  async function saveName(e) {
    e.preventDefault()
    setSaving(true)
    setNameNote('')
    const { error } = await supabase.auth.updateUser({ data: { name: name.trim() } })
    setSaving(false)
    setNameNote(error ? `Your name wasn’t saved. ${explain(error)}` : 'Saved.')
    if (!error) setName(name.trim())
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
          <Avatar user={user} />
          <div>
            <h2>{user.name || 'Your profile'}</h2>
            <p>{user.email}</p>
          </div>
        </div>
        <form onSubmit={saveName}>
          <label htmlFor="name">Name</label>
          <div>
            <input id="name" value={name} maxLength={60} autoComplete="name" placeholder="What should we call you?"
              onChange={(e) => { setName(e.target.value); setNameNote('') }} />
            <button className="solid" disabled={saving || name.trim() === savedName}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
          <p role="status">{nameNote}</p>
        </form>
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
