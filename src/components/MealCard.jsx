import React, { useState } from 'react';
import { Utensils } from 'lucide-react';

const LOCAL_MEAL_PHOTO_MAP = [
  { match: 'monggo', src: '/assets/aistudio/Ginisang_Monggo_with_Malunggay__Pork-Free__ad6fe8c0.jpg' },
  { match: 'tokwa', src: '/assets/aistudio/Crispy_Tokwa_Bites_with_Calamansi-Glaze_6a6dbc15.jpg' },
  { match: 'inasal', src: '/assets/aistudio/Halal_Chicken_Inasal_Rice_Bowl_b641a195.jpg' },
  { match: 'laing', src: '/assets/aistudio/Laing_na_Dahon_ng_Gabi__Pure_Coconut_Milk__d687dea6.jpg' },
  { match: 'lugaw', src: '/assets/aistudio/Plain_Steamed_Lugaw_with_Toasted_Garlic_1c8a1959.jpg' },
  { match: 'bihon', src: '/assets/aistudio/Vegetable_Bihon_Guisado_ccc7febd.jpg' },
  { match: 'kebab', src: '/assets/aistudio/Halal_Beef_Kebab_Plate_aa4b1119.jpg' },
];

function isSafeImageSrc(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (_e) {
    return false;
  }
}

function resolveMealImage(meal) {
  if (isSafeImageSrc(meal?.imageUrl) && !meal.imageUrl.includes('unsplash.com')) {
    return meal.imageUrl.trim();
  }
  const lower = (meal?.name || '').toLowerCase();
  const matched = LOCAL_MEAL_PHOTO_MAP.find((item) => lower.includes(item.match));
  if (matched) return matched.src;
  return isSafeImageSrc(meal?.imageUrl) ? meal.imageUrl.trim() : '';
}

export const MealCard = ({
  meal,
  onSelect,
  onReport,
  onChoiceRecorded,
}) => {
  const [chosen, setChosen] = useState(false);
  const [choiceLoading, setChoiceLoading] = useState(false);
  const [currentChoiceCount, setCurrentChoiceCount] = useState(meal.choiceCount || 0);
  const [imgError, setImgError] = useState(false);

  const handleChoiceClick = async (e) => {
    e.stopPropagation();
    if (choiceLoading || chosen) return;

    setChoiceLoading(true);
    try {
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
      })
    : 'Verified';

  const photoSrc = resolveMealImage(meal);
  const visibleDietary = (meal.dietaryRestrictions || []).slice(0, 3);

  return (
    <article
      onClick={() => onSelect(meal)}
      className="bg-white rounded-2xl border border-stone-200 shadow-2xs hover:shadow-md hover:border-emerald-300 transition-all cursor-pointer flex flex-col overflow-hidden group"
    >
      {/* Meal Photo Container */}
      <div className="relative aspect-[4/3] w-full bg-emerald-50/40 overflow-hidden">
        {photoSrc && !imgError ? (
          <img
            src={photoSrc}
            alt={meal.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-emerald-50 to-stone-100 text-emerald-700/70 px-4 text-center">
            <Utensils className="w-7 h-7" />
            <span className="text-xs font-medium text-stone-600 line-clamp-1">{meal.name}</span>
          </div>
        )}

        {/* Verification Badge */}
        <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#059669]/95 text-white text-[11px] font-bold tracking-wide backdrop-blur-xs shadow-xs">
          VERIFIED • {formattedDate}
        </div>

        {/* Price Tag */}
        <div className="absolute bottom-3 right-3 px-3 py-1 rounded-xl bg-white/95 text-stone-900 font-extrabold text-sm shadow-sm border border-stone-200/80 tabular-nums">
          ₱{Number(meal.price || 0).toFixed(2)}
        </div>
      </div>

      {/* Content Section */}
      <div className="p-5 flex-1 flex flex-col">
        <div>
          {/* Vendor & Location */}
          <p className="text-[11px] text-stone-500 mb-1 truncate">
            {meal.vendorName || 'Campus Vendor'} • {meal.vendorLocation || 'SSU Bulan'}
          </p>

          {/* Meal Title */}
          <h3 className="font-bold text-[15px] text-stone-900 group-hover:text-emerald-700 transition line-clamp-1 mb-1.5">
            {meal.name}
          </h3>

          {/* Description */}
          <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed mb-3">
            {meal.description}
          </p>

          {/* Dietary Labels */}
          {visibleDietary.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-3">
              {visibleDietary.map((diet) => (
                <span
                  key={diet}
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/70"
                >
                  {diet}
                </span>
              ))}
            </div>
          )}

          {/* Declared Allergens Bar */}
          {meal.allergens && meal.allergens.length > 0 && (
            <div className="text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded-lg border border-amber-200/80 mb-3 truncate">
              <span className="font-semibold">Declared Allergens: </span>
              <span>{meal.allergens.join(', ')}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2 mt-auto">
          <button
            type="button"
            onClick={handleChoiceClick}
            disabled={chosen || choiceLoading}
            className={`inline-flex items-center px-3.5 py-2 rounded-lg text-xs font-semibold transition tabular-nums whitespace-nowrap ${
              chosen
                ? 'bg-emerald-100 text-emerald-800 cursor-default'
                : 'bg-[#059669] hover:bg-[#047857] text-white active:scale-[0.98]'
            }`}
            title="Record that you chose this meal"
          >
            {chosen ? `Chosen! (${currentChoiceCount})` : `I Chose This (${currentChoiceCount})`}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReport(meal);
            }}
            className="px-3.5 py-2 rounded-lg bg-white border border-stone-200 text-stone-700 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-200 transition text-xs font-medium whitespace-nowrap"
            title="Report incorrect information"
          >
            Report
          </button>
        </div>
      </div>
    </article>
  );
};
