import type { Settings } from '../types';
import { AiError } from './errors';
import { postJson } from './http';

export const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';

export async function chatCompletion(url: string, system: string, user: string, s: Settings, signal?: AbortSignal, temperature = 1.0, jsonMode = true): Promise<string> {
  const headers: Record<string, string> = s.apiKey ? { Authorization: `Bearer ${s.apiKey}` } : {};
  const body: Record<string, unknown> = {
    model: s.model || 'gpt-4o-mini',
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature,
  };
  if (jsonMode) body.response_format = { type: 'json_object' };
  const data = (await postJson(url, body, headers, { signal, key: s.apiKey })) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content;
  if (typeof text !== 'string') throw new AiError('parse', '응답에 choices[0].message.content가 없습니다.');
  return text;
}

export function openaiComplete(system: string, user: string, s: Settings, signal?: AbortSignal): Promise<string> {
  if (!s.apiKey) throw new AiError('nokey', 'OpenAI 키가 없습니다.');
  return chatCompletion(OPENAI_URL, system, user, s, signal);
}
