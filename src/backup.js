// Backups locked with a password. The password is stretched into a key (PBKDF2), then the
// entries are encrypted with it (AES-GCM). Without the password nobody can open the file.
const ROUNDS = 600_000 // changing this means older backups need the old number, so add it to VERSION too
const VERSION = 1

const toText = (bytes) => {
  let out = ''
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(out)
}
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

async function makeKey(password, salt) {
  const typed = new TextEncoder().encode(password.normalize('NFKC')) // the same on every keyboard and device
  const base = await crypto.subtle.importKey('raw', typed, 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function lock(days, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await makeKey(password, salt), new TextEncoder().encode(JSON.stringify(days)))
  return JSON.stringify({ app: 'my-days', locked: VERSION, salt: toText(salt), iv: toText(iv), data: toText(new Uint8Array(data)) })
}

export const isLocked = (file) => file?.app === 'my-days' && file.locked === VERSION

// Fails if the password is wrong or the file was changed.
export async function unlock(file, password) {
  const key = await makeKey(password, toBytes(file.salt))
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: toBytes(file.iv) }, key, toBytes(file.data))
  return JSON.parse(new TextDecoder().decode(data))
}
