// 키 없이 동작하는 규칙 기반 분해·장면 템플릿 (과장 + 움직임 + 감정을 반드시 포함)
import type { Chunk, Station } from '../types';
import { chunkText } from '../lib/chunking';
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
const SIZE = ['집채만 한', '천장에 닿을 만큼 거대한', '산더미처럼 쌓인', '수천 개로 불어난', '코끼리만 한'];
const COLOR = ['형광 분홍색', '번쩍이는 금색', '새파란', '눈이 시린 노란색', '연기를 뿜는 보라색', '빨갛게 달아오른'];
const MOTION = [
  '데굴데굴 굴러와 내 발등을 찧는다',
  '공중으로 튀어 올라 머리 위를 빙빙 돈다',
  '와르르 쏟아져 발목까지 차오른다',
  '스르르 미끄러져 와 내 팔을 붙잡는다',
  '로켓처럼 솟구쳐 천장을 뚫는다',
  '팽이처럼 돌며 사방으로 불꽃을 튀긴다',
];
const EMOTION = [
  '나는 깜짝 놀라 뒤로 넘어진다',
  '웃음이 터져 배를 잡고 주저앉는다',
  '나는 당황해 비명을 지른다',
  '어이가 없어 입을 벌린 채 굳는다',
  '나는 코를 막고 뒷걸음친다',
  '가슴이 쿵쾅거려 숨을 몰아쉰다',
];
const RESIDUE = ['잔상', '부스러기', '메아리', '그림자', '향기', '발자국'];

function arrivalPhrase(obj: string, k: number): string {
  return ARRIVE[k % ARRIVE.length](obj);
}

/** 한 지점의 장면 1개(seed가 다르면 다른 장면) */
export function fallbackScene(chunk: Pick<Chunk, 'answer' | 'keywords' | 'order'>, station: Pick<Station, 'name'>, seed: number, nextStation?: Pick<Station, 'name'>): { scene: string; link: string } {
  const r = rng(seed * 7919 + chunk.order * 104729);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const kws = chunk.keywords.length ? chunk.keywords : [chunk.answer.split(/[\s(—]/)[0] || chunk.answer];
  const k1 = kws[0];
  const k2 = kws[1] ?? kws[0];
  const obj = stationObject(station.name);
  const form = Math.floor(r() * 3);
  let scene: string;
  if (form === 0) {
    scene = `${arrivalPhrase(obj, Math.floor(r() * 4))}, ${pick(SIZE)} ${josa(`'${k1}'`, '이/가')} ${pick(MOTION)}. ${josa(`'${k2}'`, '이/가')} 새겨진 ${pick(COLOR)} 깃발이 얼굴을 때리고, ${pick(EMOTION)}.`;
  } else if (form === 1) {
    scene = `${arrivalPhrase(obj, Math.floor(r() * 4))}, 그 안에서 ${pick(COLOR)} ${josa(`'${k1}'`, '이/가')} 튀어나오더니 ${pick(MOTION)}. 뒤따라 ${pick(SIZE)} ${josa(`'${k2}'`, '이/가')} 천둥 같은 소리를 내고, ${pick(EMOTION)}.`;
  } else {
    scene = `${station.name}에 들어서자 바닥이 흔들리며 ${pick(SIZE)} ${josa(`'${k1}'`, '이/가')} 솟아오른다. 꼭대기에서 ${josa(`'${k2}'`, '이/가')} ${pick(COLOR)} 불꽃처럼 터지자, ${pick(EMOTION)}.`;
  }
  const link = nextStation ? `${k1}의 ${josa(pick(RESIDUE), '이/가')} ${nextStation.name}까지 따라온다.` : '';
  return { scene, link };
}

export function fallbackScenes(chunks: Pick<Chunk, 'answer' | 'keywords' | 'order'>[], stations: Station[], seed: number): { order: number; scene: string; link: string }[] {
  const sorted = [...stations].sort((a, b) => a.order - b.order);
  return chunks.map((c, i) => ({ order: c.order, ...fallbackScene(c, sorted[i] ?? { name: `${i + 1}번 지점` }, seed + i, sorted[i + 1] && i + 1 < chunks.length ? sorted[i + 1] : undefined) }));
}
