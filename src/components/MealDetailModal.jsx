import React from 'react';
import { X, AlertTriangle, Check, CheckCircle2 } from 'lucide-react';

export const MealDetailModal = ({
  meal,
  isChosen = false,
  choiceCount,
  choiceLoading = false,
  onToggleChoice,
  onClose,
  onReport,
}) => {
  if (!meal) return null;

  const currentChoiceCount = choiceCount ?? meal.choiceCount ?? 0;

  const handleChoice = async () => {
    if (choiceLoading || !onToggleChoice) return;
    await onToggleChoice(meal);
  };

  const formattedDate = meal.verifiedAt
    ? new Date(meal.verifiedAt).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Recently';

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-stone-200 overflow-hidden max-h-[90vh] flex flex-col my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-4 shrink-0 bg-white">
          <h2 className="text-xl font-extrabold tracking-tight text-stone-900">
            {meal.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full border border-stone-300 text-stone-700 hover:text-stone-900 hover:bg-stone-100 flex items-center justify-center transition shrink-0"
            aria-label="Close meal details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Verification & Price Summary Card */}
          <div className="rounded-2xl bg-[#fbf6ea] border border-amber-200 p-4 flex items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-[#065F46] text-xs font-bold uppercase tracking-wide">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Verified on {formattedDate}</span>
              </span>
              <p className="text-sm text-stone-800 font-semibold truncate">
                {meal.vendorName} · {meal.vendorLocation}
              </p>
            </div>
            <div className="px-4 py-2 rounded-xl bg-white border border-stone-300 text-stone-900 font-black text-lg shadow-2xs shrink-0 tabular-nums">
              ₱{Number(meal.price || 0).toFixed(2)}
            </div>
          </div>

          {/* Description */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Meal Description
            </h4>
            <p className="text-base text-stone-800 leading-relaxed">
              {meal.description}
            </p>
          </div>

          {/* Verified Dietary Suitability */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-2">
              Verified Dietary Suitability
            </h4>
            {meal.dietaryRestrictions && meal.dietaryRestrictions.length > 0 ? (
              <p className="text-base font-semibold text-[#065F46]">
                {meal.dietaryRestrictions.join(' · ')}
              </p>
            ) : (
              <p className="text-base text-stone-600">No specific dietary tags registered.</p>
            )}
          </div>

          {/* Complete Ingredients List */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-2">
              Complete Ingredients List
            </h4>
            {meal.ingredients && meal.ingredients.length > 0 ? (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {meal.ingredients.map((ing, idx) => (
                  <li
                    key={idx}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-base font-medium text-stone-900"
                  >
                    <Check className="w-4 h-4 text-[#047857] shrink-0" />
                    <span>{ing}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-base text-stone-600">No ingredient breakdown recorded.</p>
            )}
          </div>

          {/* Declared Allergens Warning */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-2">
              Declared Allergens
            </h4>
            {meal.allergens && meal.allergens.length > 0 ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-base text-[#78350F] space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="w-5 h-5 text-[#92400E] shrink-0" />
                  <span>Contains declared allergen(s):</span>
                </div>
                <p className="font-semibold">
                  {meal.allergens.join(' · ')}
                </p>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-base font-medium text-[#065F46]">
                Zero major priority allergens declared by the vendor during verification.
              </div>
            )}
          </div>

          {/* Audit & Verification Record */}
          <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-1.5 text-sm">
            <div className="flex items-center justify-between text-stone-700">
              <span className="font-bold text-stone-900">Audit &amp; Verification Record</span>
              <span>{formattedDate}</span>
            </div>
            {meal.verifiedByAdminName && (
              <p className="text-stone-700">
                Reviewed By: {meal.verifiedByAdminName}
              </p>
            )}
            {meal.verificationNotes && (
              <p className="text-stone-700 text-base">
                &quot;{meal.verificationNotes}&quot;
              </p>
            )}
            {meal.safetyNotes && (
              <p className="text-stone-900 font-semibold text-base">
                Safety Notice: {meal.safetyNotes}
              </p>
            )}
          </div>

          {/* Standard Medical & Cross-contact Disclaimer */}
          <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm text-stone-700 leading-relaxed">
            Disclaimer: Verification confirms an authorized verifier reviewed the recipe on campus. It does not eliminate all risk of kitchen cross-contact.
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-white border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleChoice}
            disabled={choiceLoading}
            aria-pressed={isChosen}
            className={`min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm sm:text-base font-bold transition shadow-2xs tabular-nums whitespace-nowrap disabled:opacity-60 ${
              isChosen
                ? 'bg-emerald-50 text-[#065F46] border border-[#047857] hover:bg-rose-50 hover:text-[#B91C1C] hover:border-rose-300'
                : 'bg-[#047857] hover:bg-[#065F46] text-white active:scale-95'
            }`}
            title={isChosen ? 'Click to unchoose this meal' : 'Record that you chose this meal'}
          >
            {isChosen ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>Chosen ({currentChoiceCount}) · Undo</span>
              </>
            ) : (
              <span>I Chose This Meal ({currentChoiceCount})</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onReport(meal);
            }}
            className="min-h-[44px] inline-flex items-center px-4 py-2.5 rounded-xl text-sm font-bold text-[#B91C1C] hover:bg-rose-50 border border-rose-300 transition"
          >
            Report Incorrect Info
          </button>
        </div>
      </div>
    </div>
  );
};
