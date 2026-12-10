// 규칙 기반 청크 분해 — 순수 함수 (AI 키가 없을 때의 본선 경로)
import type { Chunk, Station } from '../types';
import { josa } from './josa';

export const MAX_INPUT = 20000;
export const ACT_SIZE = 20; // 세션당 상한
export const SHORT_ACT_SIZE = 10; // D-day 7일 미만일 때 제안 크기
export const TARGET_MIN = 10;
export const HARD_MAX = 40; // 한 번에 받는 최대 항목(초과분은 잘라내고 알린다)

const BULLET = /^\s*(?:[-*•·●○◦▪▫■□▶▷►→✓✔☐☑]|\(\d{1,2}\)|\d{1,2}\s*[.)](?!\d)|[①-⑳]|[가-하][.)]|[a-zA-Z][.)]|\[\d{1,2}\])\s*/;
const HEADING = /^(#{1,6}\s+.+|.{1,40}[:：])$/;
const SEP = /\s*(?::|：|—|–|=|→|⇒)\s*|\s+-\s+/;
const UNDERSTANDING = /원리|이유|왜 |때문|증명|과정을|메커니즘|어떻게|이해해야/;

const STOP = new Set([
  '그리고', '및', '등', '하는', '있다', '있는', '것', '수', '위해', '위한', '대한', '대해', '통해', '경우', '한다', '된다',
  '이다', '하며', '하고', '되는', '같은', '모든', '또는', '혹은', '가장', '매우', '사용', '사용한다', '말한다', '의미',
  '나타낸다', '있음', '없음', '해당', '관련', '이런', '그런', '여러', '다른', '각각', '때문', '이후', '이전', '정도',
  '함께', '서로', '일부', '문제', '하나', '하는', '것이', '모두', '전부', '바로', '먼저', '자주', '항상', '다시', '모든', '어떤', '무엇',
]);
const PARTICLE = /(으로써|으로서|에서는|에게서|이라는|으로|에서|에게|까지|부터|처럼|보다|이며|이고|과의|와의|은|는|이|가|을|를|의|에|와|과|도|만|로)$/;

export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\t 　]/g, ' ')
    .replace(/ {2,}/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isHeading(line: string): boolean {
  return HEADING.test(line) && !BULLET.test(line);
}

export function splitSentences(p: string): string[] {
  return p
    .split(/(?<=[.!?。])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

/** 번호·불릿·줄바꿈 기준으로 항목을 나눈다 */
export function splitItems(text: string): string[] {
  const lines = normalizeText(text).split('\n');
  const markerLines = lines.filter((l) => BULLET.test(l)).length;
  const items: string[] = [];
  if (markerLines >= 2) {
    let cur: string | null = null;
    for (const line of lines) {
      if (!line) {
        if (cur) items.push(cur);
        cur = null;
        continue;
      }
      if (BULLET.test(line)) {
        if (cur) items.push(cur);
        cur = line.replace(BULLET, '').trim();
      } else if (isHeading(line)) {
        if (cur) items.push(cur);
        cur = null;
      } else if (cur) {
        cur += ' ' + line;
      } else if (line.length <= 40 && !SEP.test(line)) {
        // 번호 목록 앞뒤의 짧은 제목 줄("데이터베이스 정규화 핵심 10")은 항목이 아니다
        continue;
      } else {
        items.push(line);
      }
    }
    if (cur) items.push(cur);
  } else {
    const content = lines.filter((l) => l && !isHeading(l));
    if (content.length >= 2) items.push(...content);
    else items.push(...splitSentences(content.join(' ')));
  }
  // 너무 긴 항목은 의미 단위(문장)로 2개까지 쪼갠다
  const out: string[] = [];
  for (const it of items) {
    const clean = it.replace(BULLET, '').trim();
    if (clean.length < 2) continue;
    if (clean.length > 120) {
      const ss = splitSentences(clean);
      if (ss.length >= 2) {
        const mid = Math.ceil(ss.length / 2);
        out.push(ss.slice(0, mid).join(' '), ss.slice(mid).join(' '));
        continue;
      }
    }
    out.push(clean);
  }
  return out;
}

export function parseItem(item: string): { term?: string; def: string } {
  const m = SEP.exec(item);
  if (m && m.index > 0) {
    const term = item.slice(0, m.index).trim();
    const def = item.slice(m.index + m[0].length).trim();
    if (term.length <= 30 && def.length >= 2) return { term, def };
  }
  return { def: item.trim() };
}

export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,·]+$/, '') + '…';
}

// '불필요한'·'허용하는'·'제거한다'처럼 명사+하다 꼴이면 명사만 남긴다
const HADA = /(하는|하고|하며|하여|해야|한다|하다|된다|되는|되어|시킨|시켜|한)$/;

