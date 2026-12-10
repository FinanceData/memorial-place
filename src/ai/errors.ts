export type AiErrorKind = 'nokey' | 'auth' | 'rate' | 'server' | 'network' | 'timeout' | 'parse' | 'unavailable' | 'aborted';

export class AiError extends Error {
  kind: AiErrorKind;
  status?: number;
  retryAfterSec?: number;
  partial?: unknown;
  constructor(kind: AiErrorKind, message: string, extra: { status?: number; retryAfterSec?: number; partial?: unknown } = {}) {
    super(message);
    this.name = 'AiError';
    this.kind = kind;
    Object.assign(this, extra);
  }
}

/** 에러 메시지에 키가 섞여 나오면 가린다 */
export function maskSecrets(text: string, key?: string): string {
  let t = text;
  if (key && key.length >= 6) t = t.split(key).join(maskKey(key));
  return t
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, (m) => maskKey(m))
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, (m) => maskKey(m))
    .replace(/([?&]key=)[^&\s"']+/g, '$1••••');
}

export function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '••••';
  return `${key.slice(0, 3)}••••${key.slice(-4)}`;
}

export function userMessage(e: unknown): string {
  if (e instanceof AiError) {
    switch (e.kind) {
      case 'nokey':
        return 'AI 키가 없어 데모(규칙 기반) 모드로 만들었습니다. 설정에서 키를 넣으면 AI가 장면을 씁니다.';
      case 'auth':
        return 'API 키가 거부되었습니다. 설정에서 다시 확인해 주세요.';
      case 'rate':
        return '요청이 너무 많습니다(429). 30초 뒤에 다시 시도해 주세요.';
      case 'timeout':
        return 'AI 응답이 45초 안에 오지 않았습니다. 받은 부분은 남겨 두었습니다.';
      case 'network':
        return '네트워크에 연결할 수 없습니다. 인터넷 연결을 확인하거나 데모 모드로 계속하세요.';
      case 'server':
        return `AI 서버 오류(${e.status ?? '5xx'})가 이어졌습니다. 잠시 뒤 다시 시도해 주세요.`;
      case 'unavailable':
        return e.message;
      case 'parse':
        return 'AI 응답 형식이 맞지 않아 규칙 기반으로 대신 만들었습니다.';
      case 'aborted':
        return '생성을 취소했습니다.';
    }
  }
  return e instanceof Error ? maskSecrets(e.message) : '알 수 없는 오류가 발생했습니다.';
}
