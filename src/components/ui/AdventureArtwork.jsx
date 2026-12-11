import React from 'react';

/**
 * Friendly Shiba Inu Sensei wearing a vermilion hachimaki headband & holding a kanji scroll.
 */
export const ShibaSenseiIllustration = ({ className = 'w-24 h-24', mood = 'happy' }) => (
  <svg
    viewBox="0 0 140 140"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Soft circular halo */}
    <circle cx="70" cy="74" r="56" fill="#FEF3C7" className="dark:fill-amber-500/15" />

    {/* Left & Right Ears */}
    <path d="M35 56L26 24L56 38Z" fill="#E69A4C" stroke="#92400E" strokeWidth="3.5" strokeLinejoin="round" />
    <path d="M38 50L33 32L50 40Z" fill="#FDE68A" />
    <path d="M105 56L114 24L84 38Z" fill="#E69A4C" stroke="#92400E" strokeWidth="3.5" strokeLinejoin="round" />
    <path d="M102 50L107 32L90 40Z" fill="#FDE68A" />

    {/* Head base */}
    <ellipse cx="70" cy="78" rx="44" ry="38" fill="#F5A65B" stroke="#92400E" strokeWidth="3.5" />

    {/* Cream cheeks / muzzle */}
    <path
      d="M32 82C32 69 47 68 58 74C63 77 77 77 82 74C93 68 108 69 108 82C108 102 91 114 70 114C49 114 32 102 32 82Z"
      fill="#FFFBEB"
    />

    {/* White Shiba eyebrow dots */}
    <ellipse cx="52" cy="65" rx="4.5" ry="3" fill="#FFFBEB" />
    <ellipse cx="88" cy="65" rx="4.5" ry="3" fill="#FFFBEB" />

    {/* Vermilion Hachimaki Headband */}
    <path d="M31 56C44 47 96 47 109 56L107 64C94 56 46 56 33 64Z" fill="#EF4444" stroke="#991B1B" strokeWidth="2.5" strokeLinejoin="round" />
    <circle cx="70" cy="54" r="6.5" fill="#FFFFFF" stroke="#991B1B" strokeWidth="2" />
    <text x="70" y="57.5" textAnchor="middle" fontSize="8" fontWeight="900" fill="#DC2626">
      学
    </text>

    {/* Eyes */}
    {mood === 'excited' ? (
      <>
        <path d="M46 77C49 72 55 72 58 77" stroke="#1F2937" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M82 77C85 72 91 72 94 77" stroke="#1F2937" strokeWidth="3.5" strokeLinecap="round" />
      </>
    ) : (
      <>
        <circle cx="52" cy="76" r="4.5" fill="#1F2937" />
        <circle cx="50.5" cy="74.5" r="1.5" fill="#FFFFFF" />
        <circle cx="88" cy="76" r="4.5" fill="#1F2937" />
        <circle cx="86.5" cy="74.5" r="1.5" fill="#FFFFFF" />
      </>
    )}

    {/* Rosy cheeks */}
    <ellipse cx="42" cy="86" rx="5.5" ry="3.2" fill="#FDA4AF" opacity="0.7" />
    <ellipse cx="98" cy="86" rx="5.5" ry="3.2" fill="#FDA4AF" opacity="0.7" />

    {/* Nose & Smile */}
    <ellipse cx="70" cy="84" rx="5" ry="3.5" fill="#1F2937" />
    <path d="M62 91C65 95 69 94 70 90C71 94 75 95 78 91" stroke="#1F2937" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />

    {/* Floating mini flashcard held by paw */}
    <g transform="translate(96, 86) rotate(10)">
      <rect x="0" y="0" width="28" height="34" rx="6" fill="#FFFFFF" stroke="#10B981" strokeWidth="2.5" />
      <text x="14" y="22" textAnchor="middle" fontSize="14" fontWeight="900" fill="#047857">
        日
      </text>
    </g>
    {/* Paw */}
    <ellipse cx="100" cy="108" rx="9" ry="7" fill="#FFFBEB" stroke="#92400E" strokeWidth="2.5" />
  </svg>
);

/**
 * Scenic daylight / twilight Japanese horizon with Mount Fuji, Torii gate, clouds & sakura petals.
 */
