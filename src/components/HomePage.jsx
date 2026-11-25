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
  const [heroImgError, setHeroImgError] = useState(false);

  useEffect(() => {
    async function loadFeatured() {
      try {
        const res = await fetch('/api/meals?limit=6&sort=most_chosen');
        if (res.ok) {
          const data = await res.json();
          const items = data.items || [];
          setFeaturedMeals(items);
          if (onSyncMealCounts) {
            onSyncMealCounts(items);
          }
        }
      } catch (err) {
        console.error('Failed to load featured meals:', err);
      } finally {
        setLoading(false);
      }
    }
    loadFeatured();
  }, [onSyncMealCounts]);

  const quickDietary = [
    { label: 'Halal', query: 'Halal' },
    { label: 'Vegan', query: 'Vegan' },
    { label: 'Vegetarian', query: 'Vegetarian' },
    { label: 'Gluten-Free', query: 'Gluten-Free' },
    { label: 'Lactose-Free', query: 'Lactose-Free' },
    { label: 'Nut-Free', query: 'Nut-Free' },
  ];

  return (
    <div className="space-y-12 pb-16">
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

        {/* Balanced mint-ivory readability scrim over the food backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#E9F7F0]/70 via-[#F4FBF7]/65 to-[#F8F9F8]/88 backdrop-blur-[1px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(244,251,247,0.88)_0%,rgba(244,251,247,0.52)_55%,rgba(233,247,240,0.22)_100%)]"
        />

        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-5">
          <div className="inline-flex items-center px-4 py-1.5 rounded-full bg-[#D1FAE5]/95 text-[#065F46] text-xs font-semibold shadow-2xs border border-emerald-200/70">
            Sorsogon State University • Bulan Campus
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold text-stone-900 tracking-tight leading-[1.15] text-balance">
            Discover Affordable, Verified Meals Suited to Your Dietary Needs.
          </h1>

          <p className="max-w-xl mx-auto text-sm sm:text-base text-stone-700 font-medium leading-relaxed">
            Never guess what is in your campus food again. Browse verified ingredients, allergens, and dietary classifications from stalls across Bulan Campus with prices starting at ₱25.
          </p>

          {/* Prominent Search Bar */}
          <div className="max-w-2xl mx-auto pt-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onNavigateToBrowse(searchInput);
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-0 rounded-2xl bg-white/95 border border-stone-200 shadow-md shadow-emerald-950/5 focus-within:ring-2 focus-within:ring-emerald-500 p-1.5"
            >
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search meal name, stall, or ingredient (e.g. munggo, halal chicken, bihon)..."
                className="w-full px-4 py-2.5 text-xs sm:text-sm text-stone-900 placeholder-stone-400 focus:outline-none bg-transparent"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-semibold text-xs sm:text-sm transition shrink-0 whitespace-nowrap"
              >
                Find Your Meal →
              </button>
            </form>
          </div>

          {/* Quick Dietary Access */}
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs text-stone-700 font-semibold mr-1">
              Quick Dietary Access:
            </span>
            {quickDietary.map((d) => (
              <button
                key={d.label}
                type="button"
                onClick={() => onNavigateToBrowse('', d.query)}
                className="px-3.5 py-1 rounded-full bg-white/95 hover:bg-emerald-50 border border-stone-200 hover:border-emerald-300 text-xs font-medium text-stone-700 hover:text-emerald-800 transition shadow-2xs whitespace-nowrap"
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
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-1">
              VERIFIED CAMPUS LISTINGS
            </p>
            <h2 className="text-2xl sm:text-[28px] font-extrabold text-stone-900 tracking-tight">
              Popular Verified Student Choices
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 mt-1">
              Live records from SSU Bulan canteens, audited by student verifiers.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigateToBrowse()}
            className="inline-flex items-center px-4 py-2 rounded-xl bg-white hover:bg-stone-50 border border-stone-200 text-stone-800 text-xs font-semibold shadow-2xs transition whitespace-nowrap shrink-0"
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
                <div className="h-4 bg-stone-200 rounded w-3/4" />
                <div className="h-3 bg-stone-100 rounded w-full" />
                <div className="h-8 bg-stone-200 rounded-xl" />
              </div>
            ))}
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
          <div className="text-center py-12 bg-white rounded-2xl border border-stone-200">
            <p className="text-sm text-stone-600">No verified meals available at the moment.</p>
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
