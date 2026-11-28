// Minimal Markdown + KaTeX renderer for trusted content strings.
// Supports: paragraphs, - lists, 1. lists, | tables |, **bold**, *italic*, `code`,
// $inline$ and $$display$$ math, and \$ for a literal dollar sign.
import katex from 'katex';
import { memo } from 'react';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function renderMath(tex: string, display: boolean) {
  try {
    return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: 'ignore' });
  } catch {
    return esc(tex);
  }
}

function inline(s: string) {
  return s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, '$1<em>$2</em>');
}

export function renderMarkdown(src: string, inlineOnly = false): string {
  const DOLLAR = '\u0001';
  const maths: string[] = [];
  let s = (src ?? '').replace(/\\\$/g, DOLLAR);
  s = s.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (_m, d, i) => {
    maths.push(renderMath((d ?? i).replace(new RegExp(DOLLAR, 'g'), '\\$'), d !== undefined));
    return `\u0002${maths.length - 1}\u0003`;
  });
  s = esc(s);
  let html: string;
  if (inlineOnly) html = inline(s.trim());
  else {
    const lines = s.split('\n');
    const out: string[] = [];
    let para: string[] = [];
    const flush = () => {
      if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
      para = [];
    };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) {
        flush();
        continue;
      }
      if (/^[-*] /.test(line) || /^\d+\. /.test(line)) {
        flush();
        const ordered = /^\d+\. /.test(line);
        const items: string[] = [];
        while (i < lines.length && (ordered ? /^\d+\. /.test(lines[i].trim()) : /^[-*] /.test(lines[i].trim()))) {
          items.push(`<li>${inline(lines[i].trim().replace(/^([-*]|\d+\.) /, ''))}</li>`);
          i++;
        }
        i--;
        out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
        continue;
      }
      if (line.startsWith('|')) {
        flush();
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          const cells = lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
          if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
          i++;
        }
        i--;
        const [head, ...body] = rows;
        out.push(
          `<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body
            .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
            .join('')}</tbody></table></div>`,
        );
        continue;
      }
      para.push(line);
    }
    flush();
    html = out.join('');
  }
  return html.replace(/\u0002(\d+)\u0003/g, (_m, n) => maths[+n]).replace(new RegExp(DOLLAR, 'g'), '$');
}

export const MathText = memo(function MathText({ text, inline: inl = false, className }: { text: string; inline?: boolean; className?: string }) {
  const Tag = inl ? 'span' : 'div';
  return <Tag className={['md', className].filter(Boolean).join(' ')} dangerouslySetInnerHTML={{ __html: renderMarkdown(text, inl) }} />;
});

export function TeX({ tex, display = false }: { tex: string; display?: boolean }) {
  return <span dangerouslySetInnerHTML={{ __html: renderMath(tex, display) }} />;
}
