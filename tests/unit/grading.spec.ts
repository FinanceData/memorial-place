import { describe, expect, it } from 'vitest';
import { answerHead, buildChoices, gradeAnswer, normalizeAnswer } from '../../src/lib/grading';
import osi from '../../src/data/demo-osi7.json';
import fin from '../../src/data/demo-finance10.json';
import type { Chunk } from '../../src/types';

const osiChunks = osi.chunks as Chunk[];
const finChunks = fin.chunks as Chunk[];

describe('grading', () => {
  it('키워드 2개 이상이면 정답', () => {
    const r = gradeAnswer('프레임을 MAC 주소로 보낸다', osiChunks[1]);
    expect(r.correct).toBe(true);
    expect(r.reason).toBe('keywords');
    expect(r.matched).toEqual(expect.arrayContaining(['프레임', 'MAC 주소']));
  });

  it('키워드 1개뿐이면 오답', () => {
    expect(gradeAnswer('공정성', finChunks[0]).correct).toBe(false);
    expect(gradeAnswer('자본시장법의 목적', finChunks[0]).correct).toBe(false);
  });

  it('alias 완전일치는 정답(공백·조사 무시)', () => {
    expect(gradeAnswer('2계층', osiChunks[1]).reason).toBe('alias');
    expect(gradeAnswer('  data link ', osiChunks[1]).correct).toBe(true);
    expect(gradeAnswer('7계층이요', osiChunks[6]).correct).toBe(true);
  });

  it('정답의 핵심 표현(괄호 앞)을 쓰면 정답', () => {
    expect(answerHead('물리 계층 (Physical Layer)')).toBe('물리 계층');
    expect(answerHead('적합성 원칙 — 권유할 때')).toBeNull();
    expect(gradeAnswer('물리계층입니다', osiChunks[0]).correct).toBe(true);
  });

  it('빈 입력은 오답, 정규화는 공백·부호를 지운다', () => {
    expect(gradeAnswer('   ', osiChunks[0]).reason).toBe('empty');
    expect(normalizeAnswer('MAC 주소·스위치!')).toBe('mac주소스위치');
  });

  it('4지선다는 정답 1개 + 같은 세트의 다른 정답 3개, 같은 시드면 같은 순서', () => {
    const a = buildChoices(osiChunks[2], osiChunks, 42);
    const b = buildChoices(osiChunks[2], osiChunks, 42);
    expect(a).toHaveLength(4);
    expect(a.map((c) => c.id)).toEqual(b.map((c) => c.id));
    expect(a.filter((c) => c.id === osiChunks[2].id)).toHaveLength(1);
    expect(new Set(a.map((c) => c.id)).size).toBe(4);
  });
});