export function tokenize(s: string): string[] {
  return s
    .split(/[\s,·・/()[\]{}<>:;"'“”‘’!?.…—–=→⇒+~]+/)
    .map((t) => (t.length >= 3 ? t.replace(PARTICLE, '') : t))
    .map((t) => (t.length >= 3 && /^[가-힣]+$/.test(t) && HADA.test(t) && t.replace(HADA, '').length >= 2 ? t.replace(HADA, '') : t))
    .filter((t) => (t.length >= 2 || /^[A-Za-z0-9]{2,}$/.test(t)) && !STOP.has(t));
}

/** 용언처럼 끝나는 낱말(지우면·고쳐져·어긋나)인가 — 장면 소재·채점 키워드로는 약하다 */
export function isPredicateLike(t: string): boolean {
  return /[가-힣]$/.test(t) && (/(한|면|져|야|는|던|된|운|게|고|며|서|다|해|되|나|지|을|를|른|린|진)$/.test(t) || (t.length === 2 && /[이가은는]$/.test(t)));
}

export function extractKeywords(term: string | undefined, def: string, max = 5): string[] {
  const out: string[] = [];
  const push = (t: string) => {
    if (out.length < max && !out.some((o) => o === t || o.includes(t) || t.includes(o))) out.push(t);
  };
  // 용언처럼 끝나는 낱말(불필요한·지우면·고쳐져)은 장면 소재·채점 키워드로 약하므로 명사 다음으로 미룬다
  const predicate = isPredicateLike;
  if (term) tokenize(term).forEach(push);
  const defTokens = tokenize(def);
  defTokens.filter((t) => /[0-9A-Za-z]/.test(t)).forEach(push);
  const byLength = [...defTokens].sort((a, b) => b.length - a.length);
  byLength.filter((t) => !predicate(t)).forEach(push);
  byLength.filter(predicate).forEach(push);
  return out;
}

function buildHint(term: string | undefined, keywords: string[]): string {
  const head = (term ?? keywords[0] ?? '').replace(/\s+/g, '');
  if (!head) return '';
  return `${josa(`'${head[0]}'`, '으로/로')} 시작 · ${head.length}글자 · 핵심어 ${keywords.length}개`;
}

export interface ChunkTextResult {
  chunks: Chunk[];
  dropped: number; // HARD_MAX 초과로 잘린 항목 수
}

/** 텍스트 → Chunk[] (stationId·scene은 비어 있음: 지점 배정·장면 생성 단계에서 채운다) */
export function chunkText(text: string, hardMax = HARD_MAX): ChunkTextResult {
  const items = splitItems(text.slice(0, MAX_INPUT));
  const kept = items.slice(0, hardMax);
  const chunks = kept.map((item, i): Chunk => {
    const { term, def } = parseItem(item);
    const full = term ? `${term} — ${def}` : def;
    const answer = full.length <= 48 ? full : term ? `${term} — ${truncate(def, Math.max(12, 44 - term.length))}` : truncate(def, 44);
    const keywords = extractKeywords(term, def);
    return {
      id: `c${i + 1}`,
      order: i + 1,
      stationId: '',
      answer,
      keywords,
      hint: buildHint(term, keywords),
      scene: '',
      link: '',
      examPoint: item,
      needsUnderstanding: UNDERSTANDING.test(item) || undefined,
      tags: [],
    };
  });
  // 여러 청크에 같이 나오는 낱말(예: '이상')은 장면의 주인공이 되지 않도록 뒤로 보낸다
  const df = new Map<string, number>();
  chunks.forEach((c) => new Set(c.keywords).forEach((k) => df.set(k, (df.get(k) ?? 0) + 1)));
  for (const c of chunks) c.keywords = [...c.keywords].sort((a, b) => Number((df.get(a) ?? 0) > 1) - Number((df.get(b) ?? 0) > 1));
  return { chunks, dropped: Math.max(0, items.length - kept.length) };
}

/** 20개(또는 10개)를 넘으면 1막/2막…으로 균등 분할한 인덱스 묶음 */
export function planActs(count: number, actSize = ACT_SIZE): number[][] {
  if (count <= 0) return [];
  const acts = Math.ceil(count / actSize);
  const base = Math.floor(count / acts);
  let extra = count % acts;
  const out: number[][] = [];
  let start = 0;
  for (let a = 0; a < acts; a++) {
    const size = base + (extra > 0 ? 1 : 0);
    if (extra > 0) extra--;
    out.push(Array.from({ length: size }, (_, k) => start + k));
    start += size;
  }
  return out;
}

/** D-day가 7일 미만이면 10개씩 줄여 제안한다 */
export function actSizeFor(daysLeft: number | undefined): number {
  return daysLeft !== undefined && daysLeft < 7 ? SHORT_ACT_SIZE : ACT_SIZE;
}

/** 청크를 순서대로 지점에 배정(지점이 부족하면 남는 청크는 빈 stationId) */
export function assignStations(chunks: Chunk[], stations: Station[]): Chunk[] {
  const sorted = [...stations].sort((a, b) => a.order - b.order);
  return chunks.map((c, i) => ({ ...c, order: i + 1, stationId: sorted[i]?.id ?? '' }));
}

/** 수치·연도·조문이 들어간 항목 → '확인 필요' 표시 대상 */
export function needsCheck(c: Pick<Chunk, 'answer' | 'examPoint' | 'hint'>): boolean {
  const t = `${c.answer} ${c.examPoint ?? ''}`;
  return /\d/.test(t) || /법|조문|과태료|조약|공시|시행령/.test(t);
}
