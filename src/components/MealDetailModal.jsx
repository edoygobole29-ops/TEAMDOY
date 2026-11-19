import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Flag,
  Calendar,
  Sparkles,
} from 'lucide-react';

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
        {/* Header Image & Close button */}
        <div className="relative h-60 sm:h-72 w-full bg-stone-900 shrink-0">
          {meal.imageUrl ? (
            <img
              src={meal.imageUrl}
              alt={meal.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-stone-400">
              No image
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/20 to-transparent" />

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-full bg-stone-900/70 hover:bg-stone-900 text-white transition backdrop-blur-xs"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Verification Badge */}
          <div className="absolute top-4 left-4 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600/95 text-white text-xs font-semibold backdrop-blur-xs shadow-md">
            <ShieldCheck className="w-4 h-4" />
            <span>VERIFIED ON {formattedDate}</span>
          </div>

          {/* Title & Price on overlay */}
          <div className="absolute bottom-4 left-4 right-4 text-white">
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-emerald-300 font-medium mb-1">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>{meal.vendorName} • {meal.vendorLocation}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  {meal.name}
                </h2>
              </div>
              <div className="px-4 py-1.5 rounded-2xl bg-white text-stone-900 font-black text-xl shadow-lg shrink-0">
                ₱{meal.price.toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Sample Seed Banner */}
          {meal.isSampleSeed === 1 && (
            <div className="px-3 py-1.5 rounded-lg bg-stone-100 text-stone-600 text-xs flex items-center justify-between border border-stone-200">
              <span className="font-medium">Demonstration Record:</span>
              <span className="text-stone-500">SSU Bulan Campus Validation Model</span>
            </div>
          )}

          {/* Description */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">
              Meal Description
            </h4>
            <p className="text-sm text-stone-700 leading-relaxed">
              {meal.description}
            </p>
          </div>

          {/* Verified Dietary Suitability */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
              Verified Dietary Suitability
            </h4>
            {meal.dietaryRestrictions && meal.dietaryRestrictions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {meal.dietaryRestrictions.map((diet) => (
                  <span
                    key={diet}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                  >
                    <Sparkles className="w-3 h-3 text-emerald-600" />
                    <span>{diet}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-stone-500">No specific dietary tags registered.</p>
            )}
          </div>

          {/* Complete Ingredients List */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
              Complete Ingredients List
            </h4>
            {meal.ingredients && meal.ingredients.length > 0 ? (
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {meal.ingredients.map((ing, idx) => (
                  <li
                    key={idx}
                    className="flex items-center gap-2 p-2 rounded-xl bg-stone-50 border border-stone-200/60 text-xs text-stone-800"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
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
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
              Declared Allergens
            </h4>
            {meal.allergens && meal.allergens.length > 0 ? (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-amber-800">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Contains the following declared allergen(s):</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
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
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200/60 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Zero major priority allergens declared by the vendor during verification.</span>
              </div>
            )}
          </div>

          {/* Verification Notes & Verifier Identity */}
          <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-2 text-xs">
            <div className="flex items-center justify-between text-stone-500">
              <span className="font-semibold text-stone-700">Audit & Verification Record</span>
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>{formattedDate}</span>
              </span>
            </div>
            {meal.verifiedByAdminName && (
              <p className="text-stone-600">
                <strong>Reviewed By:</strong> {meal.verifiedByAdminName}
              </p>
            )}
            {meal.verificationNotes && (
              <p className="text-stone-600 italic">
                "{meal.verificationNotes}"
              </p>
            )}
            {meal.safetyNotes && (
              <p className="text-stone-700 font-medium">
                <strong>Safety Notice:</strong> {meal.safetyNotes}
              </p>
            )}
          </div>

          {/* Standard Medical & Cross-contact Disclaimer */}
          <div className="p-3.5 rounded-xl bg-stone-100/80 border border-stone-200 text-[11px] text-stone-500 leading-relaxed flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
            <p>
              <strong>Disclaimer:</strong> Verification confirms that an authorized team verifier reviewed the vendor’s recipe and preparation on campus. It does not provide medical certification and cannot eliminate all risk of kitchen cross-contact. If you experience severe allergic reactions, always inform the food server.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={handleChoice}
              disabled={chosen || choiceLoading}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition shadow-sm ${
                chosen
                  ? 'bg-emerald-100 text-emerald-800 cursor-default'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{chosen ? 'Meal Choice Recorded!' : 'I Chose This Meal'}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-xs font-bold">
                {choiceCount}
              </span>
            </button>
            <span className="text-xs text-stone-500 hidden sm:inline">
              Anonymous choice signal
            </span>
          </div>

          <button
            onClick={() => {
              onClose();
              onReport(meal);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 transition"
          >
            <Flag className="w-3.5 h-3.5 text-rose-600" />
            <span>Report Incorrect Info</span>
          </button>
        </div>
      </div>
    </div>
  );
};
