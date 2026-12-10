// 장면 카드 그림 — 외부 이미지 API 없이 SVG를 React 엘리먼트로 조립한다(dangerouslySetInnerHTML 금지).
import type { ReactElement } from 'react';

export type Palette = [string, string, string]; // [배경1, 배경2, 포인트]

export const PALETTES: Record<string, Palette[]> = {
  blue: [['#DCE4FF', '#AFC0FF', '#2946FF'], ['#D7F0FF', '#9FD6F5', '#1268B3'], ['#E6E0FF', '#BDB0FF', '#5537D6']],
  amber: [['#FFF1C7', '#FFD772', '#B26B00'], ['#FFE5CC', '#FFC18A', '#C2410C'], ['#F6F0D2', '#E3D27A', '#7A5A00']],
  crimson: [['#FFE0E6', '#FFB0C0', '#C2185B'], ['#FCE3D8', '#F7B79C', '#B3261E'], ['#F2E4FF', '#D8B4FE', '#7E22CE']],
  teal: [['#D8F5EF', '#97E3D3', '#0E7C70'], ['#DDF1FF', '#A5D5F5', '#0B6E99'], ['#E7F7D8', '#BFE6A0', '#3F7D20']],
};

export function paletteFor(setId: string, index: number): Palette {
  const family = setId.includes('osi') ? 'blue' : setId.includes('finance') ? 'amber' : setId.includes('history') ? 'crimson' : (['teal', 'blue', 'amber', 'crimson'] as const)[hash(setId) % 4];
  const list = PALETTES[family];
  return list[index % list.length];
}

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

type Kind =
  | 'door' | 'cabinet' | 'sofa' | 'tv' | 'sink' | 'fridge' | 'desk' | 'bed' | 'mirror' | 'plant' | 'bus' | 'gate' | 'strap'
  | 'stairs' | 'store' | 'elevator' | 'copier' | 'coffee' | 'chair' | 'pin';

const KINDS: [RegExp, Kind][] = [
  [/스크린도어|현관|출입문|회의실 문|유리문|문$/, 'door'],
  [/신발장|서랍|장$/, 'cabinet'],
  [/소파|벤치|승강장$/, 'sofa'],
  [/TV|모니터|화면/, 'tv'],
  [/싱크대|정수기|세면/, 'sink'],
  [/냉장고/, 'fridge'],
  [/커피/, 'coffee'],
  [/책상|테이블|탁자|데스크|프런트/, 'desk'],
  [/침대/, 'bed'],
  [/거울/, 'mirror'],
  [/화분|베란다|건조대|정원/, 'plant'],
  [/버스|정류장/, 'bus'],
  [/개찰구|게이트/, 'gate'],
  [/손잡이/, 'strap'],
  [/계단|통로/, 'stairs'],
  [/편의점|가게|마트/, 'store'],
  [/엘리베이터/, 'elevator'],
  [/복사기|프린터/, 'copier'],
  [/팀장|의자|자리/, 'chair'],
];

export function stationKind(name: string): Kind {
  return KINDS.find(([re]) => re.test(name))?.[1] ?? 'pin';
}

