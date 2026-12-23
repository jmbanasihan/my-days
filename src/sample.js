import { key } from './dates.js'

const everyday = [
  'Finished the login page #work', 'Long call with Mom #family', 'Cooked adobo, enough for two days #food',
  'Ran 3 km around the park #health', 'Read two chapters before bed #books', 'Fixed the bug from yesterday #work',
  'Coffee with Bea after work #friends', 'Cleaned the whole apartment', 'Started a new React tutorial #learning',
  'Watched a movie with my cousins #family', 'Tried the new ramen place #food', 'Slept early for once #health',
]
const big = [
  'Launched my first website #work', 'Beach trip with the whole family #family', 'Finished my first 10 km run #health',
  'Moved into the new apartment', 'Got the job offer #work', 'Bea’s wedding #friends',
]

const monthly = [
  'Cooked at home most nights #food', 'Finished two books #books', 'Got the hang of React hooks #learning',
  'Saw the cousins every weekend #family', 'Went running twice a week #health', 'Cleared out old clothes',
]
const yearly = [
  'Learned React #learning', 'Saved up for a new laptop', 'Got closer with my cousins #family',
  'Started running #health', 'Changed teams #work', 'Read 14 books #books',
  'Lived on my own for the first time', 'Learned to cook properly #food', 'Made friends at work #friends',
]

// About three years of invented days, ending today. Never saved.
export function makeSample() {
  const out = {}
  const now = new Date()
  for (let ago = 0; ago < 1100; ago++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago)
    const anniversary = d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
    const roll = (ago * 7919) % 101
    if (roll > 62 && !anniversary) continue
    const items = Array.from({ length: 1 + (roll % 3) }, (_, i) => ({
      id: `${ago}-${i}`, text: everyday[(roll + ago + i * 5) % everyday.length], star: false,
    }))
    if (ago % 47 === 20) items.unshift({ id: `${ago}-b`, text: big[Math.floor(ago / 47) % big.length], star: true })
    out[key(d.getFullYear(), d.getMonth(), d.getDate())] = items
  }
  for (let back = 0; back < 36; back++) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
    const month = key(d.getFullYear(), d.getMonth(), 1).slice(0, 7)
    out[month] = [0, 1].map((i) => ({ id: `m${back}-${i}`, text: monthly[(back * 2 + i) % monthly.length], star: false }))
  }
  for (let back = 0; back < 3; back++) {
    out[String(now.getFullYear() - back)] = [0, 1, 2].map((i) => ({
      id: `y${back}-${i}`, text: yearly[(back * 3 + i) % yearly.length], star: i === 0,
    }))
  }
  return out
}
