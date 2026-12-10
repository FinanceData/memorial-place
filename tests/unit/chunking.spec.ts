import { describe, expect, it } from 'vitest';
import { actSizeFor, assignStations, chunkText, needsCheck, planActs, splitItems } from '../../src/lib/chunking';
import { TEMPLATES } from '../../src/data/templates';

const OSI = `OSI 7계층 요약:
1. 물리 계층: 비트 전송, 허브·리피터, 케이블
2. 데이터링크 계층: 프레임, MAC 주소, 스위치
3. 네트워크 계층: 패킷, IP 주소, 라우터
4. 전송 계층: 세그먼트, TCP/UDP, 포트 번호
5. 세션 계층: 대화 제어, 동기점
6. 표현 계층: 암호화, 압축, 형식 변환
7. 응용 계층: HTTP, FTP, SMTP, DNS`;

describe('chunking', () => {
  it('번호 목록을 항목 단위로 나누고 제목 줄은 버린다', () => {
    const { chunks } = chunkText(OSI);
    expect(chunks).toHaveLength(7);
    expect(chunks[0].answer.startsWith('물리 계층')).toBe(true);
    expect(chunks[6].order).toBe(7);
    expect(chunks[0].keywords.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0].keywords).toContain('물리');
  });

  it('불릿·이어지는 줄을 합친다', () => {
    const items = splitItems('- 적합성 원칙: 권유할 때\n  고객 정보를 고려\n- 적정성 원칙: 권유 없이 요청\n• 설명의무: 이해할 수 있게 설명');
    expect(items).toEqual(['적합성 원칙: 권유할 때 고객 정보를 고려', '적정성 원칙: 권유 없이 요청', '설명의무: 이해할 수 있게 설명']);
  });

  it('표시가 없으면 줄바꿈, 한 문단이면 문장 단위로 나눈다', () => {
    expect(splitItems('강화도 조약 1876\n갑신정변 1884\n동학농민운동 1894')).toHaveLength(3);
    expect(splitItems('첫째 문장이다. 둘째 문장이다. 셋째 문장이다.')).toHaveLength(3);
    expect(chunkText('').chunks).toHaveLength(0);
  });

  it('20개를 넘으면 1막/2막으로 균등 분할하고, D-7 미만이면 10개 단위로 줄인다', () => {
    const text = Array.from({ length: 25 }, (_, i) => `${i + 1}. 항목${i + 1}: 설명 ${i + 1}번`).join('\n');
    const { chunks } = chunkText(text);
    expect(chunks).toHaveLength(25);
    expect(planActs(25).map((a) => a.length)).toEqual([13, 12]);
    expect(planActs(12).map((a) => a.length)).toEqual([12]);
    expect(actSizeFor(5)).toBe(10);
    expect(actSizeFor(30)).toBe(20);
    expect(planActs(25, actSizeFor(3)).map((a) => a.length)).toEqual([9, 8, 8]);
  });

  it('40개 상한을 넘으면 잘라내고 잘린 수를 알려 준다', () => {
    const text = Array.from({ length: 45 }, (_, i) => `- 항목 ${i + 1} 내용`).join('\n');
    const r = chunkText(text);
    expect(r.chunks).toHaveLength(40);
    expect(r.dropped).toBe(5);
  });

  it('지점을 순서대로 배정하고 수치·조문 항목은 확인 필요로 본다', () => {
    const { chunks } = chunkText(OSI);
    const assigned = assignStations(chunks, TEMPLATES[0].stations);
    expect(assigned.map((c) => c.stationId)).toEqual(['s1', 's2', 's3', 's4', 's5', 's6', 's7']);
    expect(needsCheck({ answer: '1876년 강화도 조약' })).toBe(true);
    expect(needsCheck({ answer: '물리 계층 (Physical Layer)' })).toBe(false);
  });

  it('템플릿 3종은 각 10지점이며 이름이 서로 다르다', () => {
    for (const t of TEMPLATES) {
      expect(t.stations).toHaveLength(10);
      expect(new Set(t.stations.map((s) => s.name)).size).toBe(10);
    }
  });
});

describe('제목 줄 처리', () => {
  it('번호 목록 앞의 짧은 제목 줄은 항목으로 세지 않는다', () => {
    const text = '데이터베이스 정규화 핵심 10\n1. 삽입 이상: 불필요한 데이터까지 넣어야 함\n2. 삭제 이상: 필요한 정보까지 사라짐\n3. 갱신 이상: 일부만 고쳐져 어긋남';
    const { chunks } = chunkText(text);
    expect(chunks).toHaveLength(3);
    expect(chunks[0].answer.startsWith('삽입 이상')).toBe(true);
  });
});
