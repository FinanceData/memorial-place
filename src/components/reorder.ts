import { useRef, useState, type DragEvent } from 'react';

/** 배열에서 from → to 로 한 칸 옮긴 새 배열 */
export function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = [...list];
  const [it] = next.splice(from, 1);
  next.splice(to, 0, it);
  return next;
}

/** HTML5 드래그로 순서 바꾸기(마우스). 터치·키보드는 ↑↓ 버튼이 같은 일을 한다. */
export function useDragReorder(onMove: (from: number, to: number) => void) {
  const from = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const handlers = (i: number) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      from.current = i;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(i));
    },
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      if (over !== i) setOver(i);
    },
    onDragLeave: () => setOver((o) => (o === i ? null : o)),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      const f = from.current ?? Number(e.dataTransfer.getData('text/plain'));
      from.current = null;
      setOver(null);
      if (Number.isFinite(f) && f !== i) onMove(f, i);
    },
    onDragEnd: () => {
      from.current = null;
      setOver(null);
    },
  });
  return { handlers, over };
}
