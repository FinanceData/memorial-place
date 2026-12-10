// 키 없이 동작하는 규칙 기반 분해·장면 템플릿 (과장 + 움직임 + 감정을 반드시 포함)
import type { Chunk, Station } from '../types';
import { chunkText, isPredicateLike, tokenize } from '../lib/chunking';
import { rng } from '../lib/grading';
import { josa } from '../lib/josa';

export function fallbackAnalyze(text: string, max: number): Chunk[] {
  return chunkText(text, max).chunks;
}

const OBJECTS: [RegExp, string][] = [
  [/현관|출입문/, '문손잡이'],
  [/신발/, '신발장 문'],
  [/소파/, '소파 쿠션'],
  [/TV|티비/, 'TV 화면'],
  [/싱크대/, '수도꼭지'],
  [/냉장고/, '냉장고 문'],
  [/침대/, '이불'],
  [/거울/, '거울'],
  [/베란다|건조대/, '빨래건조대'],
  [/정류장/, '정류장 표지판'],
  [/개찰구/, '카드 단말기'],
  [/스크린도어/, '스크린도어 유리'],
  [/손잡이/, '손잡이'],
  [/통로/, '통로 벽'],
  [/승강장/, '승강장 의자'],
  [/계단/, '계단 난간'],
  [/편의점/, '진열대'],
  [/엘리베이터/, '층 버튼'],
  [/프런트|데스크|명부/, '방문자 명부'],
  [/회의실 문|유리문/, '유리문'],
  [/테이블|탁자/, '테이블 상판'],
  [/정수기/, '정수기 꼭지'],
  [/커피/, '커피머신'],
  [/복사기|프린터/, '복사기 뚜껑'],
  [/팀장|의자/, '회전의자'],
  [/화분/, '화분 흙'],
  [/책상/, '책상 서랍'],
];

export function stationObject(name: string): string {
  return OBJECTS.find(([re]) => re.test(name))?.[1] ?? `${name} 한가운데`;
}

const ARRIVE: ((o: string) => string)[] = [
  (o) => `${o}에 손을 대자`,
  (o) => `${o} 앞에 서자`,
  (o) => `${josa(o, '을/를')} 툭 건드리자`,
  (o) => `${josa(o, '을/를')} 바라보는 순간`,
];
// 한 세트 안에서 같은 그림이 반복되지 않도록 각 목록을 12개씩 두고, 지점 순서마다 다른 칸을 고른다
const SIZE = ['집채만 한', '천장에 닿을 만큼 거대한', '산더미처럼 쌓인', '수천 개로 불어난', '코끼리만 한', '기차만큼 길쭉한', '손톱만큼 작아진', '풍선처럼 부푼', '탑처럼 높이 쌓인', '고래만 한', '눈사람처럼 둥근', '끝없이 늘어나는'];
const COLOR = ['형광 분홍색', '번쩍이는 금색', '새파란', '눈이 시린 노란색', '연보라색', '빨갛게 달아오른', '초록 형광', '은빛', '무지갯빛', '까맣게 그을린', '주황 줄무늬', '투명한 유리'];
const PROP = ['풍선', '폭죽', '왕관', '로켓', '물고기', '거북이', '우산', '눈덩이', '나비', '트로피', '피자', '수박'];
const MOTION = [
  '데굴데굴 굴러와 내 발등을 찧는다',
  '공중으로 튀어 올라 머리 위를 빙빙 돈다',
  '와르르 쏟아져 발목까지 차오른다',
  '스르르 미끄러져 와 내 팔을 붙잡는다',
  '로켓처럼 솟구쳐 천장을 뚫는다',
  '팽이처럼 돌며 사방으로 튄다',
  '쿵쿵 뛰며 바닥을 울린다',
  '부풀어 오르다 펑 터진다',
  '물살처럼 밀려와 나를 덮친다',
  '자석처럼 내 손에 철썩 달라붙는다',
  '줄넘기하듯 통통 튀어 다닌다',
  '빙글빙글 돌며 노래를 부른다',
];
const EMOTION = [
  '나는 깜짝 놀라 뒤로 넘어진다',
  '웃음이 터져 배를 잡고 주저앉는다',
  '나는 당황해 비명을 지른다',
  '어이가 없어 입을 벌린 채 굳는다',
  '나는 코를 막고 뒷걸음친다',
  '가슴이 쿵쾅거려 숨을 몰아쉰다',
  '너무 웃겨 눈물이 찔끔 난다',
  '깜짝 놀라 손에 든 컵을 떨어뜨린다',
  '소름이 돋아 어깨를 움츠린다',
  '얼굴이 화끈 달아오른다',
  '두근거려 발을 동동 구른다',
  '놀라서 딸꾹질이 멈추지 않는다',
];
const RESIDUE = ['잔상', '부스러기', '메아리', '그림자', '향기', '발자국'];

/** 순서(order)마다 서로 다른 칸: 12칸 목록에서 5칸씩 건너뛴다(12와 서로소라 12개 안에서 겹치지 않음) */
const slot = <T,>(pool: T[], base: number, order: number, step = 5) => pool[(((base + order * step) % pool.length) + pool.length) % pool.length];

