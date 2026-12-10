import type { Settings } from '../types';
import { AiError } from './errors';
import { chatCompletion } from './openai';

/** OpenAI 호환 엔드포인트(로컬 Ollama·LM Studio 등). 키는 선택 */
export function compatComplete(system: string, user: string, s: Settings, signal?: AbortSignal): Promise<string> {
  const base = (s.baseUrl || '').trim().replace(/\/+$/, '');
  if (!base) throw new AiError('nokey', 'OpenAI 호환 서버 주소(baseUrl)가 없습니다.');
  if (!s.model) throw new AiError('nokey', '모델 이름을 입력해 주세요(예: llama3.1).');
  return chatCompletion(`${base}/chat/completions`, system, user, s, signal);
}
