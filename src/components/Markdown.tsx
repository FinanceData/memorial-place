// 작은 마크다운 렌더러: docs/manual.md를 그대로 화면에 보여 준다.
// HTML을 주입하지 않고 React 요소로만 만든다(dangerouslySetInnerHTML 없음).
import { Fragment, type ReactNode } from 'react';

export type Block =
  | { t: 'h'; level: number; text: string; id: string }
  | { t: 'p'; text: string }
  | { t: 'ul' | 'ol'; items: string[]; start?: number }
  | { t: 'table'; head: string[]; rows: string[][] }
  | { t: 'img'; alt: string; src: string }
  | { t: 'quote'; lines: string[] }
  | { t: 'code'; text: string }
  | { t: 'hr' };

export const slug = (s: string) =>
  s
    .replace(/[`*_[\]()]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, '|'));

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out: Block[] = [];
  let i = 0;
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ t: 'p', text: para.join(' ') });
    para = [];
  };
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed || /^<!--.*-->$/.test(trimmed)) {
      flush();
      i++;
      continue;
    }
    if (trimmed.startsWith('```')) {
      flush();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) buf.push(lines[i++]);
      i++;
      out.push({ t: 'code', text: buf.join('\n') });
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(trimmed);
    if (h) {
      flush();
      const text = h[2].replace(/\s*\{#[^}]+\}\s*$/, '');
      const custom = /\{#([^}]+)\}\s*$/.exec(h[2]);
      out.push({ t: 'h', level: h[1].length, text, id: custom ? custom[1] : slug(text) });
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      flush();
      out.push({ t: 'hr' });
      i++;
      continue;
    }
    const img = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/.exec(trimmed);
    if (img) {
      flush();
      out.push({ t: 'img', alt: img[1], src: img[2] });
      i++;
      continue;
    }
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i + 1].trim())) {
      flush();
      const head = cells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      out.push({ t: 'table', head, rows });
      continue;
    }
    if (trimmed.startsWith('>')) {
      flush();
      const buf: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) buf.push(lines[i++].trim().replace(/^>\s?/, ''));
      out.push({ t: 'quote', lines: buf });
      continue;
    }
    const li = /^([-*]|\d+[.)])\s+(.*)$/.exec(trimmed);
    if (li) {
      flush();
      const ordered = /\d/.test(li[1]);
      const items: string[] = [];
      const start = ordered ? parseInt(li[1], 10) : undefined;
      while (i < lines.length) {
        const m = /^\s*([-*]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        if (m && /\d/.test(m[1]) === ordered && !/^\s{2,}/.test(lines[i])) {
          items.push(m[2]);
          i++;
        } else if (m && /^\s{2,}/.test(lines[i])) {
          items[items.length - 1] += `\n${m[2]}`;
          i++;
        } else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && items.length) {
          items[items.length - 1] += ` ${lines[i].trim()}`;
          i++;
        } else break;
      }
      out.push({ t: ordered ? 'ol' : 'ul', items, start });
      continue;
    }
    para.push(trimmed);
    i++;
  }
  flush();
  return out;
}

const SAFE_URL = /^(https?:|mailto:|\/|#|\.\/|[\w-]+\.(png|jpe?g|svg|webp|pdf|pptx|mp4)$)/i;

export function Inline({ text, resolve }: { text: string; resolve: (src: string) => string }): ReactNode {
  const parts: ReactNode[] = [];
  const re = /(!\[([^\]]*)\]\(([^)\s]+)\))|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*([^*]+)\*\*)|(`([^`]+)`)|(<br\s*\/?>)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1]) parts.push(<img key={k++} src={resolve(m[3])} alt={m[2]} className="inline-block max-h-6 align-middle" />);
    else if (m[4]) {
      const href = m[6];
      parts.push(
        SAFE_URL.test(href) ? (
          <a key={k++} href={href.startsWith('#') ? undefined : href} target={/^https?:/.test(href) ? '_blank' : undefined} rel="noopener noreferrer">
            <Inline text={m[5]} resolve={resolve} />
          </a>
        ) : (
          <Fragment key={k++}>{m[5]}</Fragment>
        ),
      );
    } else if (m[7]) parts.push(<strong key={k++}>{m[8]}</strong>);
    else if (m[9]) parts.push(<code key={k++} className="kbd">{m[10]}</code>);
    else if (m[11]) parts.push(<br key={k++} />);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

export function Markdown({ blocks, resolve }: { blocks: Block[]; resolve: (src: string) => string }) {
  return (
    <div className="md">
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h': {
            const Tag = (['h1', 'h2', 'h3', 'h4'] as const)[b.level - 1];
            return (
              <Tag key={i} id={b.id} className="scroll-mt-20">
                <Inline text={b.text} resolve={resolve} />
              </Tag>
            );
          }
          case 'p':
            return (
              <p key={i}>
                <Inline text={b.text} resolve={resolve} />
              </p>
            );
          case 'ul':
          case 'ol': {
            const Tag = b.t;
            return (
              <Tag key={i} start={b.start}>
                {b.items.map((it, j) => (
                  <li key={j}>
                    {it.split('\n').map((seg, s) =>
                      s === 0 ? (
                        <Inline key={s} text={seg} resolve={resolve} />
                      ) : (
                        <ul key={s} className="my-1">
                          <li>
                            <Inline text={seg} resolve={resolve} />
                          </li>
                        </ul>
                      ),
                    )}
                  </li>
                ))}
              </Tag>
            );
          }
          case 'table':
            return (
              <div key={i} className="scroll-x my-4">
                <table>
                  <thead>
                    <tr>
                      {b.head.map((c, j) => (
                        <th key={j}>
                          <Inline text={c} resolve={resolve} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((c, x) => (
                          <td key={x}>
                            <Inline text={c} resolve={resolve} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'img':
            return (
              <figure key={i} className="my-5">
                <img src={resolve(b.src)} alt={b.alt} loading="lazy" className="w-full rounded-xl border border-line" />
                {b.alt && <figcaption className="mt-1 text-center text-[14px] text-sub">{b.alt}</figcaption>}
              </figure>
            );
          case 'quote':
            return (
              <blockquote key={i}>
                {b.lines.map((l, j) => (l ? <p key={j}><Inline text={l} resolve={resolve} /></p> : null))}
              </blockquote>
            );
          case 'code':
            return (
              <pre key={i} className="scroll-x">
                <code>{b.text}</code>
              </pre>
            );
          case 'hr':
            return <hr key={i} />;
        }
      })}
    </div>
  );
}
