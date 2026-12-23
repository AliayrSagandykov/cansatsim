// v5 coach artwork — one original character drawn on a fixed grid (viewBox 0 0 260 300), flat WSO style.
// Face grid (head 82 wide, 96 tall): top of head y=64, chin y=160, eye line y=112 (= vertical middle of the face),
// nose 118–132, mouth centre y=143 (lower third, 17 units above the chin), ears y=104–130, neck below the jaw.
// Every state is a pre-drawn shape switched by attributes (display / d) inside the SVG's own coordinates:
// no CSS transforms on facial features, nothing that depends on the rendered pixel size.

const SKIN = '#e9b68c',
  SKIN2 = '#d9a079',
  HAIR = '#2a1f1b',
  NAVY = '#13257a',
  NAVY2 = '#0c1a5c',
  LINE = '#7a3b2e';

// mouth shapes for each expression: closed / half / open
const MOUTH = {
  calm: {
    c: 'M108 142 Q120 149 132 142',
    h: 'M110 141 Q120 147 130 141 Q120 151 110 141 Z',
    o: 'M111 140 Q120 146 129 140 Q127 154 120 154 Q113 154 111 140 Z',
  },
  pleased: {
    c: 'M106 140 Q120 153 134 140',
    h: 'M107 140 Q120 150 133 140 Q120 156 107 140 Z',
    o: 'M108 139 Q120 147 132 139 Q129 152 120 152 Q111 152 108 139 Z',
  },
  concerned: {
    c: 'M110 146 Q120 140 130 146',
    h: 'M111 145 Q120 140 129 145 Q120 151 111 145 Z',
    o: 'M112 144 Q120 139 128 144 Q126 154 120 154 Q114 154 112 144 Z',
  },
  thinking: {
    c: 'M111 144 Q121 146 130 141',
    h: 'M111 143 Q121 145 130 140 Q122 151 111 143 Z',
    o: 'M112 142 Q121 144 129 139 Q127 153 120 153 Q113 153 112 142 Z',
  },
};
const BROWS = {
  calm: ['M96 100 Q104 96 112 99', 'M128 99 Q136 96 144 100'],
  pleased: ['M96 98 Q104 93 112 97', 'M128 97 Q136 93 144 98'],
  concerned: ['M96 99 Q104 99 112 95', 'M128 95 Q136 99 144 99'],
  thinking: ['M96 101 Q104 99 112 101', 'M128 97 Q136 93 144 97'],
};
export const MOODS = Object.keys(MOUTH);

// arms per pose: [upper-arm/forearm path for each side, hand drawing]; shoulders at (78,198) and (162,198)
const SLEEVE = (d) =>
  `<path d="${d}" fill="none" stroke="${NAVY2}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>`;
const ARMS = {
  neutral: SLEEVE('M78 202 L70 252 L72 312') + SLEEVE('M162 202 L170 252 L168 312'),
  explain:
    SLEEVE('M78 202 L70 252 L72 312') +
    SLEEVE('M162 202 L188 248 L204 214') +
    `<g class="hand"><ellipse cx="206" cy="204" rx="11" ry="13" fill="${SKIN}"/><path d="M198 194 v-10 M204 192 v-13 M210 193 v-12 M216 197 v-9" stroke="${SKIN}" stroke-width="5" stroke-linecap="round"/></g>`,
  point:
    SLEEVE('M78 202 L70 252 L72 312') +
    SLEEVE('M162 202 L196 232 L226 210') +
    `<g class="hand"><circle cx="230" cy="207" r="10" fill="${SKIN}"/><path d="M234 203 L252 190" stroke="${SKIN}" stroke-width="6" stroke-linecap="round"/></g>`,
  pleased:
    SLEEVE('M78 202 L70 252 L72 312') +
    SLEEVE('M162 202 L190 250 L198 216') +
    `<g class="hand"><rect x="188" y="200" width="20" height="18" rx="7" fill="${SKIN}"/><path d="M194 202 L194 186" stroke="${SKIN}" stroke-width="7" stroke-linecap="round"/></g>`,
  thinking:
    SLEEVE('M78 202 L70 252 L72 312') +
    SLEEVE('M162 202 L174 246 L140 176') +
    `<g class="hand"><ellipse cx="136" cy="168" rx="11" ry="10" fill="${SKIN}"/></g>`,
  concerned:
    SLEEVE('M78 202 L76 248 L110 262') +
    SLEEVE('M162 202 L164 248 L130 262') +
    `<g class="hand"><ellipse cx="113" cy="262" rx="10" ry="9" fill="${SKIN}"/><ellipse cx="127" cy="262" rx="10" ry="9" fill="${SKIN}"/></g>`,
};
export const POSES = Object.keys(ARMS);

