// The pictures you can choose as an avatar: label, background, drawing on a 40 by 40 canvas.
// The id is what's saved in the account, so don't rename one.
const Eyes = ({ y = 21, gap = 5, r = 1.6, fill = '#2b1a16' }) => (
  <g fill={fill}><circle cx={20 - gap} cy={y} r={r} /><circle cx={20 + gap} cy={y} r={r} /></g>
)
const line = { fill: 'none', stroke: '#2b1a16', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' }

export const AVATARS = {
  cat: ['Cat', '#8ecbd8', <>
    <path d="M9 20L10 8l8 5h4l8-5 1 12a11 11 0 0 1-22 2z" fill="#f2a54a" />
    <path d="M20 13v4M16.500 13.500l.5 2.500M23.500 13.500l-.5 2.500" {...line} stroke="#b8641e" />
    <Eyes /><path d="M18.500 24.500h3L20 26z" fill="#2b1a16" />
    <path d="M20 26c-.5 2-3 2-3.500.5M20 26c.5 2 3 2 3.500.5M6 23l5 .8M6 27l5-.8M34 23l-5 .8M34 27l-5-.8" {...line} strokeWidth="1.100" />
  </>],
  fox: ['Fox', '#2f6b5a', <>
    <path d="M8 7l9 6h6l9-6v14L20 34 8 21z" fill="#ef7a3a" />
    <path d="M8 21c5-1 9 2 12 8 3-6 7-9 12-8L20 34z" fill="#fff4e6" />
    <Eyes y={19.5} gap={5.5} /><circle cx="20" cy="32" r="2.200" fill="#2b1a16" />
  </>],
  panda: ['Panda', '#f59db0', <>
    <g fill="#2a2430"><circle cx="10.500" cy="11.500" r="4.800" /><circle cx="29.500" cy="11.500" r="4.800" /></g>
    <ellipse cx="20" cy="21.500" rx="13" ry="11.800" fill="#fff" />
    <g fill="#2a2430"><ellipse cx="14.300" cy="20.500" rx="3.500" ry="4.200" transform="rotate(25 14.300 20.500)" /><ellipse cx="25.700" cy="20.500" rx="3.500" ry="4.200" transform="rotate(-25 25.700 20.500)" /></g>
    <Eyes y={20.2} gap={5.3} r={1.3} fill="#fff" /><ellipse cx="20" cy="25" rx="1.900" ry="1.300" fill="#2a2430" />
    <path d="M17.500 28c1.500 1.300 3.500 1.300 5 0" {...line} />
  </>],
  bunny: ['Bunny', '#9b8ae0', <>
    <g fill="#fff"><ellipse cx="14.500" cy="11" rx="3.800" ry="9" /><ellipse cx="25.500" cy="11" rx="3.800" ry="9" /><circle cx="20" cy="24.500" r="10.500" /></g>
    <g fill="#f7a8b8"><ellipse cx="14.500" cy="11.500" rx="1.700" ry="6" /><ellipse cx="25.500" cy="11.500" rx="1.700" ry="6" /><circle cx="13" cy="27" r="2" /><circle cx="27" cy="27" r="2" /></g>
    <Eyes y={23} gap={4.5} /><path d="M18.700 26h2.600L20 27.500zM20 27.500v2" {...line} fill="#2b1a16" />
  </>],
  frog: ['Frog', '#f6c945', <>
    <g fill="#5dae54"><circle cx="12.500" cy="13" r="5.500" /><circle cx="27.500" cy="13" r="5.500" /><ellipse cx="20" cy="23" rx="13.500" ry="10.500" /></g>
    <g fill="#fff"><circle cx="12.500" cy="12.800" r="3.400" /><circle cx="27.500" cy="12.800" r="3.400" /></g>
    <Eyes y={13} gap={7.3} r={1.8} /><path d="M12.500 24c4 5 11 5 15 0" {...line} strokeWidth="1.700" />
  </>],
  penguin: ['Penguin', '#bfe3f7', <>
    <path d="M8 40V20a12 12 0 0 1 24 0v20z" fill="#27324f" />
    <path d="M20 17c2-4 9-3 9 3 0 4-2 6-2 9v11H13V29c0-3-2-5-2-9 0-6 7-7 9-3z" fill="#fff" />
    <Eyes y={20} gap={4.5} /><path d="M16.500 23.500h7L20 28z" fill="#f59a2f" />
  </>],
  flower: ['Flower', '#3f8f6b', <>
    <g fill="#fff">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <ellipse key={a} cx="20" cy="10.500" rx="4" ry="6.500" transform={`rotate(${a} 20 20)`} />)}</g>
    <circle cx="20" cy="20" r="6" fill="#f8c33c" />
  </>],
  cactus: ['Cactus', '#f7b58a', <>
    <path d="M20 30V12M20 24h-7.500v-6M20 21h7.500v-6" fill="none" stroke="#3c8a5c" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="20" cy="8.500" r="2.800" fill="#e8507a" /><path d="M12 28h16l-2 9H14z" fill="#b4532e" />
  </>],
  mushroom: ['Mushroom', '#6db7a0', <>
    <path d="M15 22h10l1.500 10a3 3 0 0 1-3 3h-7a3 3 0 0 1-3-3z" fill="#fff1dc" />
    <path d="M6 23C6 13 12 7 20 7s14 6 14 16c-8 3-20 3-28 0z" fill="#d9403a" />
    <g fill="#fff"><circle cx="20" cy="13" r="2.900" /><circle cx="12.500" cy="19" r="2.200" /><circle cx="27.500" cy="19" r="2.200" /></g>
    <Eyes y={28} gap={2.6} r={1.1} />
  </>],
  coffee: ['Coffee', '#d9b48c', <>
    <path d="M27 20h3a4 4 0 0 1 0 8h-3" fill="none" stroke="#fff" strokeWidth="2.800" />
    <path d="M9 17h19v9a7 7 0 0 1-7 7h-5a7 7 0 0 1-7-7z" fill="#fff" /><ellipse cx="18.500" cy="17" rx="9.500" ry="2.600" fill="#5b3420" />
    <path d="M15 12c-1.500-2 1.500-3 0-5M21.500 12c-1.500-2 1.500-3 0-5" {...line} stroke="#fff" strokeWidth="1.900" />
  </>],
  moon: ['Moon', '#2a2f63', <>
    <path d="M25 7a14 14 0 1 0 8 19A12 12 0 0 1 25 7z" fill="#ffe08a" />
    <g fill="#fff"><circle cx="30" cy="12" r="1.500" /><circle cx="33" cy="19" r="1" /><circle cx="26.500" cy="18" r="1" /></g>
  </>],
}
