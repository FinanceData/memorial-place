// Web Notification — 권한 요청은 '알림 켜기' 클릭 핸들러 안에서만. 탭이 열려 있는 동안만 예약 실행.
export const NOTIFY_LIMIT_TEXT = '브라우저 탭이 닫혀 있으면 알림이 오지 않습니다. 캘린더 파일을 내보내면 휴대폰 캘린더가 대신 알려 줍니다.';

export function notifySupported(): boolean {
  try {
    return typeof window !== 'undefined' && 'Notification' in window && window.isSecureContext !== false;
  } catch {
    return false;
  }
}

export function notifyPermission(): NotificationPermission | 'unsupported' {
  return notifySupported() ? Notification.permission : 'unsupported';
}

/** 반드시 사용자 클릭 핸들러에서 호출한다 */
export async function requestNotify(): Promise<NotificationPermission | 'unsupported'> {
  if (!notifySupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function notifyBody(count: number): string {
  return `로키패스 · 오늘 인출할 방 ${count}개 — 5분만 걸어 보세요.`;
}

export interface DueInfo {
  id: string;
  dueAt: string;
  count: number;
}

/** setTimeout(다음 세션) + 60초 인터벌 재확인(절전 복귀 대비). 반환값: 정지 함수 */
export function startScheduler(getDue: () => DueInfo[], onFire?: (d: DueInfo) => void): () => void {
  const fired = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    const now = Date.now();
    for (const d of getDue()) {
      const t = new Date(d.dueAt).getTime();
      if (t <= now && now - t < 6 * 60 * 60 * 1000 && !fired.has(d.id)) {
        fired.add(d.id);
        if (notifyPermission() === 'granted') {
          try {
            new Notification('로키패스', { body: notifyBody(d.count), tag: d.id });
          } catch {
            /* 일부 모바일 브라우저는 생성자를 막는다 */
          }
        }
        onFire?.(d);
      }
    }
    const next = getDue()
      .map((d) => new Date(d.dueAt).getTime())
      .filter((t) => t > now)
      .sort((a, b) => a - b)[0];
    clearTimeout(timer);
    if (next && next - now < 2 ** 31 - 1) timer = setTimeout(check, next - now + 500);
  };
  check();
  const interval = setInterval(check, 60_000);
  return () => {
    clearInterval(interval);
    clearTimeout(timer);
  };
}
