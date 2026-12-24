import { useEffect, useRef, useState } from 'react'
import { hasPending, sessionOwner, supabase } from './sync.js'
import { erase, journalKey, readUser, staySignedIn, writeUser } from './storage.js'
import { applyTheme } from './themes.js'
import { dialog, dialogButtons, dialogLabel, iconButton, solid } from './ui.js'

const profile = (u) => ({ id: u.id, email: u.email, created: u.created_at, name: u.user_metadata?.name || '', avatar: u.user_metadata?.avatar || '', theme: u.user_metadata?.theme })

export function useUser() {
  const [user, setUser] = useState(() => (supabase ? readUser() : null))
  useEffect(() => {
    if (!supabase) return
    function accept(account) {
      const next = profile(account)
      const old = readUser()
      writeUser(next)
      if (next.theme && next.theme !== old?.theme) applyTheme(next.theme)
      setUser((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
    }
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Ignore news from a tab that signed in or out just for itself.
      if (sessionOwner() !== session?.user.id) return
      if (session) {
        // The other events repeat this browser's saved copy, which can be older than the account.
        if (session.user.id !== readUser()?.id || event === 'USER_UPDATED') accept(session.user)
        else setUser((now) => now || readUser()) // another tab signed in and saved it first
      } else if (event === 'SIGNED_OUT') {
        // Also happens when another device chose "Sign out everywhere", so leave no copy here.
        // Changes that were never sent are the exception: they'd be lost.
        const uid = readUser()?.id
        if (uid && !hasPending(uid)) erase(journalKey(uid))
        writeUser(null)
        setUser(null)
      }
      // Any other missing session can just mean "offline", so the journal stays open.
    })
    // Pick up a name, avatar or theme changed on another device.
    if (readUser()) supabase.auth.getUser().then(({ data }) => data.user && data.user.id === readUser()?.id && accept(data.user))
    return () => data.subscription.unsubscribe()
  }, [])
  return user
}

const MIN_PASSWORD = 12
const MESSAGES = {
  invalid_credentials: 'That email and password don’t match.',
  otp_expired: 'That code is wrong or has expired. Check it, or ask for a new one.',
  weak_password: 'That password is too easy to guess. Try a longer one.',
  same_password: 'That’s your current password. Choose a new one.',
  over_email_send_rate_limit: 'Too many emails were sent. Wait a while, then try again.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes, then try again.',
}
export const explain = (e) => MESSAGES[e.code] || (e.status ? e.message : 'Could not reach Supabase. Check your internet connection.')
const ok = ({ error }) => { if (error) throw error }

const link = 'justify-self-end bg-transparent px-0 py-2 underline underline-offset-[3px] shadow-none hover:decoration-2'
const TITLES = { signin: 'Sign in', email: 'Reset your password', code: 'Check your email', password: 'Choose a new password', done: 'Password changed' }

