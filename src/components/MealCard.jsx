import React, { useState } from 'react';
import { ShieldCheck, MapPin, CheckCircle2, Flag } from 'lucide-react';

export const MealCard = ({
  meal,
  onSelect,
  onReport,
  onChoiceRecorded,
}) => {
  const [chosen, setChosen] = useState(false);
  const [choiceLoading, setChoiceLoading] = useState(false);
  const [currentChoiceCount, setCurrentChoiceCount] = useState(meal.choiceCount || 0);

  const handleChoiceClick = async (e) => {
    e.stopPropagation();
    if (choiceLoading || chosen) return;

    setChoiceLoading(true);
    try {
      // Send anonymous meal-choice event
      const dedupToken =
        localStorage.getItem('cmg_student_token') ||
        'tok_' + Math.random().toString(36).substring(2, 10);
      localStorage.setItem('cmg_student_token', dedupToken);

      const res = await fetch(`/api/meals/${meal.id}/choices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dedupToken }),
      });

      if (res.ok) {
        const data = await res.json();
        setChosen(true);
        setCurrentChoiceCount(data.choiceCount);
        if (onChoiceRecorded) {
          onChoiceRecorded(meal.id, data.choiceCount);
        }
      }
    } catch (err) {
      console.error('Failed to submit choice:', err);
    } finally {
      setChoiceLoading(false);
    }
  };

  const formattedDate = meal.verifiedAt
    ? new Date(meal.verifiedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Verified';

  return (
    <article
      onClick={() => onSelect(meal)}
      className="bg-white rounded-2xl border border-stone-200/80 shadow-xs hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col overflow-hidden group"
    >
      {/* Meal Image with Verification Badge Overlay */}
      <div className="relative aspect-4/3 w-full bg-stone-100 overflow-hidden">
        {meal.imageUrl ? (
          <img
            src={meal.imageUrl}
            alt={meal.name}
            className="w-full h-full object-cover group-hover:scale-102 transition duration-300"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-stone-100 text-stone-400">
            <span className="text-sm font-medium">No Image Available</span>
          </div>
        )}

        {/* Verification Status Badge */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-600/90 text-white text-xs font-semibold backdrop-blur-xs shadow-xs">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>VERIFIED • {formattedDate}</span>
        </div>

        {/* Sample Seed Watermark if applicable */}
        {meal.isSampleSeed === 1 && (
          <div className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-stone-900/70 text-stone-200 text-[10px] font-medium backdrop-blur-xs">
            Sample Seed
          </div>
        )}

        {/* Price Tag in Philippine Pesos */}
        <div className="absolute bottom-3 right-3 px-3 py-1 rounded-xl bg-white/95 text-stone-900 font-bold text-base shadow-sm backdrop-blur-xs border border-stone-200">
          ₱{meal.price.toFixed(2)}
        </div>
      </div>

      {/* Content Section */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Vendor & Location */}
          <div className="flex items-center gap-1.5 text-xs text-stone-500 mb-1.5">
            <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="font-medium text-stone-700 truncate">
              {meal.vendorName || 'Campus Vendor'}
            </span>
            <span className="text-stone-300">•</span>
            <span className="truncate">{meal.vendorLocation || 'SSU Bulan'}</span>
          </div>

          {/* Meal Title */}
          <h3 className="font-bold text-base text-stone-900 group-hover:text-emerald-700 transition line-clamp-1 mb-2">
            {meal.name}
          </h3>

          {/* Description */}
          <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed mb-3">
            {meal.description}
          </p>

          {/* Dietary Labels */}
          {meal.dietaryRestrictions && meal.dietaryRestrictions.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-3">
              {meal.dietaryRestrictions.map((diet) => (
                <span
                  key={diet}
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/60"
                >
                  {diet}
                </span>
              ))}
            </div>
          )}

          {/* Key Allergens Alert if any */}
          {meal.allergens && meal.allergens.length > 0 && (
            <div className="text-[11px] text-amber-700 bg-amber-50 px-2 py-1 rounded-md border border-amber-200/50 mb-3 flex items-center gap-1">
              <span className="font-medium">Declared Allergens:</span>
              <span className="truncate">{meal.allergens.join(', ')}</span>
            </div>
          )}
        </div>

        {/* Footer Actions: "I Chose This" button and Details trigger */}
        <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2 mt-auto">
          {/* "I Chose This" action */}
          <button
            onClick={handleChoiceClick}
            disabled={chosen || choiceLoading}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              chosen
                ? 'bg-emerald-100 text-emerald-800 cursor-default'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95'
            }`}
            title="Record that you chose this meal"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{chosen ? 'Chosen!' : 'I Chose This'}</span>
            <span className="ml-0.5 opacity-80">({currentChoiceCount})</span>
          </button>

          {/* Report link button */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onReport(meal);
            }}
            className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition text-xs flex items-center gap-1"
            title="Report incorrect information"
          >
            <Flag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Report</span>
          </button>
        </div>
      </div>
    </article>
  );
};
