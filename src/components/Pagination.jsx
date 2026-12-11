import React from 'react';

export default function Pagination({ page, totalPages, setPage }) {
  if (totalPages <= 1) return null;

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setPage(newPage);
      window.scrollTo(0, 0);
    }
  };

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;

    if (totalPages <= maxVisible + 2) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else if (page <= 3) {
      for (let i = 1; i <= 4; i++) pages.push(i);
      pages.push('...');
      pages.push(totalPages);
    } else if (page >= totalPages - 2) {
      pages.push(1);
      pages.push('...');
      for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      pages.push('...');
      pages.push(page - 1);
      pages.push(page);
      pages.push(page + 1);
      pages.push('...');
      pages.push(totalPages);
    }
    return pages;
  };

  return (
    <nav aria-label="Pagination" className="flex flex-wrap justify-center items-center gap-1.5">
      <button
        type="button"
        disabled={page === 1}
        onClick={() => handlePageChange(page - 1)}
        className="btn-quest btn-quest-white px-3 py-1.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <span className="hidden sm:inline">← Prev</span>
        <span className="sm:hidden">←</span>
      </button>

      {getPageNumbers().map((p, idx) => (
        <React.Fragment key={`${p}-${idx}`}>
          {p === '...' ? (
            <span className="px-2 py-1 text-xs font-extrabold text-muted-foreground select-none">
              …
            </span>
          ) : (
            <button
              type="button"
              onClick={() => handlePageChange(p)}
              className={`min-w-[34px] px-2.5 py-1.5 rounded-xl border-2 border-b-[3px] text-xs font-extrabold font-mono transition-all cursor-pointer ${
                page === p
                  ? 'bg-emerald-500 border-emerald-600 border-b-emerald-700 text-white shadow-xs'
                  : 'bg-card border-border text-foreground hover:border-emerald-400'
              }`}
            >
              {p}
            </button>
          )}
        </React.Fragment>
      ))}

      <button
        type="button"
        disabled={page === totalPages || totalPages === 0}
        onClick={() => handlePageChange(page + 1)}
        className="btn-quest btn-quest-white px-3 py-1.5 text-xs disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <span className="hidden sm:inline">Next →</span>
        <span className="sm:hidden">→</span>
      </button>
    </nav>
  );
}
