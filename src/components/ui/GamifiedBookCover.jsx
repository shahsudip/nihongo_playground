import React, { useId } from 'react';

const LEVEL_PALETTES = {
  N1: ['#24104f', '#542184', '#ffd166'],
  N2: ['#3b1b16', '#8a3c2b', '#ffbd69'],
  N3: ['#102d50', '#176b70', '#9be7c4'],
  N4: ['#123b62', '#157c93', '#ffe08a'],
  N5: ['#164b42', '#16816c', '#ffe08a'],
  'N4-N5': ['#164b42', '#16816c', '#ffe08a'],
};

const CATEGORY_ART = [
  { terms: ['listening', '聴解'], label: 'LISTENING', glyph: '聴' },
  { terms: ['reading', '読解'], label: 'READING', glyph: '読' },
  { terms: ['kanji', '漢字'], label: 'KANJI', glyph: '漢' },
  { terms: ['vocab', '語彙', 'tango'], label: 'VOCABULARY', glyph: '語' },
  { terms: ['grammar', '文法'], label: 'GRAMMAR', glyph: '文' },
];

const wrapTitle = (value) => {
  const words = String(value || 'JLPT Study Quest').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  words.forEach((word) => {
    const chunks = [...word].length > 15
      ? [...word].reduce((result, character, index) => {
        const chunkIndex = Math.floor(index / 12);
        result[chunkIndex] = `${result[chunkIndex] || ''}${character}`;
        return result;
      }, [])
      : [word];

    chunks.forEach((chunk) => {
      if (current && [...current, ' ', ...chunk].length > 18) {
        lines.push(current);
        current = chunk;
      } else {
        current = current ? `${current} ${chunk}` : chunk;
      }
    });
  });

  if (current) lines.push(current);
  return lines.slice(0, 3);
};

const getCategoryArt = (book) => {
  const details = `${book?.category || ''} ${book?.title || ''}`.toLowerCase();
  return CATEGORY_ART.find(({ terms }) => terms.some(term => details.includes(term.toLowerCase())))
    || { label: 'ALL SKILLS', glyph: '道' };
};

const GamifiedBookCover = ({ book, displayTitle, className = '', showTitle = true, showHeader = true }) => {
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const title = displayTitle || book?.title || 'JLPT Study Quest';
  const titleLines = wrapTitle(title);
  const level = book?.level || 'JLPT';
  const category = getCategoryArt({ ...book, title });
  const palette = LEVEL_PALETTES[level] || LEVEL_PALETTES.N3;
  const bookSeed = String(book?.id || title).split('').reduce((sum, character) => sum + character.charCodeAt(0), 0);
  const stars = Array.from({ length: 7 }, (_, index) => ({
    x: 34 + ((bookSeed + index * 47) % 286),
    y: 80 + ((bookSeed + index * 31) % 170),
    size: index % 3 === 0 ? 4 : 2.5,
  }));
  const titleFontSize = titleLines.length > 2 ? 19 : 23;

  return (
    <div className={`gamified-book-cover ${className}`} aria-hidden="true">
      <svg
        viewBox="0 0 360 480"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
        aria-hidden="true"
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        <defs>
          <linearGradient id={`cover-bg-${generatedId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={palette[0]} />
            <stop offset="100%" stopColor={palette[1]} />
          </linearGradient>
          <linearGradient id={`cover-path-${generatedId}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={palette[2]} stopOpacity="0.35" />
            <stop offset="100%" stopColor={palette[2]} />
          </linearGradient>
          <pattern id={`cover-grid-${generatedId}`} width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M32 0H0V32" fill="none" stroke="#fff" strokeOpacity="0.08" strokeWidth="1" />
          </pattern>
        </defs>

        <rect width="360" height="480" fill={`url(#cover-bg-${generatedId})`} />
        <rect width="360" height="480" fill={`url(#cover-grid-${generatedId})`} />
        <circle cx="284" cy="126" r="92" fill={palette[2]} fillOpacity="0.12" />
        <path d="M0 316C78 278 108 328 171 284s101-27 189-88v284H0Z" fill="#071624" fillOpacity="0.32" />
        <path d="M0 356c65-33 113-11 164-53s111-37 196-95" fill="none" stroke={`url(#cover-path-${generatedId})`} strokeWidth="8" strokeLinecap="round" />

        {stars.map((star, index) => (
          <path
            key={index}
            d={`M${star.x} ${star.y - star.size}V${star.y + star.size}M${star.x - star.size} ${star.y}H${star.x + star.size}`}
            stroke="#fff"
            strokeOpacity="0.8"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        ))}

        <g transform="translate(246 202)" fill="none" stroke={palette[2]} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-25 34v-34h50v34M-34 0h68M-30-10h60M-16-10v-9h32v9" />
          <path d="M-16 34V8m32 26V8" strokeOpacity="0.65" />
        </g>
        <text
          x="48"
          y="235"
          fill="#fff"
          fillOpacity="0.12"
          fontFamily="Yu Gothic, Meiryo, sans-serif"
          fontSize="150"
          fontWeight="900"
        >
          {category.glyph}
        </text>

        {showHeader && (
          <>
            <rect x="80" y="24" width="200" height="34" rx="17" fill="#071624" fillOpacity="0.68" stroke="#fff" strokeOpacity="0.3" />
            <text x="180" y="46" textAnchor="middle" fill="#fff" fontFamily="Arial, sans-serif" fontSize="12" fontWeight="800" letterSpacing="2">
              JLPT {level} QUEST
            </text>
          </>
        )}

        {showTitle && (
          <>
            <rect x="24" y="300" width="312" height="132" rx="18" fill="#071624" fillOpacity="0.83" stroke="#fff" strokeOpacity="0.22" />
            <text x="44" y="328" fill={palette[2]} fontFamily="Arial, sans-serif" fontSize="10" fontWeight="800" letterSpacing="2">
              {category.label}
            </text>
            {titleLines.map((line, index) => (
              <text
                key={`${line}-${index}`}
                x="44"
                y={358 + index * 25}
                fill="#fff"
                fontFamily="Yu Gothic, Meiryo, Arial, sans-serif"
                fontSize={titleFontSize}
                fontWeight="800"
              >
                {line}
              </text>
            ))}
            <text x="44" y="462" fill="#fff" fillOpacity="0.8" fontFamily="Arial, sans-serif" fontSize="10" fontWeight="700" letterSpacing="2">
              STUDY • PRACTICE • LEVEL UP
            </text>
          </>
        )}
      </svg>
    </div>
  );
};

export default GamifiedBookCover;
