import { useState } from 'react'
import { dialogLabel, iconButton } from './ui.js'

// A labelled password box with an eye button to show what was typed.
export function PasswordField({ name, label, ...input }) {
  const [show, setShow] = useState(false)
  return (
    <>
      <label htmlFor={name} className={dialogLabel}>{label}</label>
      <span className="relative">
        <input id={name} name={name} className="pr-[52px] [&::-ms-reveal]:hidden" type={show ? 'text' : 'password'} required {...input} />
        <button type="button" className={`${iconButton} absolute top-px right-0.5`} aria-label="Show password" aria-pressed={show} title={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>
          <Eye open={show} />
        </button>
      </span>
    </>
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
