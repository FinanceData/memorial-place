import { useEffect, useRef, useState } from 'react';
import type { Chunk, PalaceSet } from '../types';
import { buildChoices, gradeAnswer, type GradeResult } from '../lib/grading';
import { stationOf } from './useSet';
import { Badges } from './SceneCard';

export type PadMode = 'pick' | 'choice';

export interface PadResult {
  correct: boolean;
  grade?: GradeResult;
  chosen?: Chunk;
}

/** 지점명만 보여 주고(장면은 가림) 정답을 꺼내게 한다. 채점 전에는 해설을 절대 보여 주지 않는다 */
export function AnswerPad({ set, chunk, mode, seed, onGraded, onNext, nextLabel = '다음 문제' }: { set: PalaceSet; chunk: Chunk; mode: PadMode; seed: number; onGraded: (r: PadResult) => void; onNext: () => void; nextLabel?: string }) {
  const [input, setInput] = useState('');
  const [result, setResult] = useState<PadResult | null>(null);
  const [showScene, setShowScene] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const station = stationOf(set, chunk.stationId);
  const choices = mode === 'choice' ? buildChoices(chunk, set.chunks, seed) : [];

  useEffect(() => {
    setInput('');
    setResult(null);
    setShowScene(false);
    setShowHint(false);
    if (mode === 'pick') setTimeout(() => inputRef.current?.focus(), 30);
  }, [chunk.id, mode, seed]);

  useEffect(() => {
    if (result) setTimeout(() => nextRef.current?.focus(), 30);
  }, [result]);

  const submit = (r: PadResult) => {
    setResult(r);
    onGraded(r);
  };

  return (
    <div className="flex flex-col gap-4" data-testid="answer-pad">
      <div className="panel flex flex-col gap-2 p-5">
        <div className="text-[13px] font-semibold text-sub">{chunk.order}번 방</div>
        <h2 className="m-0 text-[26px] font-extrabold" data-testid="quiz-station">
          {station?.name}
        </h2>
        <p className="m-0 text-[15px] text-sub">이 방에 무엇을 놓아 두었나요? 장면을 떠올려 정답을 꺼내 보세요.</p>
        <div className="flex flex-wrap gap-2">
          {!result && (
            <>
              <button type="button" className="btn btn-ghost min-h-[36px] px-2 text-[14px] text-pen" onClick={() => setShowScene((v) => !v)} aria-expanded={showScene}>
                {showScene ? '장면 가리기' : '장면 떠올리기 힌트'}
              </button>
              {chunk.hint && (
                <button type="button" className="btn btn-ghost min-h-[36px] px-2 text-[14px] text-pen" onClick={() => setShowHint((v) => !v)} aria-expanded={showHint}>
                  {showHint ? '힌트 가리기' : '힌트'}
                </button>
              )}
            </>
          )}
        </div>
        {(showScene || result) && <p className="rise m-0 rounded-xl bg-ink/5 p-3 text-[15px] leading-relaxed">{chunk.scene}</p>}
        {showHint && !result && <p className="m-0 text-[15px]">💡 {chunk.hint}</p>}
      </div>

      {mode === 'pick' ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (result) return onNext();
            if (!input.trim()) return;
            const g = gradeAnswer(input, chunk);
            submit({ correct: g.correct, grade: g });
          }}
        >
          <label className="label" htmlFor="quiz-input">
            정답 입력(키워드 2개 이상 또는 정답 표현)
          </label>
          <div className="flex gap-2">
            <input id="quiz-input" ref={inputRef} className="field flex-1" value={input} disabled={!!result} onChange={(e) => setInput(e.target.value)} placeholder="예: 패킷, IP 주소, 라우터" autoComplete="off" data-testid="quiz-input" />
            {!result && (
              <button type="submit" className="btn btn-primary shrink-0" disabled={!input.trim()} data-testid="quiz-submit">
                채점
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="grid gap-2" role="group" aria-label="보기">
          {choices.map((c, i) => {
            const picked = result?.chosen?.id === c.id;
            const isAnswer = c.id === chunk.id;
            const tone = result ? (isAnswer ? 'border-ok bg-ok/10' : picked ? 'border-hot bg-hot/10' : 'opacity-60') : 'hover:border-pen';
            return (
              <button key={c.id} type="button" disabled={!!result} className={`btn btn-lg justify-start text-left font-medium ${tone}`} onClick={() => submit({ correct: isAnswer, chosen: c })} data-testid="choice">
                <span className="mr-1 font-extrabold text-sub">{'ABCD'[i]}</span> {c.answer}
              </button>
            );
          })}
        </div>
      )}

      {result && (
        <div className={`panel pop flex flex-col gap-3 p-5 ${result.correct ? 'border-ok/50' : 'border-hot/50'}`} data-testid="quiz-result" role="status">
          <p className={`m-0 text-[22px] font-extrabold ${result.correct ? 'text-ok' : 'text-hot'}`} data-testid="quiz-verdict">
            {result.correct ? '정답! ✓' : '아쉬워요 ✗'}
          </p>
          {result.grade && (
            <p className="m-0 text-[14px] text-sub">
              {result.grade.reason === 'alias' && '정답으로 인정하는 표현과 일치했어요.'}
              {result.grade.reason === 'answer' && '정답 표현을 정확히 썼어요.'}
              {result.grade.reason === 'keywords' && `키워드 ${result.grade.matched.length}개 일치: ${result.grade.matched.join(', ')}`}
              {result.grade.reason === 'none' && `키워드 ${result.grade.matched.length}개 일치(필요 ${result.grade.needed}개)${result.grade.matched.length ? `: ${result.grade.matched.join(', ')}` : ''}`}
            </p>
          )}
          {!result.correct && result.chosen && result.chosen.id !== chunk.id && (
            <p className="m-0 text-[14px] text-sub">고른 보기는 {result.chosen.order}번 방({stationOf(set, result.chosen.stationId)?.name})의 정답이에요.</p>
          )}
          <div>
            <div className="text-[13px] font-semibold text-sub">정답</div>
            <p className="m-0 text-[19px] font-extrabold">
              <span className="hl">{chunk.answer}</span>
            </p>
          </div>
          {chunk.examPoint && (
            <p className="m-0 text-[15px] leading-relaxed" data-testid="exam-point">
              📌 해설: {chunk.examPoint}
            </p>
          )}
          <Badges chunk={chunk} />
          <div>
            <button ref={nextRef} type="button" className="btn btn-primary btn-lg" onClick={onNext} data-testid="quiz-next">
              {nextLabel} →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
