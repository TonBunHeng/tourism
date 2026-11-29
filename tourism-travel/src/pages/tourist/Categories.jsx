import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Tags } from 'lucide-react';
import travelService from '../../services/travelService';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import useRealtimeSync from '../../hooks/useRealtimeSync';

const DEFAULT_CATEGORY_COLOR = '#002D62';

function resolveCategoryColor(color) {
  return typeof color === 'string' && /^#[0-9A-Fa-f]{3,8}$/.test(color.trim())
    ? color.trim()
    : DEFAULT_CATEGORY_COLOR;
}

export default function Categories() {
  const [categories, setCategories] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);

  const ITEMS_PER_PAGE = 9;

  const loadCategories = useCallback((isSilent = false) => {
    if (!isSilent) setIsLoading(true);

    travelService.getCategories()
      .then((res) => {
        if (res?.success) {
          const raw = res.data?.categories || res.data?.data || res.data || [];
          setCategories(Array.isArray(raw) ? raw : []);
        } else if (!isSilent) {
          setCategories([]);
        }
      })
      .catch((err) => {
        console.error('Failed to load categories from API:', err);
        if (!isSilent) setCategories([]);
      })
      .finally(() => {
        if (!isSilent) setIsLoading(false);
      });
  }, []);

  useEffect(() => {
    loadCategories(false);
  }, [loadCategories]);

  useRealtimeSync(
    () => loadCategories(true),
    15000,
    ['category_updated', 'place_updated']
  );

  const totalPages = Math.ceil(categories.length / ITEMS_PER_PAGE);
  const paginatedCategories = categories.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#002D62] dark:text-blue-400 uppercase tracking-wider mb-1">
            Attraction Types
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Destination Categories
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Explore attraction categories configured in the central database.
          </p>
        </div>
      </div>

      {/* Categories Grid */}
      {isLoading ? (
        <LoadingSpinner text="Retrieving categories from database..." />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={Tags}
          title="No categories found in database"
          description="There are currently no active category records available."
        />
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {paginatedCategories.map((c) => {
              const themeColor = resolveCategoryColor(c.color);
              return (
                <Link
                  key={c.id}
                  to={`/destinations?category_id=${encodeURIComponent(c.id)}`}
                  className="group rounded-md bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs hover:shadow-2xl transition-all duration-300 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="h-1.5 w-full" style={{ backgroundColor: themeColor }} />
                    <div className="relative h-52 w-full overflow-hidden bg-slate-100 dark:bg-zinc-800">
                      {c.image || c.image_url ? (
                        <img
                          src={c.image || c.image_url}
                          alt={c.name}
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex flex-col items-center justify-center"
                          style={{
                            background: `linear-gradient(135deg, ${themeColor}2E 0%, ${themeColor}12 100%)`,
                          }}
                        >
                          <div
                            className="w-14 h-14 rounded-xl flex items-center justify-center text-white shadow-md group-hover:scale-110 transition-transform duration-300"
                            style={{ backgroundColor: themeColor }}
                          >
                            <Tags size={28} />
                          </div>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                      <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md text-slate-800 dark:text-zinc-100 font-bold text-[11px] shadow-sm inline-flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: themeColor }}
                        />
                        <span>{c.places_count ?? 0} Places</span>
                      </div>

                      <div className="absolute bottom-3 left-3 right-3">
                        <h3 className="font-extrabold text-white text-base leading-tight drop-shadow-sm">
                          {c.name}
                        </h3>
                      </div>
                    </div>

                    <div className="p-6">
                      <p className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-3 leading-relaxed">
                        {c.description || 'No description recorded in database.'}
                      </p>
                    </div>
                  </div>

                  <div className="px-6 py-4 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-slate-600 dark:text-zinc-300 font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: themeColor }}
                      />
                      <span>Explore Category</span>
                    </span>
                    <span className="px-4 py-2 rounded-md bg-[#002D62] group-hover:bg-[#001f44] text-white font-bold transition shadow-xs text-xs">
                      View Places
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Pagination */}
          <Pagination
            currentPage={currentPage}
            lastPage={totalPages}
            total={categories.length}
            perPage={ITEMS_PER_PAGE}
            onPageChange={(page) => {
              setCurrentPage(page);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>
      )}
    </div>
  );
}