// one drawing; `view` crops it (the round avatar uses the head area)
export function coachSVG(view = '0 0 260 300', cls = 'body') {
  const mouths = Object.entries(MOUTH)
    .map(
      ([m, s]) =>
        `<g class="m-${m}" display="none"><path class="ms-c" d="${s.c}" fill="none" stroke="${LINE}" stroke-width="3" stroke-linecap="round"/><path class="ms-h" d="${s.h}" fill="${LINE}" display="none"/><path class="ms-o" d="${s.o}" fill="${LINE}" display="none"/></g>`,
    )
    .join('');
  const arms = Object.entries(ARMS)
    .map(([p, a]) => `<g class="pose-${p}" display="none">${a}</g>`)
    .join('');
  return `<svg class="${cls}" viewBox="${view}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <g class="lower" transform="translate(0 -9)">
  <g class="torso">
    <path d="M54 312 C54 244 62 210 92 199 C104 195 136 195 148 199 C178 210 186 244 186 312 Z" fill="${NAVY}"/>
    <path d="M60 312 C62 248 70 214 84 202 L78 312 Z M180 312 C178 248 170 214 156 202 L162 312 Z" fill="${NAVY2}" opacity=".55"/>
    <path class="neck" d="M108 138 h24 v58 a12 9 0 0 1 -24 0 z" fill="${SKIN2}"/>
    <path d="M100 194 L120 222 L140 194" fill="none" stroke="#FFD21A" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M120 222 V312" stroke="${NAVY2}" stroke-width="2"/>
    <rect x="140" y="232" width="26" height="10" rx="2.5" fill="#B9C6FF"/>
  </g>
  <g class="arms">${arms}</g>
  </g>
  <g class="head">
    <path class="ear" d="M80 106 q-10 0 -10 12 q0 12 10 12 z" fill="${SKIN2}"/><path class="ear" d="M160 106 q10 0 10 12 q0 12 -10 12 z" fill="${SKIN2}"/>
    <path class="skull" d="M120 64 C146 64 162 82 162 110 C162 138 150 160 120 160 C90 160 78 138 78 110 C78 82 94 64 120 64 Z" fill="${SKIN}"/>
    <path class="hair" d="M78 104 C74 74 96 56 122 57 C148 58 166 74 162 104 C158 92 150 84 138 81 C122 86 102 86 88 88 C83 92 80 97 78 104 Z" fill="${HAIR}"/>
    <g class="glasses"><rect x="92" y="70" width="24" height="11" rx="5" fill="rgba(140,220,255,.35)" stroke="#5BCBFF" stroke-width="2.4"/><rect x="124" y="70" width="24" height="11" rx="5" fill="rgba(140,220,255,.35)" stroke="#5BCBFF" stroke-width="2.4"/><path d="M116 75 h8" stroke="#5BCBFF" stroke-width="2.4"/></g>
    <path class="brow-l" d="${BROWS.calm[0]}" fill="none" stroke="${HAIR}" stroke-width="3.4" stroke-linecap="round"/>
    <path class="brow-r" d="${BROWS.calm[1]}" fill="none" stroke="${HAIR}" stroke-width="3.4" stroke-linecap="round"/>
    <g class="eyes-open"><ellipse cx="104" cy="112" rx="4.6" ry="5.4" fill="#1b1420"/><ellipse cx="136" cy="112" rx="4.6" ry="5.4" fill="#1b1420"/><circle cx="105.6" cy="110.4" r="1.5" fill="#fff"/><circle cx="137.6" cy="110.4" r="1.5" fill="#fff"/></g>
    <g class="eyes-closed" display="none"><path d="M99 113 Q104 116 109 113 M131 113 Q136 116 141 113" fill="none" stroke="#1b1420" stroke-width="2.6" stroke-linecap="round"/></g>
    <path class="nose" d="M120 118 Q116 127 119 131 Q121 132 123 131" fill="none" stroke="#c98d68" stroke-width="2.4" stroke-linecap="round"/>
    <g class="mouth">${mouths}</g>
  </g>
</svg>`;
}

// state setters — attribute switches only
export function setFace(svg, { mood = 'calm', pose = 'explain', mouth = 'c', blink = false } = {}) {
  if (!MOUTH[mood]) mood = 'calm';
  if (!ARMS[pose]) pose = 'explain';
  for (const m of MOODS) svg.querySelector('.m-' + m).setAttribute('display', m === mood ? 'inline' : 'none');
  const g = svg.querySelector('.m-' + mood);
  for (const k of ['c', 'h', 'o']) g.querySelector('.ms-' + k).setAttribute('display', k === mouth ? 'inline' : 'none');
  for (const p of POSES) svg.querySelector('.pose-' + p).setAttribute('display', p === pose ? 'inline' : 'none');
  svg.querySelector('.brow-l').setAttribute('d', BROWS[mood][0]);
  svg.querySelector('.brow-r').setAttribute('d', BROWS[mood][1]);
  svg.querySelector('.eyes-open').setAttribute('display', blink ? 'none' : 'inline');
  svg.querySelector('.eyes-closed').setAttribute('display', blink ? 'inline' : 'none');
}
export const AVATAR_VIEW = '66 52 108 108';
