import React from 'react';
import { Link } from 'react-router-dom';

/**
 * Illustrated 2D Japanese Island Adventure Map matching the exact Gamified Adventure artwork.
 * Overlays real interactive clickable hotspots on the 4 island landmarks + a compact quick-access bar below.
 */
export default function JapaneseAdventureMap({ level = 'n3', categories = [] }) {
  const lvlLower = (level || 'n3').toLowerCase();
  const lvlUpper = lvlLower.toUpperCase();
  const baseUrl = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
  const mapBgUrl = `${baseUrl}/images/adventure_map_bg.jpg`;

  // Exact interactive hotspots aligned to the 4 landmarks on adventure_map_bg.jpg
  const hotspots = [
    {
      id: 'kanji-village',
      label: 'Enter 1. Kanji Village',
      to: `/levels/${lvlLower}/kanji-list`,
      style: { left: '10%', top: '18%', width: '28%', height: '28%' },
    },
    {
      id: 'grammar-bridge',
      label: 'Enter 2. Grammar Bridge',
      to: `/levels/${lvlLower}/grammar-list`,
      style: { left: '10%', top: '62%', width: '30%', height: '26%' },
    },
    {
      id: 'reading-temple',
      label: 'Enter 3. Reading & Past Exams',
      to: `/levels/${lvlLower}/past-questions`,
      style: { left: '55%', top: '28%', width: '38%', height: '28%' },
    },
    {
      id: 'boss-mock',
      label: 'Enter 4. Boss Mock Exam',
      to: lvlLower === 'n3' ? `/levels/${lvlLower}/dethitiengnhat` : `/levels/${lvlLower}/practice-tests`,
      style: { left: '62%', top: '72%', width: '32%', height: '24%' },
    },
  ];

  return (
    <div className="quest-card bg-[#FFFDF6] dark:bg-slate-900 border-sky-300 dark:border-slate-700 border-b-[5px] border-b-sky-400 dark:border-b-slate-950 p-4 sm:p-5 shadow-md">
      {/* Map Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
        <div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
            JLPT {lvlUpper} Japanese Adventure
          </h2>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Click any island landmark on the map or pick a zone below!
          </p>
        </div>
        <span className="hanko-stamp w-9 h-9 text-xs bg-white/90 dark:bg-slate-900">学</span>
      </div>

      {/* Illustrated 2D Game Map Canvas (1:1 Artwork + Interactive Hotspots) */}
      <div className="relative w-full aspect-[626/459] rounded-2xl overflow-hidden border-2 border-sky-200 dark:border-slate-700 shadow-inner select-none bg-sky-100">
        <img
          src={mapBgUrl}
          alt={`JLPT ${lvlUpper} Japanese Adventure Map`}
          className="w-full h-full object-cover block"
        />

        {/* Interactive Clickable Landmark Hotspots */}
        {hotspots.map((spot) => (
          <Link
            key={spot.id}
            to={spot.to}
            aria-label={spot.label}
            title={spot.label}
            style={spot.style}
            className="absolute rounded-2xl border-2 border-transparent hover:border-white/90 hover:bg-white/15 hover:shadow-lg transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 cursor-pointer"
          />
        ))}
      </div>

      {/* Quick-Access Zone Pills for All Tracks (including Vocabulary List & Practice Tests) */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2">
        {categories.map((cat, idx) => (
          <Link
            key={cat.id}
            to={`/levels/${lvlLower}/${cat.id}`}
            className="btn-quest btn-quest-white py-2 px-3 text-xs justify-between"
          >
            <span className="truncate">
              <span className="text-emerald-600 dark:text-emerald-400 font-mono mr-1">{idx + 1}.</span>
              {cat.title}
            </span>
            <span className="text-muted-foreground shrink-0">→</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
