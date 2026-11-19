import React, { useEffect, useState } from 'react';
import { MealCard } from './MealCard.jsx';
import { VerificationExplainer } from './VerificationExplainer.jsx';
import { Search, ArrowRight, ShieldCheck, Sparkles, Filter, CheckCircle2 } from 'lucide-react';

export const HomePage = ({
  onNavigateToBrowse,
  onSelectMeal,
  onReportMeal,
}) => {
  const [searchInput, setSearchInput] = useState('');
  const [featuredMeals, setFeaturedMeals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadFeatured() {
      try {
        const res = await fetch('/api/meals?limit=6&sort=most_chosen');
        if (res.ok) {
          const data = await res.json();
          setFeaturedMeals(data.items || []);
        }
      } catch (err) {
        console.error('Failed to load featured meals:', err);
      } finally {
        setLoading(false);
      }
    }
    loadFeatured();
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
    <div className="space-y-12 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-8 sm:pt-14 pb-12 sm:pb-16 bg-gradient-to-b from-emerald-50/60 via-white to-stone-50 border-b border-stone-200/60">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-100/90 text-emerald-800 text-xs font-semibold shadow-2xs border border-emerald-200/60">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <span>Sorsogon State University • Bulan Campus</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-stone-900 tracking-tight leading-[1.15]">
            Discover <span className="text-emerald-700">Affordable</span>,{' '}
            <span className="text-teal-700">Verified Meals</span> Suited to Your Dietary Needs.
          </h1>

          <p className="max-w-2xl mx-auto text-sm sm:text-base text-stone-600 leading-relaxed">
            Never guess what is in your campus food again. Browse verified ingredients, allergens, and dietary classifications from stalls across Bulan Campus with prices starting at ₱25.
          </p>

          {/* Prominent Search Bar */}
          <div className="max-w-2xl mx-auto pt-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onNavigateToBrowse(searchInput);
              }}
              className="relative flex items-center shadow-md rounded-2xl bg-white border border-stone-300 focus-within:ring-2 focus-within:ring-emerald-500 p-1.5"
            >
              <Search className="w-5 h-5 text-stone-400 ml-3 shrink-0" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search meal name, stall, or ingredient (e.g. munggo, halal chicken, bihon)..."
                className="w-full px-3 py-2.5 text-xs sm:text-sm text-stone-900 placeholder-stone-400 focus:outline-none"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm transition flex items-center gap-1.5 shrink-0"
              >
                <span>Find Your Meal</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Quick Dietary Filter Buttons */}
          <div className="pt-2">
            <div className="flex items-center justify-center gap-1.5 text-xs text-stone-500 mb-2">
              <Filter className="w-3.5 h-3.5" />
              <span>Quick Dietary Access:</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {quickDietary.map((d) => (
                <button
                  key={d.label}
                  onClick={() => onNavigateToBrowse('', d.query)}
                  className="px-3.5 py-1.5 rounded-full bg-white hover:bg-emerald-50 border border-stone-200 hover:border-emerald-300 text-xs font-semibold text-stone-700 hover:text-emerald-800 transition shadow-2xs flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3 text-emerald-600" />
                  <span>{d.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Featured Verified Meals Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-emerald-700 mb-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Verified Campus Listings</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
              Popular Verified Student Choices
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 mt-1">
              Live records from SSU Bulan canteens, audited by student verifiers.
            </p>
          </div>

          <button
            onClick={() => onNavigateToBrowse()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold transition"
          >
            <span>View All Directory Meals</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Meal Cards Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-white rounded-2xl border border-stone-200 p-4 space-y-4 animate-pulse"
              >
                <div className="aspect-4/3 bg-stone-200 rounded-xl" />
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
                onSelect={onSelectMeal}
                onReport={onReportMeal}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-12 bg-stone-50 rounded-2xl border border-stone-200">
            <p className="text-sm text-stone-600">No verified meals available at the moment.</p>
          </div>
        )}
      </section>

      {/* Explainer Section: How Verification Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <VerificationExplainer />
      </section>

      {/* Campus Commitment Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-stone-900 rounded-3xl p-8 sm:p-12 text-white flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2 text-center md:text-left">
            <h3 className="text-2xl font-bold tracking-tight">
              Notice a recipe change or unlisted ingredient?
            </h3>
            <p className="text-xs sm:text-sm text-stone-300 leading-relaxed">
              Help keep fellow students safe. Any student can anonymously report inaccurate meal information. Reports trigger an immediate review and temporary flagging when potential hazards are identified.
            </p>
          </div>
          <button
            onClick={() => onNavigateToBrowse()}
            className="px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-black text-sm transition shrink-0"
          >
            Explore the Directory
          </button>
        </div>
      </section>
    </div>
  );
};