type Parts = { st: string; obj: string; k1: string; k2: string; size: string; color: string; prop: string; motion: string; emotion: string; arrive: string };
const q = (k: string) => `'${k}'`;
const FORMS: ((p: Parts) => string)[] = [
  (p) => `${p.arrive}, ${p.size} ${josa(q(p.k1), '이/가')} ${p.motion}. ${josa(q(p.k2), '이/가')} 새겨진 ${p.color} ${josa(p.prop, '이/가')} 얼굴을 스치고, ${p.emotion}.`,
  (p) => `${p.arrive}, 그 안에서 ${p.color} ${josa(q(p.k1), '이/가')} 튀어나오더니 ${p.motion}. 뒤따라 ${p.size} ${josa(q(p.k2), '이/가')} ${josa(p.prop, '을/를')} 들고 나타나고, ${p.emotion}.`,
  (p) => `${p.st} 앞에 다다르자 바닥이 흔들리며 ${p.size} ${josa(q(p.k1), '이/가')} 솟아오른다. 꼭대기에서 ${josa(q(p.k2), '이/가')} ${p.color} ${p.prop}처럼 터지자, ${p.emotion}.`,
  (p) => `${p.st} 위에 ${p.size} ${josa(p.prop, '이/가')} 놓여 있다. 그 속에서 ${josa(q(p.k1), '이/가')} ${p.motion}. 뒤로 ${p.color} ${q(p.k2)} 글자가 번쩍이고, ${p.emotion}.`,
  (p) => `${p.arrive}, 하늘에서 ${p.color} ${josa(q(p.k1), '이/가')} 비처럼 쏟아진다. ${p.size} ${josa(p.prop, '이/가')} ${josa(q(p.k2), '을/를')} 외치며 ${p.motion}. ${p.emotion}.`,
  (p) => `${p.arrive}, ${p.size} ${josa(q(p.k1), '이/가')} 나를 향해 ${p.motion}. 손에 쥔 ${p.color} ${p.prop}에는 ${josa(q(p.k2), '이/가')} 적혀 있고, ${p.emotion}.`,
  (p) => `${p.arrive}, ${p.st} 전체가 흔들린다. 한가운데서 ${josa(q(p.k1), '와/과')} ${josa(q(p.k2), '이/가')} ${p.size} ${josa(p.prop, '을/를')} 주고받으며 ${p.motion}. ${p.emotion}.`,
  (p) => `${p.st}에 도착하니 ${p.size} ${q(p.k1)} 동상이 서 있다. 동상이 눈을 번쩍 뜨더니 ${p.color} ${p.prop}에 ${josa(q(p.k2), '을/를')} 써서 던지고, ${p.emotion}.`,
];
const LINKS: ((p: Parts & { next: string; residue: string }) => string)[] = [
  (p) => `${p.k1}의 ${josa(p.residue, '이/가')} ${p.next}까지 따라온다.`,
  (p) => `${josa(p.prop, '이/가')} 데굴데굴 굴러가 ${p.next} 앞에서 멈춘다.`,
  (p) => `${q(p.k2)} 소리가 메아리치며 ${p.next} 쪽으로 번진다.`,
];

/** 한 지점의 장면 1개(seed가 다르면 다른 장면, 같은 세트 안에서는 순서마다 다른 그림) */
export function fallbackScene(chunk: Pick<Chunk, 'answer' | 'keywords' | 'order'>, station: Pick<Station, 'name'>, seed: number, nextStation?: Pick<Station, 'name'>): { scene: string; link: string } {
  const r = rng(seed * 7919 + 104729);
  const base = Math.floor(r() * 1000);
  const o = chunk.order;
  const kws = chunk.keywords.length ? chunk.keywords : [chunk.answer.split(/[\s(—]/)[0] || chunk.answer];
  const k1 = kws[0];
  const others = kws.filter((k, i) => i > 0 && !k1.includes(k) && !k.includes(k1));
  const k2 = others.find((k) => !isPredicateLike(k)) ?? others[0] ?? kws[0];
  const obj = stationObject(station.name);
  const parts: Parts = {
    st: station.name,
    obj,
    k1,
    k2,
    size: slot(SIZE, base, o),
    color: slot(COLOR, base + 3, o),
    prop: slot(PROP, base + 7, o),
    motion: slot(MOTION, base + 1, o),
    emotion: slot(EMOTION, base + 5, o),
    arrive: ARRIVE[(base + o) % ARRIVE.length](obj),
  };
  const scene = FORMS[(base + o) % FORMS.length](parts);
  const link = nextStation ? LINKS[(base + o) % LINKS.length]({ ...parts, next: nextStation.name, residue: slot(RESIDUE, base, o, 1) }) : '';
  return { scene, link };
}

export function fallbackScenes(chunks: Pick<Chunk, 'answer' | 'keywords' | 'order'>[], stations: Station[], seed: number): { order: number; scene: string; link: string }[] {
  const sorted = [...stations].sort((a, b) => a.order - b.order);
  // 한 세트는 같은 seed로 만든다: 순서마다 다른 칸을 고르므로 카드끼리 그림이 겹치지 않는다
  return chunks.map((c, i) => ({ order: c.order, ...fallbackScene(c, sorted[i] ?? { name: `${i + 1}번 지점` }, seed, sorted[i + 1] && i + 1 < chunks.length ? sorted[i + 1] : undefined) }));
}

/** 규칙 기반 문장 틀의 고정 낱말(소재가 아니다) — 소재 중복 검사에서 뺀다 */
export const FALLBACK_SKELETON_WORDS: string[] = (() => {
  const blank: Parts = { st: '·', obj: '·', k1: '·', k2: '·', size: '·', color: '·', prop: '·', motion: '·', emotion: '·', arrive: '·' };
  const texts = [...FORMS.map((f) => f(blank)), ...ARRIVE.map((a) => a('·')), ...LINKS.map((l) => l({ ...blank, next: '·', residue: '·' }))];
  return [...new Set(texts.flatMap((t) => tokenize(t)))];
})();
