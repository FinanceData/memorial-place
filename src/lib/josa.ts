// 한국어 조사 고르기(받침 유무) — 순수 함수
function hasBatchim(word: string): boolean {
  const ch = word.replace(/['"’”)\]\s]+$/, '').slice(-1);
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return '013678'.includes(ch);
  if (/[a-zA-Z]/.test(ch)) return /[lmnr]/i.test(ch);
  return false;
}

/** josa('계층', '이/가') → '계층이' */
export function josa(word: string, pair: '이/가' | '을/를' | '은/는' | '와/과' | '으로/로'): string {
  const [withB, without] = pair.split('/');
  if (pair === '으로/로') {
    const ch = word.replace(/['"’”)\]\s]+$/, '').slice(-1);
    const code = ch.charCodeAt(0);
    const rieul = code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 === 8;
    return word + (hasBatchim(word) && !rieul ? withB : without);
  }
  return word + (hasBatchim(word) ? withB : without);
}
