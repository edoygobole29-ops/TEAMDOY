import React, { useEffect, useState } from 'react';
import heroCampusBackdrop from '../assets/images/hero_campus_backdrop_1795412603793.jpg';
import { MealCard } from './MealCard.jsx';
import { VerificationExplainer } from './VerificationExplainer.jsx';

export const HomePage = ({
  onNavigateToBrowse,
  onSelectMeal,
  onReportMeal,
  chosenMealIds,
  mealChoiceCounts,
  pendingChoiceIds,
  onToggleChoice,
  onSyncMealCounts,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [featuredMeals, setFeaturedMeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [heroImgError, setHeroImgError] = useState(false);

  const loadFeatured = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/meals?limit=50&sort=newest');
      if (!res.ok) {
        throw new Error('Could not load campus meal listings. Tap Retry to reload.');
      }
      const data = await res.json();
      const items = data.items || [];
      setFeaturedMeals(items);
      if (onSyncMealCounts) {
        onSyncMealCounts(items);
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load campus meals right now. Tap Retry to try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeatured();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const quickDietary = [
    { label: 'Halal', query: 'Halal' },
    { label: 'Vegan', query: 'Vegan' },
    { label: 'Vegetarian', query: 'Vegetarian' },
    { label: 'Gluten-Free', query: 'Gluten-Free' },
    { label: 'Lactose-Free', query: 'Lactose-Free' },
    { label: 'Nut-Free', query: 'Nut-Free' },
  ];

  return (
    <div className="space-y-12 pb-24 sm:pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-10 sm:pt-14 pb-12 sm:pb-16 bg-gradient-to-b from-[#E9F7F0] via-[#F4FBF7] to-[#F8F9F8] border-b border-stone-200/70">
        {!heroImgError && (
          <img
            src={heroCampusBackdrop}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgError(true)}
            className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center select-none"
          />
        )}

        {/* Readability scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#E9F7F0]/75 via-[#F4FBF7]/75 to-[#F8F9F8]/92 backdrop-blur-[1px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(244,251,247,0.92)_0%,rgba(244,251,247,0.6)_55%,rgba(233,247,240,0.28)_100%)]"
        />

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-5">
          <p className="text-sm font-bold text-[#065F46] tracking-wide">
            Sorsogon State University · Bulan Campus
          </p>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-stone-900 tracking-tight leading-[1.15] text-balance">
            Discover Affordable, Verified Meals Suited to Your Dietary Needs.
          </h1>

          <p className="max-w-xl mx-auto text-base text-stone-800 font-medium leading-relaxed">
            Never guess what is in your campus food again. Browse verified ingredients, allergens, and dietary classifications from stalls across Bulan Campus with prices starting at ₱25.
          </p>

          {/* Prominent Search Bar with Visible Label */}
          <div className="max-w-2xl mx-auto pt-2 text-left">
            <label
              htmlFor="home-meal-search"
              className="block text-sm font-bold text-stone-800 mb-2"
            >
              Search Campus Meals, Stalls, or Ingredients
            </label>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onNavigateToBrowse(searchInput);
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-2xl bg-white border border-stone-300 shadow-md shadow-emerald-950/5 focus-within:ring-2 focus-within:ring-[#047857] p-1.5"
            >
              <input
                id="home-meal-search"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="e.g., munggo, halal chicken, bihon..."
                className="w-full min-h-[44px] px-4 py-2.5 text-base text-stone-900 placeholder-stone-500 focus:outline-none bg-transparent"
              />
              <button
                type="submit"
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white font-bold text-sm sm:text-base transition shrink-0 whitespace-nowrap"
              >
                Find Your Meal →
              </button>
            </form>
          </div>

          {/* Quick Dietary Access */}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            <span className="text-sm text-stone-800 font-bold mr-1">
              Quick Dietary Filters:
            </span>
            {quickDietary.map((d) => (
              <button
                key={d.label}
                type="button"
                onClick={() => onNavigateToBrowse('', d.query)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-stone-300 hover:border-[#047857] text-sm font-semibold text-stone-800 hover:text-[#065F46] transition shadow-2xs whitespace-nowrap"
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Verified Meals Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-[#065F46] mb-1">
              Verified Campus Listings
            </p>
            <h2 className="text-2xl sm:text-[28px] font-extrabold text-stone-900 tracking-tight">
              Verified Campus Meals
            </h2>
            <p className="text-base text-stone-600 mt-1">
              Live records from SSU Bulan canteens, including newly verified dishes.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToBrowse()}
            className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-xl bg-white hover:bg-stone-50 border border-stone-300 text-stone-900 text-sm font-bold shadow-2xs transition whitespace-nowrap shrink-0"
          >
            View All Directory Meals →
          </button>
        </div>

        {/* Meal Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4 animate-pulse"
              >
                <div className="aspect-[4/3] bg-stone-200 rounded-xl" />
                <div className="h-5 bg-stone-200 rounded w-3/4" />
                <div className="h-4 bg-stone-100 rounded w-full" />
                <div className="h-11 bg-stone-200 rounded-xl" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="p-6 bg-rose-50 rounded-2xl border border-rose-300 text-center space-y-3">
            <p className="text-base font-semibold text-[#991B1B]">{loadError}</p>
            <button
              type="button"
              onClick={loadFeatured}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-bold text-sm transition"
            >
              Retry Loading Meals
            </button>
          </div>
        ) : featuredMeals.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredMeals.map((meal) => (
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
        ) : (
          <div className="text-center py-12 px-4 bg-white rounded-2xl border border-stone-200 space-y-4">
            <p className="text-base font-semibold text-stone-700">
              No verified campus meals are published yet. Browse the full directory or check back soon.
            </p>
            <button
              type="button"
              onClick={() => onNavigateToBrowse()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white font-bold text-sm transition"
            >
              Open Meal Directory
            </button>
          </div>
        )}
      </section>

      {/* Explainer Section: How Verification Works */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <VerificationExplainer />
      </section>
    </div>
  );
};
