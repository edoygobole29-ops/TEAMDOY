import React, { useState, useEffect } from 'react';
import { Utensils, Check, X, CheckCircle2 } from 'lucide-react';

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
  isChosen = false,
  choiceCount,
  choiceLoading = false,
  onToggleChoice,
  onSelect,
  onReport,
}) => {
  const [imgError, setImgError] = useState(false);
  const currentChoiceCount = choiceCount ?? meal.choiceCount ?? 0;

  const handleChoiceClick = async (e) => {
    e.stopPropagation();
    if (choiceLoading || !onToggleChoice) return;
    await onToggleChoice(meal);
  };

  const formattedDate = meal.verifiedAt
    ? new Date(meal.verifiedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })
    : 'Verified';

  const photoSrc = resolveMealImage(meal);
  const visibleDietary = (meal.dietaryRestrictions || []).slice(0, 3);

  useEffect(() => {
    setImgError(false);
  }, [photoSrc]);

  return (
    <article
      onClick={() => onSelect(meal)}
      className="bg-white rounded-2xl border border-stone-200 shadow-2xs hover:shadow-md hover:border-[#047857] transition-all cursor-pointer flex flex-col overflow-hidden group"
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
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-emerald-50 to-stone-100 text-[#047857] px-6 text-center">
            <Utensils className="w-8 h-8" />
            <span className="text-sm font-semibold text-stone-800 line-clamp-2 max-w-full">
              {meal.name}
            </span>
          </div>
        )}

        {/* Verification Badge (Icon + Text, WCAG >= 4.5:1) */}
        <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#047857] text-white text-xs font-bold tracking-wide shadow-xs">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>VERIFIED · {formattedDate}</span>
        </div>

        {/* Price Tag */}
        <div className="absolute bottom-3 right-3 px-3 py-1 rounded-xl bg-white/95 text-stone-900 font-extrabold text-base shadow-sm border border-stone-200 tabular-nums">
          ₱{Number(meal.price || 0).toFixed(2)}
        </div>
      </div>

      {/* Content Section */}
      <div className="p-5 flex-1 flex flex-col">
        <div>
          {/* Vendor & Location (clean unboxed metadata) */}
          <p className="text-sm font-medium text-stone-600 mb-1 truncate">
            {meal.vendorName || 'Campus Vendor'} · {meal.vendorLocation || 'SSU Bulan'}
          </p>

          {/* Meal Title (never cut mid-word) */}
          <h3 className="font-bold text-lg text-stone-900 group-hover:text-[#047857] transition line-clamp-2 leading-snug mb-2">
            {meal.name}
          </h3>

          {/* Description (>=16px body text) */}
          <p className="text-base text-stone-700 line-clamp-2 leading-relaxed mb-3">
            {meal.description}
          </p>

          {/* Dietary Labels (clean unboxed inline text) */}
          {visibleDietary.length > 0 && (
            <p className="text-sm font-semibold text-[#065F46] mb-3">
              {visibleDietary.join(' · ')}
            </p>
          )}

          {/* Declared Allergens Bar */}
          {meal.allergens && meal.allergens.length > 0 && (
            <div className="text-sm text-[#78350F] bg-amber-50 px-3 py-2 rounded-lg border border-amber-200 mb-3">
              <span className="font-bold">Declared Allergens: </span>
              <span>{meal.allergens.join(', ')}</span>
            </div>
          )}
        </div>

        {/* Footer Actions (>= 44x44px touch targets) */}
        <div className="pt-3 border-t border-stone-200 flex items-center justify-between gap-2 mt-auto">
          <button
            type="button"
            onClick={handleChoiceClick}
            disabled={choiceLoading}
            aria-pressed={isChosen}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition tabular-nums whitespace-nowrap shrink-0 disabled:opacity-60 ${
              isChosen
                ? 'bg-emerald-50 text-[#065F46] border border-[#047857] hover:bg-rose-50 hover:text-[#B91C1C] hover:border-rose-300'
                : 'bg-[#047857] hover:bg-[#065F46] text-white active:scale-[0.98]'
            }`}
            title={
              isChosen
                ? 'Click to unchoose this meal'
                : 'Record that you chose this meal'
            }
          >
            {isChosen ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Chosen ({currentChoiceCount})</span>
                <X className="w-3.5 h-3.5 shrink-0" />
              </>
            ) : (
              <span>I Chose This ({currentChoiceCount})</span>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onReport(meal);
            }}
            className="min-h-[44px] min-w-[44px] px-4 py-2 rounded-xl bg-white border border-stone-300 text-stone-800 hover:text-[#B91C1C] hover:bg-rose-50 hover:border-rose-300 transition text-sm font-semibold whitespace-nowrap"
            title="Report incorrect information"
          >
            Report
          </button>
        </div>
      </div>
    </article>
  );
};
