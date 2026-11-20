import React, { useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';

export const MealDetailModal = ({
  meal,
  onClose,
  onReport,
  onChoiceRecorded,
}) => {
  if (!meal) return null;

  const [chosen, setChosen] = useState(false);
  const [choiceLoading, setChoiceLoading] = useState(false);
  const [choiceCount, setChoiceCount] = useState(meal.choiceCount || 0);

  const handleChoice = async () => {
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
        setChoiceCount(data.choiceCount);
        if (onChoiceRecorded) onChoiceRecorded(meal.id, data.choiceCount);
      }
    } catch (err) {
      console.error('Choice error:', err);
    } finally {
      setChoiceLoading(false);
    }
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
        <div className="px-6 py-4 border-b border-stone-100 flex items-center justify-between gap-4 shrink-0 bg-white">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-stone-900">
            {meal.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-stone-200 text-stone-500 hover:text-stone-800 hover:bg-stone-50 flex items-center justify-center transition shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {/* Verification & Price Summary Card */}
          <div className="rounded-2xl bg-[#fbf6ea] border border-amber-200/60 p-4 flex items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wide">
                VERIFIED ON {formattedDate.toUpperCase()}
              </span>
              <p className="text-xs text-stone-700 font-medium truncate">
                {meal.vendorName} • {meal.vendorLocation}
              </p>
            </div>
            <div className="px-4 py-1.5 rounded-xl bg-white border border-stone-200/80 text-stone-900 font-black text-lg shadow-2xs shrink-0">
              ₱{meal.price.toFixed(2)}
            </div>
          </div>

          {/* Sample Seed Banner */}
          {meal.isSampleSeed === 1 && (
            <div className="px-3.5 py-2 rounded-xl bg-stone-50 text-stone-600 text-xs border border-stone-200/80">
              Demonstration Record: SSU Bulan Campus Validation Model
            </div>
          )}

          {/* Description */}
          <div>
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-1.5">
              Meal Description
            </h4>
            <p className="text-sm text-stone-700 leading-relaxed">
              {meal.description}
            </p>
          </div>

          {/* Verified Dietary Suitability */}
          <div>
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-2">
              Verified Dietary Suitability
            </h4>
            {meal.dietaryRestrictions && meal.dietaryRestrictions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {meal.dietaryRestrictions.map((diet) => (
                  <span
                    key={diet}
                    className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                  >
                    {diet}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-stone-500">No specific dietary tags registered.</p>
            )}
          </div>

          {/* Complete Ingredients List */}
          <div>
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-2">
              Complete Ingredients List
            </h4>
            {meal.ingredients && meal.ingredients.length > 0 ? (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {meal.ingredients.map((ing, idx) => (
                  <li
                    key={idx}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-stone-200/90 text-xs font-medium text-stone-800"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-stone-700 shrink-0" />
                    <span>{ing}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-stone-500">No ingredient breakdown recorded.</p>
            )}
          </div>

          {/* Declared Allergens Warning */}
          <div>
            <h4 className="text-[10px] font-bold uppercase tracking-wider text-stone-500 mb-2">
              Declared Allergens
            </h4>
            {meal.allergens && meal.allergens.length > 0 ? (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-amber-800">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Contains the following declared allergen(s):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {meal.allergens.map((alg) => (
                    <span
                      key={alg}
                      className="px-2.5 py-0.5 rounded-md bg-amber-200/70 font-semibold text-amber-900"
                    >
                      {alg}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs font-medium text-emerald-800">
                Zero major priority allergens declared by the vendor during verification.
              </div>
            )}
          </div>

          {/* Audit & Verification Record */}
          <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/80 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-stone-500">
              <span className="font-bold text-stone-800">Audit &amp; Verification Record</span>
              <span>{formattedDate}</span>
            </div>
            {meal.verifiedByAdminName && (
              <p className="text-stone-600">
                Reviewed By: {meal.verifiedByAdminName}
              </p>
            )}
            {meal.verificationNotes && (
              <p className="text-stone-600">
                &quot;{meal.verificationNotes}&quot;
              </p>
            )}
            {meal.safetyNotes && (
              <p className="text-stone-800 font-semibold">
                Safety Notice: {meal.safetyNotes}
              </p>
            )}
          </div>

          {/* Standard Medical & Cross-contact Disclaimer */}
          <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200/80 text-[11px] text-stone-500 leading-relaxed">
            Disclaimer: Verification confirms an authorized verifier reviewed the recipe on campus. It does not eliminate all risk of kitchen cross-contact.
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-white border-t border-stone-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleChoice}
            disabled={chosen || choiceLoading}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition shadow-2xs ${
              chosen
                ? 'bg-emerald-100 text-emerald-800 cursor-default'
                : 'bg-[#059669] hover:bg-[#047857] text-white active:scale-95'
            }`}
          >
            <span>
              {chosen ? `Meal Choice Recorded (${choiceCount})` : `I Chose This Meal (${choiceCount})`}
            </span>
          </button>

          <span className="text-xs text-stone-400 hidden sm:inline">
            Anonymous choice signal
          </span>

          <button
            type="button"
            onClick={() => {
              onClose();
              onReport(meal);
            }}
            className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 transition"
          >
            Report Incorrect Info
          </button>
        </div>
      </div>
    </div>
  );
};
