// src/utils/formatExplanationHtml.js
// Converts mixed Markdown/HTML explanation strings (e.g. `**正解：2** --- ### ポイント * **Target**: 平均`)
// into clean, readable HTML before rendering through SafeHtml.

import { formatJlptRuby } from './jlptRubyParser.js';

export function formatExplanationHtml(rawText = '') {
  if (!rawText) return '';
  let text = String(rawText).trim();
  if (!text) return '';

  // Normalize inline markdown separators like `** --- ### ポイント * **Target**:` onto separate lines
  text = text
    .replace(/\s+---\s+/g, '\n---\n')
    .replace(/\s+(#{1,4}\s+)/g, '\n$1')
    .replace(/\s+\*\s+(\*\*[^*]+\*\*)/g, '\n* $1');

  // Fix stray unmatched leading/trailing `**` (e.g., `正解：2（へいきん）**`)
  text = text.replace(/^([^*\n]+)\*\*$/gm, '**$1**');

  // Convert bold **text** -> <strong>text</strong>
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  const lines = text.split(/\r?\n/);
  const out = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }

    if (/^-{3,}$/.test(line)) {
      closeList();
      out.push('<hr class="my-2.5 border-current/15" />');
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.*)$/);
    if (headingMatch) {
      closeList();
      out.push(`<div class="font-black text-xs sm:text-sm uppercase tracking-wide mt-2 mb-1 opacity-90">${headingMatch[1]}</div>`);
      continue;
    }

    const bulletMatch = line.match(/^[*-]\s+(.*)$/);
    if (bulletMatch) {
      if (!inList) {
        out.push('<ul class="list-disc pl-5 space-y-1 my-1.5">');
        inList = true;
      }
      out.push(`<li>${bulletMatch[1]}</li>`);
      continue;
    }

    closeList();
    out.push(`<p class="my-1 leading-relaxed">${line}</p>`);
  }

  closeList();
  return formatJlptRuby(out.join(''));
}
