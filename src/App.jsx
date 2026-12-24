import { useEffect, useRef, useState } from 'react'
import { SignIn, useUser } from './Account.jsx'
import { isLocked } from './backup.js'
import { OpenBackup, SaveBackup } from './BackupForms.jsx'
import { Modal } from './Modal.jsx'
import { Avatar, Settings } from './Settings.jsx'
import { clean, load, merge } from './journal.js'
import { useJournal } from './useJournal.js'
import { makeSample } from './sample.js'
import { format, longDate, monthDays, monthName, periodName, todayKey, toDate } from './dates.js'
import { ADOPTED, erase, journalKey, read, saveBackup, write } from './storage.js'
import { deleteAccount, googleProblem, signOut, supabase } from './sync.js'
import { card, dialogButtons, solid } from './ui.js'

// Days: things written on a day. Lists: lists for a whole month or year, no dates needed.
const TABS = ['Days', 'Lists', 'Search']
const DAY_VIEWS = ['Grid', 'Rows', 'Overview']
const wide = 'mx-auto max-w-[1320px] px-[max(16px,3vw)] py-5'
const split = 'grid grid-cols-[minmax(0,1fr)_minmax(320px,400px)] items-start gap-7 narrow:grid-cols-[minmax(0,1fr)]'
const strip = 'flex flex-wrap items-center gap-x-4 gap-y-2 bg-ink px-[max(16px,3vw)] py-2 text-page'
const bar = 'mb-3.5 flex flex-wrap items-center gap-2'
const barTitle = 'mr-auto phone:basis-full'
const barButton = 'bg-card phone:px-3'
const week = 'grid grid-cols-7 gap-1.5 phone:gap-1'
const row = 'w-full rounded-none bg-transparent px-0 py-2.5 text-left wrap-anywhere shadow-none hover:underline'
// How big the days in the grid are, and how many bullets fit in each.
const DAY_SIZES = {
  '1x': { shown: 2, cell: 'min-h-[104px] text-[14px]', bullet: 'block truncate not-first:mt-[3px]' },
  '2x': { shown: 6, cell: 'min-h-[170px] text-[15px]', bullet: 'line-clamp-2 wrap-anywhere not-first:mt-1.5' },
  '3x': { shown: Infinity, cell: 'min-h-[260px] text-[17px]', bullet: 'block wrap-anywhere not-first:mt-2' },
}
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const tagsIn = (text) => text.toLowerCase().match(/#[\p{L}\p{N}_-]+/gu) || []

function useToday() {
  const [today, setToday] = useState(todayKey)
  useEffect(() => {
    const check = () => setToday(todayKey())
    const timer = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check) }
  }, [])
  return today
}

const SYNC = {
  syncing: 'Syncing…',
  saved: 'Synced.',
  offline: 'You’re offline. Changes are kept here and sent when you’re back.',
  signin: 'Please sign in again to keep syncing. Your changes are kept here.',
  error: 'Couldn’t sync just now. Your changes are kept here and will be sent later.',
}

export default function App() {
  const user = useUser()
  const [signingIn, setSigningIn] = useState(false)
  const [deleted, setDeleted] = useState(false) // just deleted the account, so say so
  // Coming back from Google with a problem opens the pop-up again, saying why.
  useEffect(() => { googleProblem().then((problem) => problem && setSigningIn({ problem })) }, [])
  // A new key per account starts fresh, so one journal never shows inside another.
  // The sign-in box sits outside, so it stays open while a password reset signs you in.
  return (
    <>
      <Journal key={user?.id || 'guest'} user={user} deleted={deleted} onDeleted={() => setDeleted(true)} onSignIn={() => { setDeleted(false); setSigningIn(true) }} />
      {signingIn && <SignIn problem={signingIn.problem} onClose={() => setSigningIn(false)} />}
    </>
  )
}