// Sign in, or: email > code from that email > new password. Passwords go straight to
// Supabase over HTTPS, which stores only a salted bcrypt hash. This app never keeps them.
export function SignIn({ onClose }) {
  const ref = useRef(null)
  const [step, setStep] = useState('signin')
  const [email, setEmail] = useState('')
  const [show, setShow] = useState(false)
  const [stay, setStay] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => { if (!ref.current.open) ref.current.showModal() }, [])
  // Move focus to the new step's first field.
  useEffect(() => { ref.current.querySelector('input:not([hidden]), button')?.focus() }, [step])

  function go(next) {
    setError('')
    setNote('')
    setShow(false)
    setStep(next)
  }

  async function attempt(work) {
    setBusy(true)
    setError('')
    setNote('')
    try { await work() } catch (e) { setError(explain(e)) } finally { setBusy(false) }
  }

  const sendCode = async () => ok(await supabase.auth.resetPasswordForEmail(email.trim()))

  function submit(e) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    attempt(async () => {
      if (step === 'signin') {
        staySignedIn(stay)
        ok(await supabase.auth.signInWithPassword({ email: email.trim(), password: form.get('password') }))
        onClose()
      } else if (step === 'email') {
        await sendCode()
        go('code')
      } else if (step === 'code') {
        staySignedIn(stay)
        ok(await supabase.auth.verifyOtp({ email: email.trim(), token: form.get('code').replace(/\D/g, ''), type: 'recovery' }))
        go('password')
      } else if (step === 'password') {
        ok(await supabase.auth.updateUser({ password: form.get('new-password') }))
        go('done')
        // Anyone still signed in with the old password has to sign in again.
        const { error } = await supabase.auth.signOut({ scope: 'others' })
        if (error) setNote('Your other devices could not be signed out. They may stay signed in.')
      } else onClose()
    })
  }

  const passwordField = (name, label, autoComplete, minLength) => (
    <>
      <label htmlFor={name} className={dialogLabel}>{label}</label>
      <span className="relative">
        <input key={name} id={name} name={name} className="pr-[52px] [&::-ms-reveal]:hidden" type={show ? 'text' : 'password'} autoComplete={autoComplete} minLength={minLength} required />
        <button type="button" className={`${iconButton} absolute top-px right-0.5`} aria-label="Show password" aria-pressed={show} title={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
          <Eye open={show} />
        </button>
      </span>
    </>
  )
  const button = { signin: 'Sign in', email: 'Send code', code: 'Continue', password: 'Save password', done: 'Done' }[step]

  return (
    <dialog ref={ref} className={dialog} onClose={onClose} aria-labelledby="signin-title">
      <form className="grid gap-2.5" onSubmit={submit}>
        <h2 id="signin-title">{TITLES[step]}</h2>
        {step === 'signin' && <p>Your journal will sync to every device you sign in on.</p>}
        {step === 'email' && <p>We’ll email you a code to prove it’s you.</p>}
        {step === 'code' && <p>If {email.trim()} has an account, a code is on its way. It can take a minute, so check spam too.</p>}
        {step === 'password' && <p>Use at least {MIN_PASSWORD} characters. A few random words works well.</p>}
        {step === 'done' && <p>You’re signed in with your new password.</p>}

        {(step === 'signin' || step === 'email') && (
          <>
            <label htmlFor="email" className={dialogLabel}>Email</label>
            <input id="email" name="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </>
        )}
        {step === 'signin' && passwordField('password', 'Password', 'current-password')}
        {step === 'signin' && (
          <>
            <span className="-mt-1 flex flex-wrap items-center justify-between gap-x-3">
              <label className="flex min-h-11 cursor-pointer items-center gap-[9px]"><input className="m-0 size-5 min-h-5 flex-none accent-ink" type="checkbox" checked={stay} onChange={(e) => setStay(e.target.checked)} /> Stay signed in</label>
              <button type="button" className={link} onClick={() => go('email')}>Forgot password?</button>
            </span>
            {!stay && <p role="status">You’ll be signed out when you close this tab. Best for a shared computer.</p>}
          </>
        )}
        {step === 'code' && (
          <>
            <label htmlFor="code" className={dialogLabel}>Code</label>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\s*(\d\s*){6,10}" title="The digits from the email" required />
            <button type="button" className={`${link} -mt-1.5`} disabled={busy} onClick={() => attempt(async () => { await sendCode(); setNote('A new code was sent. Only the newest one works.') })}>Send a new code</button>
          </>
        )}
        {step === 'password' && (
          <>
            <input type="email" autoComplete="username" value={email} readOnly hidden />
            {passwordField('new-password', 'New password', 'new-password', MIN_PASSWORD)}
          </>
        )}

        {error && <p role="alert" className="text-accent">{error}</p>}
        {note && <p role="status">{note}</p>}
        <div className={dialogButtons}>
          {step !== 'done' && <button type="button" onClick={onClose}>Cancel</button>}
          <button className={solid} disabled={busy}>{busy ? 'One moment…' : button}</button>
        </div>
      </form>
    </dialog>
  )
}

// Crossed out while the password is hidden.
const Eye = ({ open }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
    {!open && <path d="M4 3.500l16 17" />}
  </svg>
)
