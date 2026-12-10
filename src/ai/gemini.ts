import type { Settings } from '../types';
import { AiError } from './errors';
import { postJson } from './http';

export async function geminiComplete(system: string, user: string, s: Settings, signal?: AbortSignal): Promise<string> {
  if (!s.apiKey) throw new AiError('nokey', 'Gemini 키가 없습니다.');
  const model = s.model || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(s.apiKey)}`;
  const body = {
    contents: [{ role: 'user', parts: [{ text: `${system}\n\n${user}` }] }],
    generationConfig: { temperature: 1.0, responseMimeType: 'application/json' },
  };
  const data = (await postJson(url, body, {}, { signal, key: s.apiKey })) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== 'string') throw new AiError('parse', '응답에 candidates[0].content.parts[0].text가 없습니다.');
  return text;
}
