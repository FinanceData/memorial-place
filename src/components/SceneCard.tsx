import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Chunk, Station } from '../types';
import { SceneSvg } from './SceneSvg';
import { needsCheck } from '../lib/chunking';

export function Badges({ chunk }: { chunk: Chunk }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {chunk.needsUnderstanding && (
        <span className="chip border-pen/40 text-pen" title="원리를 이해해야 하는 항목">
          🧠 이 방은 외우는 방이 아니라 이해하는 방
        </span>
      )}
      {needsCheck(chunk) && (
        <span className="chip border-hl bg-hl/30 text-ink" title="연도·조문·수치는 시험일 기준 교재로 재확인">
          확인 필요
        </span>
      )}
    </div>
  );
}

export interface SceneCardProps {
  setId: string;
  chunk: Chunk;
  station?: Station;
  index: number;
  overlapped?: boolean;
  canEdit: boolean;
  busy?: boolean;
  onRegenerate?: () => void;
  onEdit?: () => void;
}

/** 앞면: 지점 + 장면 그림 + 장면 / 뒷면: 정답 + 키워드 + 시험 포인트 */
export function SceneCard({ setId, chunk, station, index, overlapped, canEdit, busy, onRegenerate, onEdit }: SceneCardProps) {
  const [flipped, setFlipped] = useState(false);
  const toggle = () => setFlipped((v) => !v);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  };
  const style = { '--i': index, '--fan-rot': `${(index % 2 ? 1 : -1) * (4 + (index % 3) * 3)}deg` } as CSSProperties;
  return (
    <article className="fan flex flex-col" style={style} data-testid="scene-card" data-order={chunk.order}>
      <div className={`flip flex-1 ${flipped ? 'is-flipped' : ''}`}>
        <div
          className="flip-inner h-full cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-pen/40"
          role="button"
          tabIndex={0}
          aria-pressed={flipped}
          aria-label={`${chunk.order}번 ${station?.name ?? ''} 카드 ${flipped ? '앞면 보기' : '뒤집어 정답 보기'}`}
          onClick={toggle}
          onKeyDown={onKey}
        >
          <div className="flip-face flip-front panel flex h-full flex-col overflow-hidden">
            <SceneSvg setId={setId} order={chunk.order} stationName={station?.name ?? ''} scene={chunk.scene} className="block w-full" />
            <div className="flex flex-1 flex-col gap-2 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="m-0 text-[17px] font-extrabold">{station?.name ?? '지점 없음'}</h3>
                <span className="text-[13px] text-sub">{chunk.order}번 방</span>
              </div>
              <p className="m-0 text-[15px] leading-relaxed" data-testid="scene-text">
                {chunk.scene || <span className="text-sub">장면이 아직 없습니다. ‘다시 만들기’를 눌러 주세요.</span>}
              </p>
              {chunk.link && <p className="m-0 mt-auto border-t border-dashed border-line pt-2 text-[13px] text-sub">→ 다음 지점으로: {chunk.link}</p>}
            </div>
          </div>
          <div className="flip-face flip-back panel flex flex-col gap-3 overflow-auto bg-card p-5" data-testid="card-back">
            <div className="text-[13px] font-semibold text-sub">
              {chunk.order}번 방 · {station?.name} 의 정답
            </div>
            <p className="m-0 text-[21px] font-extrabold leading-snug" data-testid="card-answer">
              <span className="hl">{chunk.answer}</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {chunk.keywords.map((k) => (
                <span key={k} className="chip">
                  #{k}
                </span>
              ))}
            </div>
            {chunk.examPoint && <p className="m-0 text-[14px] leading-relaxed text-sub">📌 {chunk.examPoint}</p>}
            <Badges chunk={chunk} />
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {chunk.needsUnderstanding && !flipped && <span className="chip border-pen/40 text-pen">🧠 이해하는 방</span>}
        {overlapped && <span className="chip border-hot/40 text-hot">소재가 겹쳐요</span>}
        <span className="flex-1" />
        {onRegenerate && (
          <button className="btn min-h-[40px] px-3 text-[14px]" onClick={onRegenerate} disabled={busy} aria-label={`${chunk.order}번 ${overlapped ? '이 지점만 다시 만들기' : '장면 다시 만들기'}`}>
            {busy ? '만드는 중…' : overlapped ? '이 지점만 다시 만들기' : '↻ 다시 만들기'}
          </button>
        )}
        {canEdit && onEdit && (
          <button className="btn min-h-[40px] px-3 text-[14px]" onClick={onEdit} aria-label={`${chunk.order}번 장면 직접 수정`}>
            ✎ 수정
          </button>
        )}
      </div>
    </article>
  );
}
