import { useEffect, useRef, useState } from 'react'
import { SignIn, useUser } from './Account.jsx'
import { Avatar, Settings } from './Settings.jsx'
import { clean, load, merge } from './journal.js'
import { useJournal } from './useJournal.js'
import { makeSample } from './sample.js'
import { format, longDate, monthDays, monthName, periodName, todayKey, toDate } from './dates.js'
import { erase, journalKey, read, saveBackup, write } from './storage.js'
import { signOut, supabase } from './sync.js'

const TABS = ['Journal', 'Year', 'Search']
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
  // A new key per account starts fresh, so one journal never shows inside another.
  // The sign-in box sits outside, so it stays open while a password reset signs you in.
  return (
    <>
      <Journal key={user?.id || 'guest'} user={user} onSignIn={() => setSigningIn(true)} />
      {signingIn && <SignIn onClose={() => setSigningIn(false)} />}
    </>
  )
}

function Journal({ user, onSignIn }) {
  const journal = useJournal(user?.id)
  const [guest, setGuest] = useState(() => (user ? load() : {})) // written here before signing in
  const today = useToday()
  const [sample, setSample] = useState(null) // sample days live in memory only
  const [tab, setTab] = useState('Journal')
  const [selected, setSelected] = useState(today)
  const [view, setView] = useState(() => monthOf(today))
  const [scope, setScope] = useState('Day') // which list is open: Day, Month or Year
  const [yearLayout, setYearLayout] = useLayout('my-days-year-layout', ['List', 'Overview'])
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState(null)
  const dayRef = useRef(null)

  const days = sample || journal.days
  const hasEntries = Object.keys(days).length > 0
  // The list on show. Month and year lists follow the month in the calendar.
  const monthKey = `${view.y}-${String(view.m + 1).padStart(2, '0')}`
  const open = { Day: selected, Month: monthKey, Year: String(view.y) }[scope]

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

  // Opens a day or month in the Journal tab, or a year in the Year tab.
  function openList(k, scroll = true) {
    if (k.length === 4) {
      showYear(k)
      setYearLayout('List')
      setTab('Year')
      window.scrollTo(0, 0)
      return
    }
    if (k.length === 10) setSelected(k)
    setView(monthOf(k.length === 7 ? `${k}-01` : k))
    setScope(k.length === 7 ? 'Month' : 'Day')
    setTab('Journal')
    // On a phone the day sits below the calendar, so bring it into view.
    if (scroll && window.matchMedia('(max-width: 860px)').matches) {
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
    const showing = { Journal: open, Year: String(view.y) }[tab]
    const past = Object.keys(days).filter((d) => d < today.slice(0, d.length))
    const others = past.filter((d) => d !== showing)
    if (!others.length) {
      setNotice({ text: past.length ? 'This is your only memory so far.' : 'No memories yet. Write something for an earlier day, month or year first.' })
      return
    }
    setNotice((n) => (n?.undo ? n : null))
    openList(others[Math.floor(Math.random() * others.length)])
  }

  async function leave() {
    if (!(await signOut(user.id))) setNotice({ text: 'Signing out needs an internet connection. You are still signed in.' })
  }

  function adoptGuest() {
    if (!journal.change((all) => merge(all, guest))) return
    try {
      write(`${journalKey()}-before-account`, read(journalKey())) // a safety copy
      erase(journalKey())
    } catch { /* no room for the copy, so leave the original where it is */ }
    setGuest({})
    setNotice({ text: 'Added to your account.' })
  }

  const backup = () => saveBackup(`my-days-${today}.json`, JSON.stringify(journal.days, null, 2))

  async function restore(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      const incoming = clean(JSON.parse(await file.text()))
      const n = Object.keys(incoming).length
      if (!n) throw new Error('empty')
      const ok = journal.change((all) => merge(all, incoming))
      if (ok) setNotice({ text: `Restored ${count(n, 'list')} from the backup.` })
    } catch {
      setNotice({ text: 'That file is not a My days backup, so nothing was changed.' })
    }
  }

  return (
    <>
      <header>
        <h1><Logo /> My days</h1>
        <nav aria-label="Views">
          {TABS.map((t) => (
            <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>
        <button className="solid random" onClick={surprise}>Random memory</button>
        {supabase && !sample && (!user || journal.status === 'signin') && <button onClick={onSignIn}>Sign in</button>}
        {user && !sample && (
          <button className="me" aria-current={tab === 'Settings' ? 'page' : undefined} onClick={() => setTab('Settings')}>
            <Avatar user={user} /> Settings
          </button>
        )}
      </header>

      {sample && (
        <p className="strip">
          These are made-up sample days. Nothing here is saved.
          <button onClick={() => { setSample(null); setNotice(null) }}>Back to my journal</button>
        </p>
      )}
      {user && !sample && Object.keys(guest).length > 0 && (
        <p className="strip">
          This browser has {count(Object.keys(guest).length, 'list')} written before you signed in.
          <button onClick={adoptGuest}>Add to my account</button>
        </p>
      )}
      {journal.error && <p className="strip" role="alert">{journal.error}</p>}

      <main>
        {tab === 'Journal' && (
          <div className="split">
            <Month {...{ days, today, view, setView }} selected={open} onPick={openList} />
            <div ref={dayRef} className="side">
              <div className="scopes" role="group" aria-label="List to show">
                {[['Day', 'Daily'], ['Month', 'Monthly'], ['Year', 'Yearly']].map(([s, label]) => (
                  <button key={s} aria-pressed={scope === s} onClick={() => setScope(s)}>{label}</button>
                ))}
              </div>
              <List key={open} {...{ days, today }} period={open} setItems={setItems} onRemove={remove}
                onAddLines={addLines} onMove={showYear}
                onTag={(t) => { setQuery(t); setTab('Search') }} />
              <LookBack days={days} period={open} onPick={scope === 'Year' ? showYear : openList} />
            </div>
          </div>
        )}
        {tab === 'Year' && (
          <Year {...{ days, today }} y={view.y} layout={yearLayout} setLayout={setYearLayout} onYear={showYear} onPick={openList}>
            <List key={view.y} page {...{ days, today }} period={String(view.y)} setItems={setItems} onRemove={remove}
              onAddLines={addLines} onTag={(t) => { setQuery(t); setTab('Search') }} />
          </Year>
        )}
        {tab === 'Search' && <Search {...{ days, query, setQuery }} onPick={openList} />}
        {tab === 'Settings' && user && <Settings user={user} onSignOut={leave} />}
      </main>

      {!sample && (
        <footer>
          {user
            ? <p>Signed in as {user.email}. <span role="status">{SYNC[journal.status]}</span></p>
            : <p>Your journal is saved in this browser only. Save a backup now and then.</p>}
          <button onClick={backup} disabled={!hasEntries}>Save backup</button>
          <label className="button">Restore backup
            <input type="file" accept=".json,application/json" onChange={restore} />
          </label>
          <button onClick={() => { setSample(makeSample()); setNotice(null); setTab((t) => (t === 'Settings' ? 'Journal' : t)) }}>See it with sample days</button>
        </footer>
      )}

      <div role="status" className="toast-area">
        {notice && (
          <p className="toast">
            {notice.text}
            {notice.undo && <button onClick={() => { notice.undo(); setNotice(null) }}>Undo</button>}
            <button onClick={() => setNotice(null)}>Dismiss</button>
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

function Switch({ options, value, onChange }) {
  return (
    <div className="switch" role="group" aria-label="View">
      {options.map((o) => <button key={o} aria-pressed={value === o} onClick={() => onChange(o)}>{o}</button>)}
    </div>
  )
}

// One month, as a calendar or as a list.
function Month({ days, today, selected, view, setView, onPick }) {
  const [layout, setLayout] = useLayout('my-days-layout', ['Calendar', 'List'])
  const { y, m } = view
  const now = monthOf(today)
  const isCurrent = y === now.y && m === now.m
  const move = (by) => {
    const d = new Date(y, m + by, 1)
    setView({ y: d.getFullYear(), m: d.getMonth() })
  }
  return (
    <section aria-label="Month">
      <div className="bar">
        <h2>{monthName(m)} {y}</h2>
        <button onClick={() => move(-1)} aria-label="Previous month">←</button>
        <button onClick={() => move(1)} disabled={isCurrent} aria-label="Next month">→</button>
        <button onClick={() => onPick(today, false)}>Today</button>
        <Switch options={['Calendar', 'List']} value={layout} onChange={setLayout} />
      </div>
      {layout === 'List'
        ? <MonthList {...{ days, today, selected, y, m, onPick }} />
        : <MonthGrid {...{ days, today, selected, y, m, onPick }} />}
    </section>
  )
}

function MonthList({ days, today, selected, y, m, onPick }) {
  const written = monthDays(y, m).filter((d) => d && days[d]).reverse() // newest first
  const month = `${y}-${String(m + 1).padStart(2, '0')}`
  const rows = days[month] ? [month, ...written] : written
  if (!rows.length) return <p className="feed empty">Nothing written in {periodName(month)} yet.</p>
  return (
    <div className="feed">
      {rows.map((k) => (
        <button key={k} className="entry" aria-pressed={k === selected} onClick={() => onPick(k)}>
          {k === month
            ? <b>Whole month</b>
            : <b><span className="num">{Number(k.slice(8))}</span> {k === today ? 'Today' : format(k, { weekday: 'long' })}</b>}
          <span className="bullets">
            {days[k].map((i) => (
              <span key={i.id} className={i.star ? 'starred' : undefined}>{i.star && <Star />}{i.text}</span>
            ))}
          </span>
        </button>
      ))}
    </div>
  )
}

function MonthGrid({ days, today, selected, y, m, onPick }) {
  return (
    <>
      <div className="grid weekdays" aria-hidden="true">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid cells">
        {monthDays(y, m).map((day, i) => {
          if (!day) return <span key={i} />
          const items = days[day] || []
          const starred = items.some((x) => x.star)
          return (
            <button key={day} className={starred ? 'cell starred' : 'cell'} disabled={day > today}
              aria-pressed={day === selected} aria-current={day === today ? 'date' : undefined}
              aria-label={`${longDate(day)}, ${count(items.length, 'bullet')}${starred ? ', has a highlight' : ''}`}
              onClick={() => onPick(day)}>
              <b>{Number(day.slice(8))}</b>
              <span className="peek">
                {[...items].sort((a, b) => b.star - a.star).slice(0, 2).map((x) => <span key={x.id}>{x.text}</span>)}
              </span>
              {items.length > 0 && <i className="dot">{items.length}</i>}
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
    <section className={page ? 'day page' : 'day'}>
      {day.length === 4 && !page && (
        <div className="years">
          <button onClick={() => onMove(String(Number(day) - 1))}>← {Number(day) - 1}</button>
          <button disabled={day >= today.slice(0, 4)} onClick={() => onMove(String(Number(day) + 1))}>{Number(day) + 1} →</button>
        </div>
      )}
      {!page && <h2>{day === today ? 'Today' : day.length === 10 ? format(day, { weekday: 'long' }) : periodName(day)}</h2>}
      <p>{{ 4: 'Things from this year, no dates needed', 7: 'Things from this month, no dates needed' }[day.length] || periodName(day)}</p>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button className="star" aria-pressed={item.star} aria-label={`Highlight: ${item.text}`} title="Mark as a highlight"
              onClick={() => setItems(day, (all) => all.map((i) => (i.id === item.id ? { ...i, star: !i.star } : i)))}>
              <Star />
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
                <span className="text"><Tagged text={item.text} onTag={onTag} /></span>
                <button className="quiet" aria-label={`Edit: ${item.text}`}
                  onClick={() => { cancelled.current = false; setEditing({ id: item.id, text: item.text }) }}>Edit</button>
                <button className="quiet" aria-label={`Delete: ${item.text}`} onClick={() => onRemove(day, item)}>Delete</button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add}>
        <label htmlFor="new-bullet">{{ 4: 'What did you do this year?', 7: 'What did you do this month?' }[day.length] || 'What did you do?'}</label>
        <div>
          <input id="new-bullet" value={draft} onChange={(e) => setDraft(e.target.value)} onPaste={paste}
            placeholder={{ 4: 'Learned to drive', 7: 'Finished two books #books' }[day.length] || 'Lunch with Ana #friends'} autoComplete="off" />
          <button className="solid">Add</button>
        </div>
        {day.length < 10 && <p className="hint">Got a lot to add? Paste many lines at once and each becomes a bullet.</p>}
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
    <section className="past">
      <h2>{title}</h2>
      {past.length === 0 && (
        <p>{day.length === 10 ? `Entries from ${format(day, { month: 'long', day: 'numeric' })} in earlier years` : 'Your lists from earlier years'} will show up here.</p>
      )}
      {past.map((d) => (
        <button key={d} className="memory" onClick={() => onPick(d)}>
          <b>{count(year - Number(d.slice(0, 4)), 'year')} ago</b>
          {days[d].map((i) => <span key={i.id}>{i.text}</span>)}
        </button>
      ))}
    </section>
  )
}

// One year: its own list (passed in as children), or an overview of every day.
function Year({ days, today, y, layout, setLayout, onYear, onPick, children }) {
  const inYear = Object.keys(days).filter((d) => d.slice(0, 4) === String(y)).sort()
  const highlights = inYear.flatMap((d) => days[d].filter((i) => i.star).map((i) => ({ ...i, day: d })))
  const bar = (
    <div className="bar">
      <h2>{y}</h2>
      <button onClick={() => onYear(String(y - 1))} aria-label="Previous year">←</button>
      <button onClick={() => onYear(String(y + 1))} disabled={y >= Number(today.slice(0, 4))} aria-label="Next year">→</button>
      <Switch options={['List', 'Overview']} value={layout} onChange={setLayout} />
    </div>
  )
  if (layout === 'List') {
    return (
      <div className="split">
        <section>{bar}{children}</section>
        <LookBack days={days} period={String(y)} onPick={onYear} />
      </div>
    )
  }
  return (
    <div className="split">
      <section>
        {bar}
        <p>{count(inYear.filter((d) => d.length === 10).length, 'day')} written down. Stronger color means more bullets, and days with a highlight have a color of their own.</p>
        <div className="months">
          {Array.from({ length: 12 }, (_, m) => (
            <div key={m}>
              <h3>{monthName(m)}</h3>
              <div className="mini">
                {monthDays(y, m).map((day, i) => {
                  if (!day) return <span key={i} />
                  const items = days[day] || []
                  const level = items.some((x) => x.star) ? 'star' : Math.min(items.length, 3)
                  const label = `${longDate(day)}, ${count(items.length, 'bullet')}`
                  return <button key={day} data-level={level} disabled={day > today} title={label} aria-label={label} onClick={() => onPick(day)} />
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="side day">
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
    <section className="search">
      <label htmlFor="search"><h2>When did I…</h2></label>
      <input id="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search every day you’ve written" />
      <div className="tags">
        {Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([t, n]) => (
          <button key={t} aria-pressed={query.toLowerCase() === t} onClick={() => setQuery(query.toLowerCase() === t ? '' : t)}>{t} {n}</button>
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
    <button key={`${i.day}/${i.id}`} className="result" onClick={() => onPick(i.day)}>
      <b>{periodName(i.day, 'short')}</b>
      <span>{i.text}</span>
    </button>
  ))
}

function Tagged({ text, onTag }) {
  return text.split(/(#[\p{L}\p{N}_-]+)/gu).map((part, i) =>
    i % 2 ? <button key={i} className="tag" onClick={() => onTag(part.toLowerCase())}>{part}</button> : part)
}

// The same drawing as public/icon.svg, in the colors of the theme.
const Logo = () => (
  <svg className="logo" viewBox="8 4 48 56" aria-hidden="true">
    <rect x="9" y="5" width="46" height="54" rx="10" fill="var(--red)" />
    <path d="M19 5v54" stroke="var(--on-red)" strokeWidth="3" />
    <path d="M29 14l2 4.200 4.600.6-3.400 3.200.9 4.600-4.100-2.300-4.100 2.300.9-4.600-3.400-3.200 4.600-.6z" fill="var(--on-red)" />
    <path d="M40 21h7M29 34h.01M38 34h9M29 46h.01M38 46h5" fill="none" stroke="var(--on-red)" strokeWidth="4.5" strokeLinecap="round" />
  </svg>
)

const Star = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.200l-5.600 3.100 1.200-6.300L3 9.600l6.300-.8z" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
)