const MOTIFS: [RegExp, string][] = [
  [/스파크|번개|전기/, '⚡'], [/케이블|전선|구리/, '🔌'], [/운동화|신발/, '👟'], [/상자|택배|패킷/, '📦'], [/안테나|라우터/, '📡'],
  [/TV|화면/, '📺'], [/물줄기|수도|물이|물을/, '💧'], [/얼음|차가운/, '🧊'], [/사진|JPEG/, '🖼️'], [/모니터|브라우저/, '🖥️'],
  [/봉투|우편|SMTP/, '✉️'], [/폴더|FTP/, '📁'], [/저울/, '⚖️'], [/카드|단말기/, '💳'], [/유리/, '🪟'], [/깃발/, '🚩'],
  [/계산기/, '🧮'], [/금고/, '🔐'], [/동전|돈|지갑/, '🪙'], [/계단/, '🪜'], [/캔|거품/, '🥫'], [/버튼|엘리베이터/, '🔘'],
  [/서류|종이|문서|조약문|명부/, '📄'], [/배|해협|바다/, '🌊'], [/펜|붓/, '🖋️'], [/꽃다발|불꽃|축하/, '🎆'], [/흙|논바닥/, '🌾'],
  [/현판|금박|황금/, '🏅'], [/잉크/, '🖌️'], [/도장/, '🔖'], [/태극기|만세/, '🇰🇷'], [/햇빛|햇살|빛이/, '☀️'], [/투표함|총선거/, '🗳️'],
  [/탄피|폭발|터진/, '💥'], [/바람/, '🌬️'], [/시계|시간/, '⏰'], [/열쇠|암호/, '🔑'], [/불길|불덩|불타|뜨겁|달아오른/, '🔥'], [/눈물을|울음|울먹|엉엉/, '😢'],
  [/웃음|웃으며|웃는/, '😂'], [/비명|놀라/, '😱'], [/화분|식물/, '🪴'], [/커피/, '☕'], [/버스/, '🚌'], [/지도|경로|길을/, '🗺️'],
  [/번호표|포트/, '🎫'], [/꼬마|아이/, '🧒'], [/깨진|깨져/, '🫙'], [/안내판|표지판/, '🪧'], [/스피커|목소리|속삭/, '📢'], [/연기/, '💨'],
  [/거울/, '🪞'], [/이불|침대/, '🛏️'], [/별|반짝/, '✨'], [/깃털/, '🪶'],
  [/풍선/, '🎈'], [/폭죽/, '🎇'], [/왕관/, '👑'], [/로켓/, '🚀'], [/물고기/, '🐟'], [/거북이/, '🐢'], [/우산/, '☂️'],
  [/눈덩이|눈사람/, '⛄'], [/나비/, '🦋'], [/트로피/, '🏆'], [/피자/, '🍕'], [/수박/, '🍉'], [/동상/, '🗿'], [/비처럼|쏟아진/, '🌧️'],
];

export function motifEmojis(scene: string, max = 3): string[] {
  const hits: { at: number; e: string }[] = [];
  for (const [re, e] of MOTIFS) {
    const m = re.exec(scene);
    if (m && !hits.some((h) => h.e === e)) hits.push({ at: m.index, e });
  }
  const out = hits.sort((a, b) => a.at - b.at).map((h) => h.e).slice(0, max);
  const pool = ['✨', '🌀', '🎈', '🔔'];
  let i = hash(scene) % pool.length;
  while (out.length < 2) {
    const e = pool[i++ % pool.length];
    if (!out.includes(e)) out.push(e);
  }
  return out;
}

