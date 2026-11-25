import React, { useState, useEffect, useCallback } from 'react';
import { MealCard } from './MealCard.jsx';
import { X, SlidersHorizontal, AlertCircle } from 'lucide-react';
import { fetchJsonWithRetry } from '../utils/safeFetchJson.js';

const DIETARY_OPTIONS = [
  'Halal',
  'Vegan',
  'Vegetarian',
  'Gluten-Free',
  'Lactose-Free',
  'Nut-Free',
];

const PRICE_PRESETS = [35, 50, 75, 100];

export const BrowseMealsPage = ({
  initialSearch = '',
  initialDietary = '',
  onSelectMeal,
  onReportMeal,
  chosenMealIds,
  mealChoiceCounts,
  pendingChoiceIds,
  onToggleChoice,
  onSyncMealCounts,
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [selectedDietary, setSelectedDietary] = useState(
    initialDietary ? [initialDietary] : []
  );
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [limit] = useState(9);

  const [meals, setMeals] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchMeals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.append('search', search.trim());
      if (selectedDietary.length > 0) params.append('dietary', selectedDietary.join(','));
      if (maxPrice !== '') params.append('maxPrice', String(maxPrice));
      params.append('sort', sort);
      params.append('page', String(page));
      params.append('limit', String(limit));

      const { res, data } = await fetchJsonWithRetry(`/api/meals?${params.toString()}`);
      if (!res.ok || !data) {
        throw new Error('Failed to load verified meal listings.');
      }
      const items = data.items || [];
      setMeals(items);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
      if (onSyncMealCounts) {
        onSyncMealCounts(items);
      }
    } catch (err) {
      setError(err.message || 'Error fetching meals.');
    } finally {
      setLoading(false);
    }
  }, [search, selectedDietary, maxPrice, sort, page, limit, onSyncMealCounts]);

  useEffect(() => {
    fetchMeals();
  }, [fetchMeals]);

  const toggleDietary = (diet) => {
    setPage(1);
    if (selectedDietary.includes(diet)) {
      setSelectedDietary(selectedDietary.filter((d) => d !== diet));
    } else {
      setSelectedDietary([...selectedDietary, diet]);
    }
  };

  const clearAllFilters = () => {
    setSearch('');
    setSelectedDietary([]);
    setMaxPrice('');
    setSort('newest');
    setPage(1);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            SSU Bulan Meal Directory
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-1">
            Displaying only currently verified meals audited by SSU Bulan Campus verifiers.
          </p>
        </div>

        <button
          type="button"
          onClick={clearAllFilters}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl bg-white border border-stone-200 text-xs font-semibold text-stone-800 hover:bg-stone-50 shadow-2xs transition whitespace-nowrap"
        >
          Reset All Filters
        </button>
      </div>

      {/* Filter and Search Bar Controls */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200 shadow-2xs space-y-4">
        {/* Search input and Sort */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-3 relative">
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by meal name, canteen stall, or ingredients..."
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 text-xs sm:text-sm text-stone-900 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-2.5 text-stone-400 hover:text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div>
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs sm:text-sm text-stone-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
            >
              <option value="newest">Sort: Recently Verified</option>
              <option value="price_asc">Sort: Price (Low to High)</option>
              <option value="price_desc">Sort: Price (High to Low)</option>
              <option value="most_chosen">Sort: Most Chosen</option>
              <option value="name_asc">Sort: Name (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Dietary Filters */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-2">
            Dietary Restrictions (Multi-Select)
          </div>
          <div className="flex flex-wrap gap-2">
            {DIETARY_OPTIONS.map((diet) => {
              const active = selectedDietary.includes(diet);
              return (
                <button
                  key={diet}
                  type="button"
                  onClick={() => toggleDietary(diet)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition border whitespace-nowrap ${
                    active
                      ? 'bg-[#059669] text-white border-[#059669] shadow-2xs'
                      : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50 hover:border-stone-300'
                  }`}
                >
                  {diet}
                </button>
              );
            })}
          </div>
        </div>

        {/* Price Filter & Results Counter */}
        <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mr-1">
              Max Price:
            </span>
            <button
              type="button"
              onClick={() => {
                setMaxPrice('');
                setPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${
                maxPrice === ''
                  ? 'bg-[#059669] text-white border-[#059669]'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              Any
            </button>
            {PRICE_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setMaxPrice(p);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition tabular-nums ${
                  maxPrice === p
                    ? 'bg-[#059669] text-white border-[#059669]'
                    : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                }`}
              >
                &lt;= ₱{p}
              </button>
            ))}
          </div>

          <div className="text-xs text-stone-500 tabular-nums">
            Showing {meals.length} of {total} verified dishes
          </div>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={fetchMeals}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 transition"
          >
            Retry
          </button>
        </div>
      )}

      {/* Directory Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 animate-pulse"
            >
              <div className="aspect-[4/3] bg-stone-200 rounded-xl" />
              <div className="h-4 bg-stone-200 rounded w-2/3" />
              <div className="h-3 bg-stone-100 rounded w-full" />
              <div className="h-3 bg-stone-100 rounded w-4/5" />
              <div className="h-8 bg-stone-200 rounded-xl" />
            </div>
          ))}
        </div>
      ) : meals.length > 0 ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {meals.map((meal) => (
              <MealCard
                key={meal.id}
                meal={meal}
                isChosen={chosenMealIds?.has(meal.id) || false}
                choiceCount={mealChoiceCounts?.[meal.id] ?? meal.choiceCount ?? 0}
                choiceLoading={pendingChoiceIds?.has(meal.id) || false}
                onToggleChoice={onToggleChoice}
                onSelect={onSelectMeal}
                onReport={onReportMeal}
              />
            ))}
          </div>

          {/* Pagination Controls */}
          <div className="flex items-center justify-center gap-3 pt-4">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="px-4 py-2 rounded-xl bg-white border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-45 transition"
            >
              Previous
            </button>
            <span className="text-xs text-stone-600 px-2 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              className="px-4 py-2 rounded-xl bg-white border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-45 transition"
            >
              Next
            </button>
          </div>
        </div>
      ) : (
        /* Empty Results State */
        <div className="text-center py-16 px-4 bg-white rounded-3xl border border-stone-200 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mx-auto">
            <SlidersHorizontal className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-bold text-stone-900">
            No Verified Meals Match Your Filters
          </h3>
          <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
            Try broadening your search term, clearing specific dietary restriction filters, or raising your maximum price limit.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={clearAllFilters}
              className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-semibold text-xs transition shadow-2xs"
            >
              Reset Filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
