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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 sm:pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            SSU Bulan Meal Directory
          </h1>
          <p className="text-base text-stone-600 mt-1">
            Displaying only currently verified meals audited by SSU Bulan Campus verifiers.
          </p>
        </div>

        <button
          type="button"
          onClick={clearAllFilters}
          className="self-start sm:self-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-stone-300 text-sm font-bold text-stone-800 hover:bg-stone-50 shadow-2xs transition whitespace-nowrap"
        >
          Reset All Filters
        </button>
      </div>

      {/* Filter and Search Bar Controls */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-stone-200 shadow-2xs space-y-5">
        {/* Search input and Sort with visible labels */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-3">
            <label
              htmlFor="browse-meal-search"
              className="block text-sm font-bold text-stone-800 mb-1.5"
            >
              Search Meal, Stall, or Ingredient
            </label>
            <div className="relative">
              <input
                id="browse-meal-search"
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g., Ginataan, School Canteen, tofu..."
                className="w-full min-h-[44px] pl-4 pr-12 py-2.5 rounded-xl border border-stone-300 text-base text-stone-900 placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-[#047857]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search text"
                  className="absolute right-0 top-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-stone-600 hover:text-stone-900"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="browse-sort-select"
              className="block text-sm font-bold text-stone-800 mb-1.5"
            >
              Sort Meals
            </label>
            <select
              id="browse-sort-select"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-stone-300 text-base text-stone-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#047857] font-medium"
            >
              <option value="newest">Recently Verified</option>
              <option value="price_asc">Price (Low to High)</option>
              <option value="price_desc">Price (High to Low)</option>
              <option value="most_chosen">Most Chosen</option>
              <option value="name_asc">Name (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Dietary Filters */}
        <div>
          <div className="text-sm font-bold text-stone-800 mb-2">
            Dietary Restrictions (Select one or more)
          </div>
          <div className="flex flex-wrap gap-2">
            {DIETARY_OPTIONS.map((diet) => {
              const active = selectedDietary.includes(diet);
              return (
                <button
                  key={diet}
                  type="button"
                  onClick={() => toggleDietary(diet)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition border whitespace-nowrap ${
                    active
                      ? 'bg-[#047857] text-white border-[#047857] shadow-2xs'
                      : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-50 hover:border-stone-400'
                  }`}
                >
                  {diet}
                </button>
              );
            })}
          </div>
        </div>

        {/* Price Filter & Results Counter */}
        <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-stone-800 mr-1">
              Max Price:
            </span>
            <button
              type="button"
              onClick={() => {
                setMaxPrice('');
                setPage(1);
              }}
              aria-pressed={maxPrice === ''}
              className={`min-h-[44px] min-w-[44px] px-4 py-2 rounded-xl text-sm font-semibold border transition ${
                maxPrice === ''
                  ? 'bg-[#047857] text-white border-[#047857]'
                  : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-50'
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
                aria-pressed={maxPrice === p}
                className={`min-h-[44px] min-w-[44px] px-4 py-2 rounded-xl text-sm font-semibold border transition tabular-nums ${
                  maxPrice === p
                    ? 'bg-[#047857] text-white border-[#047857]'
                    : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-50'
                }`}
              >
                &lt;= ₱{p}
              </button>
            ))}
          </div>

          <div className="text-sm font-medium text-stone-700 tabular-nums">
            Showing {meals.length} of {total} verified dishes
          </div>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 text-base text-[#991B1B] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-[#B91C1C] shrink-0" />
            <span>{error} Check your connection and tap Retry to reload.</span>
          </div>
          <button
            type="button"
            onClick={fetchMeals}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B91C1C] text-white text-sm font-bold hover:bg-[#991B1B] transition"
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
              <div className="h-5 bg-stone-200 rounded w-2/3" />
              <div className="h-4 bg-stone-100 rounded w-full" />
              <div className="h-4 bg-stone-100 rounded w-4/5" />
              <div className="h-11 bg-stone-200 rounded-xl" />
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
              className="min-h-[44px] min-w-[44px] px-5 py-2.5 rounded-xl bg-white border border-stone-300 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-45 transition"
            >
              Previous
            </button>
            <span className="text-sm font-medium text-stone-700 px-2 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
              className="min-h-[44px] min-w-[44px] px-5 py-2.5 rounded-xl bg-white border border-stone-300 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-45 transition"
            >
              Next
            </button>
          </div>
        </div>
      ) : (
        /* Empty Results State */
        <div className="text-center py-16 px-4 bg-white rounded-3xl border border-stone-200 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-stone-100 text-stone-600 flex items-center justify-center mx-auto">
            <SlidersHorizontal className="w-7 h-7" />
          </div>
          <h3 className="text-xl font-bold text-stone-900">
            No Verified Meals Match Your Filters
          </h3>
          <p className="text-base text-stone-600 max-w-md mx-auto leading-relaxed">
            Try broadening your search term, clearing specific dietary restriction filters, or raising your maximum price limit.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={clearAllFilters}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white font-bold text-sm transition shadow-2xs"
            >
              Reset All Filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