const S = { stroke: '#16181D', strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

function Icon({ kind, accent }: { kind: Kind; accent: string }): ReactElement {
  const fill = '#FFFFFF';
  switch (kind) {
    case 'door':
      return (<g><rect x="22" y="8" width="56" height="86" rx="4" fill={fill} {...S} /><rect x="30" y="18" width="40" height="30" rx="2" fill={accent} opacity=".25" /><circle cx="68" cy="56" r="4" fill={accent} {...S} /></g>);
    case 'cabinet':
      return (<g><rect x="16" y="14" width="68" height="78" rx="4" fill={fill} {...S} /><line x1="16" y1="40" x2="84" y2="40" {...S} /><line x1="16" y1="66" x2="84" y2="66" {...S} /><path d="M30 58 q10 -10 22 0 h10 v6 h-32 z" fill={accent} {...S} /></g>);
    case 'sofa':
      return (<g><rect x="12" y="40" width="76" height="34" rx="10" fill={accent} opacity=".85" {...S} /><rect x="22" y="26" width="56" height="26" rx="8" fill={fill} {...S} /><line x1="20" y1="74" x2="20" y2="86" {...S} /><line x1="80" y1="74" x2="80" y2="86" {...S} /></g>);
    case 'tv':
      return (<g><rect x="10" y="16" width="80" height="54" rx="6" fill={fill} {...S} /><rect x="18" y="24" width="64" height="38" rx="3" fill={accent} opacity=".3" /><line x1="38" y1="82" x2="62" y2="82" {...S} /><line x1="50" y1="70" x2="50" y2="82" {...S} /></g>);
    case 'sink':
      return (<g><path d="M14 48 h72 l-8 34 h-56 z" fill={fill} {...S} /><path d="M50 48 v-26 h16 v8" fill="none" {...S} /><path d="M66 34 q3 8 0 12" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" /></g>);
    case 'fridge':
      return (<g><rect x="26" y="6" width="48" height="88" rx="6" fill={fill} {...S} /><line x1="26" y1="38" x2="74" y2="38" {...S} /><line x1="64" y1="16" x2="64" y2="30" stroke={accent} strokeWidth="5" strokeLinecap="round" /><line x1="64" y1="48" x2="64" y2="64" stroke={accent} strokeWidth="5" strokeLinecap="round" /></g>);
    case 'coffee':
      return (<g><rect x="22" y="10" width="56" height="78" rx="6" fill={fill} {...S} /><rect x="32" y="20" width="36" height="16" rx="3" fill={accent} opacity=".35" /><path d="M38 60 h22 v14 q0 8 -11 8 q-11 0 -11 -8 z" fill={accent} {...S} /></g>);
    case 'desk':
      return (<g><rect x="8" y="42" width="84" height="10" rx="3" fill={accent} {...S} /><line x1="16" y1="52" x2="16" y2="88" {...S} /><line x1="84" y1="52" x2="84" y2="88" {...S} /><rect x="30" y="14" width="40" height="26" rx="3" fill={fill} {...S} /></g>);
    case 'bed':
      return (<g><rect x="8" y="46" width="84" height="26" rx="6" fill={fill} {...S} /><rect x="14" y="34" width="26" height="16" rx="6" fill={accent} opacity=".6" {...S} /><line x1="12" y1="72" x2="12" y2="86" {...S} /><line x1="88" y1="72" x2="88" y2="86" {...S} /></g>);
    case 'mirror':
      return (<g><ellipse cx="50" cy="46" rx="30" ry="38" fill={fill} {...S} /><path d="M36 32 l12 -10 M38 48 l22 -20" stroke={accent} strokeWidth="4" strokeLinecap="round" /></g>);
    case 'plant':
      return (<g><path d="M30 62 h40 l-6 28 h-28 z" fill={accent} {...S} /><path d="M50 62 v-24 M50 44 q-18 -6 -20 -24 q16 2 20 18 M50 40 q14 -10 22 -24 q4 18 -22 28" fill="#BFE6A0" {...S} /></g>);
    case 'bus':
      return (<g><rect x="12" y="20" width="76" height="52" rx="10" fill={fill} {...S} /><rect x="20" y="28" width="60" height="20" rx="3" fill={accent} opacity=".35" /><circle cx="30" cy="76" r="7" fill={fill} {...S} /><circle cx="70" cy="76" r="7" fill={fill} {...S} /></g>);
    case 'gate':
      return (<g><rect x="12" y="34" width="20" height="54" rx="4" fill={fill} {...S} /><rect x="68" y="34" width="20" height="54" rx="4" fill={fill} {...S} /><path d="M32 52 h18 M68 52 h-18" stroke={accent} strokeWidth="6" strokeLinecap="round" /><rect x="16" y="40" width="12" height="8" rx="2" fill={accent} /></g>);
    case 'strap':
      return (<g><line x1="10" y1="12" x2="90" y2="12" {...S} /><path d="M50 12 v34" {...S} /><path d="M38 46 h24 l-4 28 q-8 8 -16 0 z" fill={accent} opacity=".85" {...S} /></g>);
    case 'stairs':
      return (<g><path d="M10 88 h20 v-18 h20 v-18 h20 v-18 h20 v54 z" fill={fill} {...S} /><path d="M74 14 l12 -6" stroke={accent} strokeWidth="5" strokeLinecap="round" /></g>);
    case 'store':
      return (<g><rect x="12" y="34" width="76" height="54" rx="4" fill={fill} {...S} /><path d="M8 34 l8 -20 h68 l8 20 z" fill={accent} {...S} /><rect x="40" y="56" width="20" height="32" fill={accent} opacity=".25" {...S} /></g>);
    case 'elevator':
      return (<g><rect x="16" y="10" width="68" height="82" rx="4" fill={fill} {...S} /><line x1="50" y1="10" x2="50" y2="92" {...S} /><path d="M88 34 l6 -8 l6 8 z M88 46 l6 8 l6 -8 z" fill={accent} transform="translate(-8 0)" /></g>);
    case 'copier':
      return (<g><rect x="12" y="36" width="76" height="44" rx="6" fill={fill} {...S} /><path d="M24 36 l6 -18 h40 l6 18" fill={accent} opacity=".4" {...S} /><rect x="28" y="62" width="44" height="10" rx="2" fill={accent} /></g>);
    case 'chair':
      return (<g><rect x="30" y="12" width="40" height="40" rx="10" fill={accent} opacity=".8" {...S} /><rect x="24" y="50" width="52" height="12" rx="5" fill={fill} {...S} /><line x1="50" y1="62" x2="50" y2="80" {...S} /><path d="M32 88 l18 -8 l18 8" fill="none" {...S} /></g>);
    default:
      return (<g><path d="M50 90 q-30 -34 -30 -52 a30 30 0 0 1 60 0 q0 18 -30 52 z" fill={accent} {...S} /><circle cx="50" cy="38" r="11" fill={fill} {...S} /></g>);
  }
}

export interface SceneSvgProps {
  setId: string;
  order: number;
  stationName: string;
  scene: string;
  className?: string;
  compact?: boolean;
}

/** 지점 아이콘 + 소재 이모지 2~3개 + 팔레트 */
export function SceneSvg({ setId, order, stationName, scene, className, compact }: SceneSvgProps) {
  const [bg1, bg2, accent] = paletteFor(setId, order - 1);
  const emojis = motifEmojis(scene, compact ? 2 : 3);
  const gid = `g-${setId}-${order}`.replace(/[^a-zA-Z0-9-]/g, '');
  const spots: [number, number, number][] = [[214, 58, -10], [262, 104, 8], [196, 128, -4]];
  return (
    <svg viewBox="0 0 320 180" className={className} role="img" aria-label={`${order}번 지점 ${stationName} 장면 그림`}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={bg1} />
          <stop offset="1" stopColor={bg2} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="320" height="180" rx="14" fill={`url(#${gid})`} />
      <path d="M0 140 Q 160 118 320 140 L320 180 L0 180 Z" fill="#FFFFFF" opacity=".35" />
      <circle cx="252" cy="40" r="56" fill="#FFFFFF" opacity=".25" />
      <g transform="translate(40 44) scale(1.05)">
        <ellipse cx="50" cy="96" rx="40" ry="6" fill="#16181D" opacity=".12" />
        <Icon kind={stationKind(stationName)} accent={accent} />
      </g>
      {emojis.map((e, i) => (
        <text key={i} x={spots[i][0]} y={spots[i][1]} fontSize={i === 0 ? 46 : 36} textAnchor="middle" dominantBaseline="middle" transform={`rotate(${spots[i][2]} ${spots[i][0]} ${spots[i][1]})`}>
          {e}
        </text>
      ))}
      <g>
        <circle cx="26" cy="26" r="17" fill="#16181D" />
        <text x="26" y="27" fill="#FFFFFF" fontSize="17" fontWeight="800" textAnchor="middle" dominantBaseline="middle" fontFamily="system-ui, sans-serif">
          {order}
        </text>
      </g>
    </svg>
  );
}
