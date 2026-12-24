import { useEffect, useRef, useState } from 'react'
import { PasswordField } from './PasswordField.jsx'
import { forget, sessionOwner, signInWithGoogle, supabase } from './sync.js'
import { readUser, staySignedIn, writeUser } from './storage.js'
import { applyTheme } from './themes.js'
import { dialog, dialogButtons, dialogLabel, solid } from './ui.js'

const profile = (u) => ({ id: u.id, email: u.email, created: u.created_at, name: u.user_metadata?.display_name || u.user_metadata?.name || '', avatar: u.user_metadata?.avatar || '', theme: u.user_metadata?.theme })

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
        forget(readUser()?.id)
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

// "Forgot password?" is off until Supabase can send the code by email (README, step 4).
const CAN_RESET = false
const MIN_PASSWORD = 12
const MESSAGES = {
  invalid_credentials: 'That email and password don’t match.',
  otp_expired: 'That code is wrong or has expired. Check it, or ask for a new one.',
  weak_password: 'That password is too easy to guess. Try a longer one.',
  same_password: 'That’s your current password. Choose a new one.',
  signup_disabled: 'No journal uses that Google account’s email. Choose the Google account with the same email as your journal.',
  access_denied: 'Google sign-in was cancelled.',
  google_unfinished: 'Google sign-in didn’t finish. Please try again.',
  PGRST202: 'Deleting accounts isn’t set up in Supabase yet.', // supabase/delete-account.sql
  over_email_send_rate_limit: 'Too many emails were sent. Wait a while, then try again.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes, then try again.',
}
export const explain = (e) => MESSAGES[e.code] || (e.status ? e.message : 'Could not reach Supabase. Check your internet connection.')
const ok = ({ error }) => { if (error) throw error }

const link = 'justify-self-end bg-transparent px-0 py-2 underline underline-offset-[3px] shadow-none hover:decoration-2'
const TITLES = { signin: 'Sign in', email: 'Reset your password', code: 'Check your email', password: 'Choose a new password', done: 'Password changed' }

// Sign in, or: email > code from that email > new password. Passwords go straight to
// Supabase over HTTPS, which stores only a salted bcrypt hash. This app never keeps them.
// "problem" is an error from coming back from Google.
export function SignIn({ problem, onClose }) {
  const ref = useRef(null)
  const [step, setStep] = useState('signin')
  const [email, setEmail] = useState('')
  const [stay, setStay] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(() => (problem ? explain(problem) : ''))
  const [note, setNote] = useState('')
  useEffect(() => { if (!ref.current.open) ref.current.showModal() }, [])
  // Move focus to the new step's first field.
  useEffect(() => { ref.current.querySelector('input:not([hidden]), button')?.focus() }, [step])

  function go(next) {
    setError('')
    setNote('')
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

  const google = () => attempt(async () => {
    if (!navigator.onLine) throw new Error('offline')
    staySignedIn(stay)
    ok(await signInWithGoogle())
  })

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

        {step === 'signin' && (
          <>
            <button type="button" className="mt-1 justify-center gap-3 bg-white font-[650] text-[#1f1f1f] ring-1 ring-mid ring-inset" disabled={busy} onClick={google}><GoogleLogo /> Continue with Google</button>
            <p className="mt-1.5 -mb-1 flex items-center gap-3 before:h-px before:flex-1 before:bg-mid after:h-px after:flex-1 after:bg-mid">or use your password</p>
          </>
        )}
        {(step === 'signin' || step === 'email') && (
          <>
            <label htmlFor="email" className={dialogLabel}>Email</label>
            <input id="email" name="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </>
        )}
        {step === 'signin' && <PasswordField name="password" label="Password" autoComplete="current-password" />}
        {step === 'signin' && (
          <>
            <span className="-mt-1 flex flex-wrap items-center justify-between gap-x-3">
              <label className="flex min-h-11 cursor-pointer items-center gap-[9px]"><input className="m-0 size-5 min-h-5 flex-none accent-ink" type="checkbox" checked={stay} onChange={(e) => setStay(e.target.checked)} /> Stay signed in</label>
              {CAN_RESET && <button type="button" className={link} onClick={() => go('email')}>Forgot password?</button>}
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
            <PasswordField name="new-password" label="New password" autoComplete="new-password" minLength={MIN_PASSWORD} />
          </>
        )}

        {error && <p role="alert" className="text-accent">{error}</p>}
        {note && <p role="status">{note}</p>}
        <div className={dialogButtons}>
          {step !== 'done' && <button type="button" onClick={onClose}>Cancel</button>}
          <button className={solid} disabled={busy}>{busy ? 'One moment…' : button}</button>
        </div>
        {step === 'signin' && (
          <p className="mt-2 border-t border-mid pt-3.5 text-center text-[15px]">
            <a className="underline underline-offset-[3px] hover:decoration-2" href="./privacy.html" target="_blank">See how your data is handled</a>
          </p>
        )}
      </form>
    </dialog>
  )
}

// Google asks for its logo to keep these colors.
const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z" />
    <path fill="#4285F4" d="M46.980 24.550c0-1.570-.150-3.090-.380-4.550H24v9.020h12.940c-.580 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z" />
    <path fill="#FBBC05" d="M10.530 28.590c-.480-1.450-.760-2.990-.760-4.590s.270-3.140.760-4.590l-7.980-6.190C.920 16.460 0 20.120 0 24s.920 7.540 2.560 10.780l7.970-6.190z" />
    <path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z" />
  </svg>
)