function Journal({ user, deleted, onDeleted, onSignIn }) {
  const journal = useJournal(user?.id)
  const [guest, setGuest] = useState(() => (user ? load() : {})) // written here before signing in
  const today = useToday()
  const [sample, setSample] = useState(null) // sample days live in memory only
  const [tab, setTab] = useState('Days')
  const [selected, setSelected] = useState(today)
  const [view, setView] = useState(() => monthOf(today))
  const [scope, setScope] = useState('Day') // which list is open: Day, Month or Year
  const [monthLayout, setMonthLayout] = useLayout('my-days-layout', DAY_VIEWS)
  const [daySize, setDaySize] = useLayout('my-days-day-size', Object.keys(DAY_SIZES))
  const bigDays = monthLayout === 'Grid' && daySize !== '1x' // the calendar gets the full width
  const [listKind, setListKind] = useLayout('my-days-list-kind', ['Year', 'Month']) // which list the Lists tab shows
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState(deleted ? { text: 'Your account and its entries were deleted.' } : null)
  const [deleting, setDeleting] = useState(null) // the bullet waiting for a yes: { day, item }
  const [saving, setSaving] = useState(false) // the Save backup pop-up
  const [lockedFile, setLockedFile] = useState(null) // a backup waiting for its password
  const dayRef = useRef(null)

  const days = sample || journal.days
  const hasEntries = Object.keys(days).length > 0
  // The list on show. Month and year lists follow the month in the calendar.
  const monthKey = `${view.y}-${String(view.m + 1).padStart(2, '0')}`
  const open = { Day: selected, Month: monthKey, Year: String(view.y) }[scope]
  const listKey = listKind === 'Month' ? monthKey : String(view.y)

  function change(fn) {
    if (!sample) return journal.change(fn)
    setSample((s) => clean(fn(s)))
    return true
  }
  const setItems = (day, fn) => change((all) => ({ ...all, [day]: fn(all[day] || []) }))

  // Changes the year without leaving the current tab.
  function showYear(k) {
    const now = monthOf(today)
    setView((v) => ({ y: Number(k), m: Number(k) === now.y ? Math.min(v.m, now.m) : v.m }))
  }

  // Opens a day in the Days tab, or a month or year in the Lists tab.
  function openList(k, scroll = true) {
    if (k.length < 10) {
      if (k.length === 4) showYear(k)
      else setView(monthOf(`${k}-01`))
      setListKind(k.length === 4 ? 'Year' : 'Month')
      setTab('Lists')
      window.scrollTo(0, 0)
      return
    }
    if (monthLayout === 'Overview') setMonthLayout('Grid') // the overview has no room for the day's list
    showBeside(k, scroll)
  }

  // Opens a day or month in the list beside the calendar.
  function showBeside(k, scroll = true) {
    if (k.length === 10) setSelected(k)
    setView(monthOf(k.length === 7 ? `${k}-01` : k))
    setScope(k.length === 7 ? 'Month' : 'Day')
    setTab('Days')
    // On a phone, or with 2x or 3x days, the list sits below the calendar, so bring it into view.
    if (scroll && (bigDays || window.matchMedia('(max-width: 860px)').matches)) {
      setTimeout(() => dayRef.current?.scrollIntoView({ block: 'start' }))
    }
  }

  function remove(day, item) {
    const index = (days[day] || []).findIndex((i) => i.id === item.id)
    if (!setItems(day, (items) => items.filter((i) => i.id !== item.id))) return
    setNotice({
      text: 'Bullet deleted.',
      undo: () => setItems(day, (items) => items.some((i) => i.id === item.id) ? items : items.toSpliced(index, 0, item)),
    })
  }

  // Adds one bullet per pasted line, with a single undo for the lot.
  function addLines(k, lines) {
    const added = lines.map((text) => ({ id: crypto.randomUUID(), text, star: false }))
    if (!setItems(k, (items) => [...items, ...added])) return
    const ids = new Set(added.map((i) => i.id))
    setNotice({
      text: `Added ${count(added.length, 'bullet')} to ${periodName(k)}.`,
      undo: () => setItems(k, (items) => items.filter((i) => !ids.has(i.id))),
    })
  }

  function surprise() {
    // Earlier days, months and years, but not the list already on screen.
    const showing = { Days: monthLayout === 'Overview' ? null : open, Lists: listKey }[tab]
    const past = Object.keys(days).filter((d) => d < today.slice(0, d.length))
    const others = past.filter((d) => d !== showing)
    if (!others.length) {
      setNotice({ text: past.length ? 'This is your only memory so far.' : 'No memories yet. Write something for an earlier day, month or year first.' })
      return
    }
    setNotice((n) => (n?.undo ? n : null))
    openList(others[Math.floor(Math.random() * others.length)])
  }

  async function leave(everywhere) {
    if (!(await signOut(user.id, everywhere))) setNotice({ text: 'Signing out needs an internet connection. You are still signed in.' })
  }

  async function removeAccount() {
    const error = await deleteAccount(user.id)
    if (error) return error
    onDeleted()
    await supabase.auth.signOut({ scope: 'local' })
  }

  function adoptGuest() {
    if (!journal.change((all) => merge(all, guest))) return
    try {
      write(ADOPTED, read(journalKey())) // a safety copy
      erase(journalKey())
    } catch { /* no room for the copy, so leave the original where it is */ }
    setGuest({})
    setNotice({ text: 'Added to your account.' })
  }

  function save(text, locked) {
    saveBackup(`my-days-${today}${locked ? '-locked' : ''}.json`, text)
    setNotice({ text: locked ? 'Backup made. Keep its password somewhere safe.' : 'Backup made. Anyone with the file can read it.' })
  }

  function addBackup(data) {
    const incoming = clean(data)
    const n = Object.keys(incoming).length
    if (!n) setNotice({ text: 'That file is not a My days backup, so nothing was changed.' })
    else if (journal.change((all) => merge(all, incoming))) setNotice({ text: `Restored ${count(n, 'list')} from the backup.` })
  }

  async function restore(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    let data = null
    try { data = JSON.parse(await file.text()) } catch { /* not a backup, which addBackup explains */ }
    if (isLocked(data)) setLockedFile(data)
    else addBackup(data)
  }

  return (
    <>
      <header className={`${wide} flex flex-wrap items-center gap-x-7 gap-y-3 phone:gap-x-2`}>
        <h1 className="flex items-center gap-[.25em] whitespace-nowrap phone:flex-[1_0_calc(100%-150px)]"><Logo /> My days</h1>
        <nav aria-label="Views" className="flex gap-1 phone:order-1 phone:gap-0">
          {TABS.map((t) => (
            <button key={t} className="bg-transparent aria-[current=page]:bg-card aria-[current=page]:font-bold phone:px-[9px] phone:text-[16px]"
              aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>
        <button className={`${solid} mr-auto phone:order-1 phone:mr-0 phone:ml-auto phone:px-[9px] phone:text-[16px]`} onClick={surprise}>Random memory</button>
        {supabase && !sample && (!user || journal.status === 'signin') && <button onClick={onSignIn}>Sign in</button>}
        {user && !sample && (
          <button className="gap-2.5 pl-2 aria-[current=page]:bg-card aria-[current=page]:font-bold" aria-current={tab === 'Settings' ? 'page' : undefined} onClick={() => setTab('Settings')}>
            <Avatar user={user} /> Settings
          </button>
        )}
      </header>

      {sample && (
        <p className={strip}>
          These are made-up sample days. Nothing here is saved.
          <button className="text-ink" onClick={() => { setSample(null); setNotice(null) }}>Back to my journal</button>
        </p>
      )}
      {user && !sample && Object.keys(guest).length > 0 && (
        <p className={strip}>
          This browser has {count(Object.keys(guest).length, 'list')} written before you signed in.
          <button className="text-ink" onClick={adoptGuest}>Add to my account</button>
        </p>
      )}
      {journal.error && <p className={strip} role="alert">{journal.error}</p>}

      <main className={wide}>
        {tab === 'Days' && monthLayout === 'Overview' && (
          <Overview {...{ days, today }} y={view.y} setLayout={setMonthLayout} onYear={showYear} onPick={openList} />
        )}
        {tab === 'Days' && monthLayout !== 'Overview' && (
          <div className={bigDays ? 'grid gap-7' : split}>
            <Month {...{ days, today, view, setView, daySize, setDaySize }} layout={monthLayout} setLayout={setMonthLayout} selected={open} onPick={showBeside} />
            <div ref={dayRef} className="grid scroll-mt-3 gap-6">
              <div className="-mb-3 grid grid-cols-3 gap-1" role="group" aria-label="List to show">
                {['Day', 'Month', 'Year'].map((s) => (
                  <button key={s} className="justify-center bg-transparent aria-pressed:bg-ink aria-pressed:font-bold aria-pressed:text-page" aria-pressed={scope === s} onClick={() => setScope(s)}>{s}</button>
                ))}
              </div>
              <List key={open} {...{ days, today }} period={open} setItems={setItems} onRemove={(day, item) => setDeleting({ day, item })}
                onAddLines={addLines} onMove={showYear}
                onTag={(t) => { setQuery(t); setTab('Search') }} />
              <LookBack days={days} period={open} onPick={scope === 'Year' ? showYear : showBeside} />
            </div>
          </div>
        )}
        {tab === 'Lists' && (
          <Lists {...{ days, today, view, setView }} kind={listKind} setKind={setListKind} period={listKey} onYear={showYear} onPick={openList}>
            <List key={listKey} page {...{ days, today }} period={listKey} setItems={setItems} onRemove={(day, item) => setDeleting({ day, item })}
              onAddLines={addLines} onTag={(t) => { setQuery(t); setTab('Search') }} />
          </Lists>
        )}
        {tab === 'Search' && <Search {...{ days, query, setQuery }} onPick={openList} />}
        {tab === 'Settings' && user && <Settings user={user} onSignOut={leave} onDelete={removeAccount} onBackup={Object.keys(journal.days).length ? () => setSaving(true) : null} />}
      </main>

      {!sample && (
        <footer className={`${wide} flex flex-wrap items-center gap-2.5`}>
          {user
            ? <p className="flex-[1_1_280px]">Signed in as {user.email}. <span role="status">{SYNC[journal.status]}</span></p>
            : <p className="flex-[1_1_280px]">Your journal is saved in this browser only. Save a backup now and then.</p>}
          <button onClick={() => setSaving(true)} disabled={!hasEntries}>Save backup</button>
          <label className="button">Restore backup
            <input className="absolute size-px min-h-0 p-0 opacity-0" type="file" accept=".json,application/json" onChange={restore} />
          </label>
          <button onClick={() => { setSample(makeSample()); setNotice(null); setTab((t) => (t === 'Settings' ? 'Days' : t)) }}>See it with sample days</button>
          <a className="px-2 py-2.5 underline underline-offset-[3px]" href="./privacy.html">Privacy</a>
        </footer>
      )}

      {saving && <SaveBackup days={journal.days} onSave={save} onClose={() => setSaving(false)} />}
      {lockedFile && <OpenBackup file={lockedFile} onOpen={addBackup} onClose={() => setLockedFile(null)} />}
      {deleting && (
        <Modal title="Delete this bullet?" onClose={() => setDeleting(null)}>
          {(close) => (
            <>
              <p className="line-clamp-4 wrap-anywhere">{deleting.item.text}</p>
              <div className={`${dialogButtons} pt-2.5`}>
                <button onClick={close}>Cancel</button>
                <button className={solid} onClick={() => { remove(deleting.day, deleting.item); close() }}>Delete</button>
              </div>
            </>
          )}
        </Modal>
      )}

      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 grid justify-items-center">
        {notice && (
          <p className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-[14px] bg-ink py-2 pr-2 pl-4.5 text-page">
            {notice.text}
            {notice.undo && <button className="text-ink" onClick={() => { notice.undo(); setNotice(null) }}>Undo</button>}
            <button className="text-ink" onClick={() => setNotice(null)}>Dismiss</button>
          </p>
        )}
      </div>
    </>
  )
}

function monthOf(day) {
  const d = toDate(day)
  return { y: d.getFullYear(), m: d.getMonth() }
}

function addMonths({ y, m }, by) {
  const d = new Date(y, m + by, 1)
  return { y: d.getFullYear(), m: d.getMonth() }
}

// Remembers the last choice on this device. It's only a preference, so failing to save is fine.
function useLayout(name, options) {
  const [layout, setLayout] = useState(() => {
    try {
      const saved = localStorage.getItem(name)
      return options.includes(saved) ? saved : options[0]
    } catch { return options[0] }
  })
  return [layout, (next) => {
    setLayout(next)
    try { localStorage.setItem(name, next) } catch { /* keep going */ }
  }]
}

function Switch({ label = 'View', className = 'phone:ml-auto', options, value, onChange }) {
  return (
    <div className={`flex gap-[3px] rounded-[14px] bg-card p-[3px] ${className}`} role="group" aria-label={label}>
      {options.map((o) => <button key={o} className="bg-card aria-pressed:bg-ink aria-pressed:text-page phone:px-3" aria-pressed={value === o} onClick={() => onChange(o)}>{o}</button>)}
    </div>
  )
}

// One month, as a calendar grid or as a list.
function Month({ days, today, selected, view, setView, layout, setLayout, daySize, setDaySize, onPick }) {
  const { y, m } = view
  const now = monthOf(today)
  const isCurrent = y === now.y && m === now.m
  return (
    <section aria-label="Month">
      <div className={bar}>
        <h2 className={barTitle}>{monthName(m)} {y}</h2>
        <button className={barButton} onClick={() => setView(addMonths(view, -1))} aria-label="Previous month">←</button>
        <button className={barButton} onClick={() => setView(addMonths(view, 1))} disabled={isCurrent} aria-label="Next month">→</button>
        <button className={barButton} onClick={() => onPick(today, false)}>Today</button>
        {/* Phones are too narrow for text inside the days. */}
        {layout === 'Grid' && <Switch label="Day size" className="phone:hidden" options={Object.keys(DAY_SIZES)} value={daySize} onChange={setDaySize} />}
        <Switch options={DAY_VIEWS} value={layout} onChange={setLayout} />
      </div>
      {layout === 'Rows'
        ? <MonthList {...{ days, today, selected, y, m, onPick }} />
        : <MonthGrid {...{ days, today, selected, y, m, daySize, onPick }} />}
    </section>
  )
}

function MonthList({ days, today, selected, y, m, onPick }) {
  const written = monthDays(y, m).filter((d) => d && days[d]).reverse() // newest first
  const month = `${y}-${String(m + 1).padStart(2, '0')}`
  const rows = days[month] ? [month, ...written] : written
  if (!rows.length) return <p className={`${card} p-5.5`}>Nothing written in {periodName(month)} yet.</p>
  return (
    <div className={`${card} p-2`}>
      {rows.map((k) => (
        <button key={k} aria-pressed={k === selected}
          className="grid w-full grid-cols-[136px_minmax(0,1fr)] items-start gap-x-4 gap-y-1 bg-transparent p-3.5 text-left not-first:mt-1 aria-pressed:bg-soft phone:grid-cols-[minmax(0,1fr)]"
          onClick={() => onPick(k)}>
          {k === month
            ? <b>Whole month</b>
            : <b><span className="inline-block min-w-[1.3em] text-[20px]">{Number(k.slice(8))}</span> {k === today ? 'Today' : format(k, { weekday: 'long' })}</b>}
          <span className="grid gap-1">
            {days[k].map((i) => (
              <span key={i.id} className={`relative pl-6 wrap-anywhere ${i.star
                ? 'font-bold'
                : 'before:absolute before:top-[.6em] before:left-1.5 before:size-1.5 before:rounded-full before:bg-ink'}`}>
                {i.star && <Star className="absolute top-[3px] left-0 size-4.5 fill-accent stroke-accent" />}{i.text}
              </span>
            ))}
          </span>
        </button>
      ))}
    </div>
  )
}

function MonthGrid({ days, today, selected, y, m, daySize, onPick }) {
  const size = DAY_SIZES[daySize]
  return (
    <>
      <div className={`${week} mb-1.5 text-center text-[15px]`} aria-hidden="true">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className={week}>
        {monthDays(y, m).map((day, i) => {
          if (!day) return <span key={i} />
          const items = days[day] || []
          const starred = items.some((x) => x.star)
          return (
            <button key={day}
              className={`group relative flex flex-col items-stretch gap-1 p-2 text-left leading-tight
                ${size.cell}
                disabled:opacity-70 disabled:inset-ring disabled:inset-ring-line aria-pressed:inset-ring-4 aria-pressed:inset-ring-ink
                phone:min-h-[54px] phone:items-center phone:gap-0 phone:px-0.5 phone:py-1.5
                ${starred ? 'bg-accent text-on-accent' : 'bg-card disabled:bg-transparent'}`}
              disabled={day > today}
              aria-pressed={day === selected} aria-current={day === today ? 'date' : undefined}
              aria-label={`${longDate(day)}, ${count(items.length, 'bullet')}${starred ? ', has a highlight' : ''}`}
              onClick={() => onPick(day)}>
              <b className="text-[18px] decoration-accent decoration-3 underline-offset-4 group-aria-[current=date]:underline">{Number(day.slice(8))}</b>
              <span className="phone:hidden">
                {[...items].sort((a, b) => b.star - a.star).slice(0, size.shown).map((x) => <span key={x.id} className={size.bullet}>{x.text}</span>)}
                {daySize === '2x' && items.length > size.shown && <span className="mt-1.5 block font-bold">+{items.length - size.shown} more</span>}
              </span>
              {items.length > 0 && <i className="absolute top-[9px] right-[9px] not-italic phone:static phone:text-[13px]">{items.length}</i>}
            </button>
          )
        })}
      </div>
    </>
  )
}

// One bulleted list, for a day, a month or a year. "page" is the full-size one, whose title sits above it.
function List({ page, days, period: day, today, setItems, onRemove, onAddLines, onMove, onTag }) {
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(null) // { id, text }
  const cancelled = useRef(false)
  const items = days[day] || []

  function add(e) {
    e.preventDefault()
    const text = draft.trim()
    if (text && setItems(day, (all) => [...all, { id: crypto.randomUUID(), text, star: false }])) setDraft('')
  }
  // Pasting several lines makes one bullet each, without their "-", "•" or "1." markers.
  function paste(e) {
    const lines = e.clipboardData.getData('text').split(/\r?\n/)
      .map((l) => l.replace(/^\s*(?:[-*•‣◦–—]|\d{1,3}[.)])\s+/, '').trim()).filter(Boolean)
    if (lines.length < 2) return
    e.preventDefault()
    onAddLines(day, lines)
  }
  function saveEdit() {
    const text = editing?.text.trim()
    if (!cancelled.current && text) {
      setItems(day, (all) => all.map((i) => (i.id === editing.id ? { ...i, text } : i)))
    }
    setEditing(null)
  }

  return (
    <section className={`${card} ${page ? 'p-[clamp(18px,3vw,32px)] text-[19px]' : 'p-5.5'}`}>
      {day.length === 4 && !page && (
        <div className="mb-3.5 flex justify-between">
          <button onClick={() => onMove(String(Number(day) - 1))}>← {Number(day) - 1}</button>
          <button disabled={day >= today.slice(0, 4)} onClick={() => onMove(String(Number(day) + 1))}>{Number(day) + 1} →</button>
        </div>
      )}
      {!page && <h2>{day === today ? 'Today' : day.length === 10 ? format(day, { weekday: 'long' }) : periodName(day)}</h2>}
      <p>{{ 4: 'Things from this year, no dates needed', 7: 'Things from this month, no dates needed' }[day.length] || periodName(day)}</p>
      <ul className="my-3.5">
        {items.map((item) => (
          <li key={item.id} className="flex items-start border-b border-line py-1">
            <button className="group -ml-2 bg-transparent p-2" aria-pressed={item.star} aria-label={`Highlight: ${item.text}`} title="Mark as a highlight"
              onClick={() => setItems(day, (all) => all.map((i) => (i.id === item.id ? { ...i, star: !i.star } : i)))}>
              <Star className="fill-none stroke-mid group-aria-pressed:fill-accent group-aria-pressed:stroke-accent" />
            </button>
            {editing?.id === item.id ? (
              <input autoFocus aria-label="Edit bullet" value={editing.text}
                onChange={(e) => setEditing({ ...editing, text: e.target.value })} onBlur={saveEdit}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return
                  if (e.key === 'Escape') cancelled.current = true
                  if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
                }} />
            ) : (
              <>
                <span className="flex-1 px-1 py-2.5 wrap-anywhere"><Tagged text={item.text} onTag={onTag} /></span>
                <button className="bg-transparent px-1.5 py-2 text-[14px]" aria-label={`Edit: ${item.text}`}
                  onClick={() => { cancelled.current = false; setEditing({ id: item.id, text: item.text }) }}>Edit</button>
                <button className="bg-transparent px-1.5 py-2 text-[14px]" aria-label={`Delete: ${item.text}`} onClick={() => onRemove(day, item)}>Delete</button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add}>
        <label htmlFor="new-bullet" className="mb-1.5 block font-[650]">{{ 4: 'What did you do this year?', 7: 'What did you do this month?' }[day.length] || 'What did you do?'}</label>
        <div className="flex gap-2">
          <input id="new-bullet" value={draft} onChange={(e) => setDraft(e.target.value)} onPaste={paste}
            placeholder={{ 4: 'Learned to drive', 7: 'Finished two books #books' }[day.length] || 'Lunch with Ana #friends'} autoComplete="off" />
          <button className={solid}>Add</button>
        </div>
        {day.length < 10 && <p className="mt-2.5 text-[15px]">Got a lot to add? Paste many lines at once and each becomes a bullet.</p>}
      </form>
    </section>
  )
}

// The same day, month or year list from earlier years.
function LookBack({ days, period: day, onPick }) {
  const past = Object.keys(days)
    .filter((d) => d.length === day.length && d.slice(4) === day.slice(4) && d < day).sort().reverse()
  const title = { 4: 'Earlier years', 7: `Past ${day.length === 7 ? monthName(Number(day.slice(5)) - 1) : ''} lists`, 10: 'On this day' }[day.length]
  const year = Number(day.slice(0, 4))
  return (
    <section className="grid gap-2.5">
      <h2>{title}</h2>
      {past.length === 0 && (
        <p>{day.length === 10 ? `Entries from ${format(day, { month: 'long', day: 'numeric' })} in earlier years` : 'Your lists from earlier years'} will show up here.</p>
      )}
      {past.map((d) => (
        <button key={d} className={`${row} block border-t-2 border-ink`} onClick={() => onPick(d)}>
          <b>{count(year - Number(d.slice(0, 4)), 'year')} ago</b>
          {days[d].map((i) => <span key={i.id} className="block">{i.text}</span>)}
        </button>
      ))}
    </section>
  )
}

// The full-page list of one month or year (passed in as children), with no calendar.
function Lists({ days, today, view, setView, kind, setKind, period, onYear, onPick, children }) {
  const byMonth = kind === 'Month'
  const move = (by) => (byMonth ? setView(addMonths(view, by)) : onYear(String(view.y + by)))
  return (
    <div className={split}>
      <section>
        <div className={bar}>
          <h2 className={barTitle}>{byMonth && `${monthName(view.m)} `}{view.y}</h2>
          <button className={barButton} onClick={() => move(-1)} aria-label={`Previous ${kind.toLowerCase()}`}>←</button>
          <button className={barButton} onClick={() => move(1)} disabled={period >= today.slice(0, period.length)} aria-label={`Next ${kind.toLowerCase()}`}>→</button>
          <Switch options={['Month', 'Year']} value={kind} onChange={setKind} />
        </div>
        {children}
      </section>
      <LookBack days={days} period={period} onPick={onPick} />
    </div>
  )
}

// Every day of one year at a glance, with the year's highlights.
function Overview({ days, today, y, setLayout, onYear, onPick }) {
  const inYear = Object.keys(days).filter((d) => d.slice(0, 4) === String(y)).sort()
  const highlights = inYear.flatMap((d) => days[d].filter((i) => i.star).map((i) => ({ ...i, day: d })))
  return (
    <div className={split}>
      <section>
        <div className={bar}>
          <h2 className={barTitle}>{y}</h2>
          <button className={barButton} onClick={() => onYear(String(y - 1))} aria-label="Previous year">←</button>
          <button className={barButton} onClick={() => onYear(String(y + 1))} disabled={y >= Number(today.slice(0, 4))} aria-label="Next year">→</button>
          <Switch options={DAY_VIEWS} value="Overview" onChange={setLayout} />
        </div>
        <p>{count(inYear.filter((d) => d.length === 10).length, 'day')} written down. Stronger color means more bullets, and days with a highlight have a color of their own.</p>
        <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-6 phone:grid-cols-2 phone:gap-5">
          {Array.from({ length: 12 }, (_, m) => (
            <div key={m}>
              <h3 className="mb-1.5">{monthName(m)}</h3>
              <div className="grid grid-cols-7 gap-[3px]">
                {monthDays(y, m).map((day, i) => {
                  if (!day) return <span key={i} />
                  const items = days[day] || []
                  const level = items.some((x) => x.star) ? 'star' : Math.min(items.length, 3)
                  const label = `${longDate(day)}, ${count(items.length, 'bullet')}`
                  return (
                    <button key={day} data-level={level} disabled={day > today}
                      className="aspect-square min-h-0 rounded-[5px] bg-soft p-0 data-[level=1]:bg-mid data-[level=2]:bg-[color-mix(in_oklab,var(--mid),var(--ink)_50%)] data-[level=3]:bg-ink data-[level=star]:bg-accent"
                      title={label} aria-label={label} onClick={() => onPick(day)} />
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className={`${card} grid scroll-mt-3 gap-1.5 p-5.5`}>
        <h2>Highlights</h2>
        {highlights.length === 0 && <p>Star a bullet and it shows up here.</p>}
        <Results rows={highlights} onPick={onPick} />
      </section>
    </div>
  )
}

function Search({ days, query, setQuery, onPick }) {
  const all = Object.keys(days).sort().reverse().flatMap((d) => days[d].map((i) => ({ ...i, day: d })))
  const totals = {}
  for (const i of all) for (const t of new Set(tagsIn(i.text))) totals[t] = (totals[t] || 0) + 1
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = words.length
    ? all.filter((i) => {
        const tags = tagsIn(i.text)
        return words.every((w) => (w.startsWith('#') && totals[w] ? tags.includes(w) : i.text.toLowerCase().includes(w)))
      })
    : []
  return (
    <section className={`${card} grid gap-4 p-[clamp(18px,3vw,36px)]`}>
      <label htmlFor="search"><h2>When did I…</h2></label>
      <input id="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search every day you’ve written" />
      <div className="flex flex-wrap gap-2">
        {Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([t, n]) => (
          <button key={t} className="aria-pressed:bg-ink aria-pressed:text-page" aria-pressed={query.toLowerCase() === t} onClick={() => setQuery(query.toLowerCase() === t ? '' : t)}>{t} {n}</button>
        ))}
      </div>
      {words.length > 0 && (
        <p role="status">
          {found.length ? `Found ${count(found.length, 'bullet')}${found.length > 100 ? ', showing the latest 100' : ''}.` : 'Nothing matches. Try a shorter word.'}
        </p>
      )}
      <Results rows={found.slice(0, 100)} onPick={onPick} />
    </section>
  )
}

function Results({ rows, onPick }) {
  return rows.map((i) => (
    <button key={`${i.day}/${i.id}`} className={`${row} grid grid-cols-[112px_minmax(0,1fr)] items-start gap-3 border-t border-line`} onClick={() => onPick(i.day)}>
      <b>{periodName(i.day, 'short')}</b>
      <span>{i.text}</span>
    </button>
  ))
}

function Tagged({ text, onTag }) {
  return text.split(/(#[\p{L}\p{N}_-]+)/gu).map((part, i) =>
    i % 2 ? <button key={i} className="inline min-h-0 rounded-[6px] px-[5px] py-0" onClick={() => onTag(part.toLowerCase())}>{part}</button> : part)
}

// The same drawing as public/icon.svg, in the colors of the theme.
const Logo = () => (
  <svg className="h-[.95em] flex-none" viewBox="8 4 48 56" aria-hidden="true">
    <rect x="9" y="5" width="46" height="54" rx="10" fill="var(--red)" />
    <path d="M19 5v54" stroke="var(--on-red)" strokeWidth="3" />
    <path d="M29 14l2 4.200 4.600.6-3.400 3.200.9 4.600-4.100-2.300-4.100 2.300.9-4.600-3.400-3.200 4.600-.6z" fill="var(--on-red)" />
    <path d="M40 21h7M29 34h.01M38 34h9M29 46h.01M38 46h5" fill="none" stroke="var(--on-red)" strokeWidth="4.5" strokeLinecap="round" />
  </svg>
)

const Star = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.200l-5.600 3.100 1.200-6.300L3 9.600l6.300-.8z" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
)
