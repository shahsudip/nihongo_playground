import React, { useEffect, useState } from 'react';

const svgCache = new Map();

function buildAnimatedSvgFromKanjiVg(rawSvgText) {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(rawSvgText, 'image/svg+xml');
  const paths = Array.from(doc.querySelectorAll('path[d]'))
    .map((p) => p.getAttribute('d'))
    .filter(Boolean);

  if (paths.length === 0) return null;

  const guidePaths = paths
    .map((d) => `<path d="${d}" />`)
    .join('');

  // Approximate generous dash length (400 covers all standard 109x109 KanjiVG strokes smoothly)
  const strokeDuration = 0.65;
  const strokeGap = 0.45;
  const animatedPaths = paths
    .map((d, idx) => {
      const delay = (idx * strokeGap).toFixed(2);
      return `<path class="animate-stroke" d="${d}" stroke-dasharray="400" stroke-dashoffset="400" style="animation: ${strokeDuration}s ease-in-out ${delay}s 1 normal forwards running stroke-animation;" />`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 109 109" class="w-full h-full">
    <g style="fill:none;stroke:#e2e8f0;stroke-width:6;stroke-linecap:round;stroke-linejoin:round;">${guidePaths}</g>
    <g style="fill:none;stroke:#0f172a;stroke-width:4.5;stroke-linecap:round;stroke-linejoin:round;">${animatedPaths}</g>
  </svg>`;
}

/**
 * Automatically animates Kanji stroke order for ANY Kanji across N5–N1.
 * Uses Firestore kanjiDrawingSetupCode when present, or fetches official KanjiVG SVG automatically.
 */
export default function KanjiStrokeAnimator({ char, fallbackSvg, replayKey = 0 }) {
  const firstChar = Array.from(String(char || '').trim())[0] || '';
  const [svgHtml, setSvgHtml] = useState(() => fallbackSvg || svgCache.get(firstChar) || '');

  useEffect(() => {
    if (fallbackSvg) {
      setSvgHtml(fallbackSvg);
      return;
    }
    if (!firstChar) {
      setSvgHtml('');
      return;
    }
    if (svgCache.has(firstChar)) {
      setSvgHtml(svgCache.get(firstChar));
      return;
    }

    let cancelled = false;
    const hex = firstChar.codePointAt(0).toString(16).padStart(5, '0');
    const urls = [
      `https://cdn.jsdelivr.net/gh/KanjiVG/kanjivg@master/kanji/${hex}.svg`,
      `https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/${hex}.svg`,
    ];

    const loadSvg = async () => {
      for (const url of urls) {
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const raw = await res.text();
          const built = buildAnimatedSvgFromKanjiVg(raw);
          if (built) {
            svgCache.set(firstChar, built);
            if (!cancelled) setSvgHtml(built);
            return;
          }
        } catch {
          // try next CDN mirror
        }
      }
      if (!cancelled) setSvgHtml('');
    };

    loadSvg();
    return () => {
      cancelled = true;
    };
  }, [firstChar, fallbackSvg]);

  if (!svgHtml) {
    return (
      <span className="text-7xl sm:text-8xl font-black japanese-text leading-none text-slate-900">
        {char}
      </span>
    );
  }

  return (
    <div
      key={`${firstChar}-${replayKey}`}
      className="w-full h-full flex items-center justify-center p-2 text-black [&>svg]:w-full [&>svg]:h-full"
      dangerouslySetInnerHTML={{ __html: svgHtml }}
    />
  );
}