export const MountFujiToriiBackdrop = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0">
    {/* Soft sky glow */}
    <div className="absolute inset-0 bg-gradient-to-b from-sky-100/80 via-emerald-50/40 to-amber-50/50 dark:from-slate-950 dark:via-indigo-950/50 dark:to-slate-950" />

    {/* Soft sun / moon */}
    <div className="absolute top-12 right-[12%] w-28 h-28 rounded-full bg-amber-200/70 dark:bg-amber-300/15 blur-xl" />

    {/* Bottom horizon SVG: Mount Fuji + rolling hills + Torii Gate */}
    <svg
      viewBox="0 0 1440 320"
      preserveAspectRatio="none"
      className="absolute bottom-0 left-0 w-full h-44 sm:h-56 md:h-64 opacity-85 dark:opacity-45"
    >
      {/* Distant Mount Fuji */}
      <path d="M440 320L660 88C680 68 720 68 740 88L960 320Z" fill="#93C5FD" className="dark:fill-indigo-900" />
      {/* Snow cap */}
      <path d="M660 88C680 68 720 68 740 88L792 143L754 134L726 154L700 132L672 152L644 134L608 143Z" fill="#FFFFFF" className="dark:fill-slate-200" />

      {/* Rolling hills */}
      <path d="M0 245Q260 185 520 240T1060 230T1440 215L1440 320L0 320Z" fill="#A7F3D0" className="dark:fill-emerald-950" />
      <path d="M0 278Q380 235 760 275T1440 260L1440 320L0 320Z" fill="#6EE7B7" className="dark:fill-emerald-900/80" />

      {/* Vermilion Torii Gate on right hill */}
      <g transform="translate(1150, 152)">
        <path d="M-8 10Q52 -4 112 10L106 20Q52 10 -2 20Z" fill="#EF4444" />
        <rect x="4" y="28" width="96" height="8" rx="3" fill="#DC2626" />
        <rect x="20" y="16" width="10" height="88" rx="2" fill="#EF4444" />
        <rect x="74" y="16" width="10" height="88" rx="2" fill="#EF4444" />
        <rect x="47" y="14" width="10" height="18" rx="2" fill="#B91C1C" />
      </g>
    </svg>

    {/* Floating Sakura petals */}
    <svg viewBox="0 0 24 24" className="absolute top-20 left-[8%] w-5 h-5 text-pink-300 dark:text-pink-400/40 animate-adventure-float" fill="currentColor">
      <path d="M12 2C9 6 6 9 6 13a6 6 0 0012 0c0-4-3-7-6-11z" />
    </svg>
    <svg viewBox="0 0 24 24" className="absolute top-36 right-[26%] w-4 h-4 text-pink-300 dark:text-pink-400/35 animate-adventure-float" style={{ animationDelay: '1.2s' }} fill="currentColor">
      <path d="M12 2C9 6 6 9 6 13a6 6 0 0012 0c0-4-3-7-6-11z" />
    </svg>
    <svg viewBox="0 0 24 24" className="absolute bottom-32 left-[22%] w-4 h-4 text-pink-300 dark:text-pink-400/35 animate-adventure-float" style={{ animationDelay: '2.1s' }} fill="currentColor">
      <path d="M12 2C9 6 6 9 6 13a6 6 0 0012 0c0-4-3-7-6-11z" />
    </svg>
  </div>
);

/**
 * Compact Japanese landmark icon for each adventure map node.
 */
export const AdventureLandmarkIcon = ({ type, className = 'w-6 h-6' }) => {
  switch (type) {
    case 'kanji-list':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={className} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 19.5A2.5 2.5 0 016.5 17H20" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 8h6M12 6v8M9.5 11.5h5" />
        </svg>
      );
    case 'vocabulary-list':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={className} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 8h10M7 12h6m-8 8l4-4h10a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      );
    case 'grammar-list':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={className} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16c3-4 6-6 9-6s6 2 9 6M6 16v4M18 16v4M12 10V4m-3 3h6" />
        </svg>
      );
    case 'practice-tests':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={className} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case 'past-questions':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={className} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h18M5 11h14M7 7v13M17 7v13M12 7v4" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={className} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 2l3 6 6 .75-4.5 4.25L17.5 19 12 16l-5.5 3 1-6L3 8.75 9 8l3-6z" />
        </svg>
      );
  }
};
