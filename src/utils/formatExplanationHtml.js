// src/utils/formatExplanationHtml.js
// Converts mixed Markdown/HTML explanation strings (e.g. `**正解：2** --- ### ポイント * **Target**: 平均`)
// into clean, readable HTML before rendering through SafeHtml.

import { formatJlptRuby } from './jlptRubyParser.js';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

function formatLines(lines) {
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
      out.push(`<h5 class="font-black text-xs sm:text-sm tracking-wide mt-2 mb-1 opacity-90">${headingMatch[1]}</h5>`);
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
  return out.join('');
}

export function formatExplanationHtml(rawText = '') {
  if (!rawText) return '';
  let text = String(rawText).trim();
  if (!text) return '';

  text = text
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div)>/gi, '\n')
    .replace(/<(?:p|div)[^>]*>/gi, '')
    .replace(/\s+---\s+/g, '\n---\n')
    .replace(/\s+(#{1,4}\s+)/g, '\n$1')
    .replace(/\s+\*\s+(\*\*[^*]+\*\*)/g, '\n* $1');

  text = text.replace(/^([^*\n]+)\*\*$/gm, '**$1**');
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  const labels = [];
  const makeSectionMarker = (label, content = '') => {
    const index = labels.push(label.trim()) - 1;
    return `\n__EXPLANATION_SECTION_${index}__\n${content}\n`;
  };

  text = text
    .replace(/<(b|strong)>\s*【([^】\n]{1,24})】([\s\S]*?)<\/\1>/gi, (_, tag, label, content) => (
      makeSectionMarker(label, content)
    ))
    .replace(/(?:<(?:b|strong)>\s*)?【([^】\n]{1,24})】(?:\s*<\/(?:b|strong)>)?/gi, (_, label) => (
      makeSectionMarker(label)
    ));

  const groups = [];
  let currentGroup = { label: null, lines: [] };
  for (const line of text.split('\n')) {
    const marker = line.trim().match(/^__EXPLANATION_SECTION_(\d+)__$/);
    if (marker) {
      if (currentGroup.label !== null || currentGroup.lines.length) groups.push(currentGroup);
      currentGroup = { label: labels[Number(marker[1])], lines: [] };
    } else {
      currentGroup.lines.push(line);
    }
  }
  if (currentGroup.label !== null || currentGroup.lines.length) groups.push(currentGroup);

  const out = groups.map(({ label, lines }) => {
    const content = formatLines(lines);
    if (label === null) return content;
    return `<div class="space-y-1.5 border-t border-current/15 pt-2.5 first:border-t-0 first:pt-0"><h4 class="font-black text-xs sm:text-sm tracking-wide opacity-80">【${escapeHtml(label)}】</h4><div class="space-y-1">${content}</div></div>`;
  });

  return formatJlptRuby(out.join(''));
}
