import { read, write } from './storage.js'

// The colors are in themes.scss, under the same ids. public/theme.js reads THEME_KEY too,
// so the right colors show before the app loads.
export const THEMES = [
  ['plum', 'Dark plum'], ['midnight', 'Midnight'], ['forest', 'Forest'], ['cocoa', 'Cocoa'], ['graphite', 'Graphite'],
  ['pink', 'Pink'], ['sky', 'Sky'], ['mint', 'Mint'], ['peach', 'Peach'], ['paper', 'Paper'],
]
const THEME_KEY = 'my-days-theme'
const known = (id) => (THEMES.some(([t]) => t === id) ? id : 'plum')

export function currentTheme() {
  try { return known(read(THEME_KEY)) } catch { return 'plum' }
}

export function applyTheme(id) {
  document.documentElement.dataset.theme = known(id)
  try { write(THEME_KEY, known(id)) } catch { /* it still applies until the page closes */ }
}
