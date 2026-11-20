import React from 'react';

export const VerificationExplainer = () => {
  return (
    <section className="bg-[#EAF7F0]/85 rounded-3xl p-7 sm:p-10 border border-emerald-200/60">
      <div className="max-w-2xl mx-auto text-center mb-8">
        <div className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#D1FAE5] text-[#065F46] text-xs font-semibold mb-3">
          The Campus Verification Standard
        </div>
        <h2 className="text-2xl sm:text-[28px] font-extrabold text-stone-900 tracking-tight">
          How SSU Bulan Meals Are Verified
        </h2>
        <p className="mt-2 text-stone-600 text-xs sm:text-sm leading-relaxed">
          Students need trustworthy ingredient and dietary information, not guesswork. Our team audits campus vendors in-person before any meal is published.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Step 1 */}
        <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-sm shrink-0">
                1
              </div>
              <h3 className="font-bold text-stone-900 text-base">
                In-Person Stall Audit
              </h3>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              Authorized student verifiers visit canteens across Bulan Campus, reviewing raw ingredients, broths, and oils with cooks.
            </p>
          </div>
          <div className="mt-5 pt-3 border-t border-stone-100 text-xs text-emerald-700 font-semibold">
            No unverified assumptions
          </div>
        </div>

        {/* Step 2 */}
        <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-sm shrink-0">
                2
              </div>
              <h3 className="font-bold text-stone-900 text-base">
                Allergen & Diet Review
              </h3>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              Each meal is cross-checked against criteria for Halal, Vegan, Vegetarian, Gluten-Free, and major allergens.
            </p>
          </div>
          <div className="mt-5 pt-3 border-t border-stone-100 text-xs text-emerald-700 font-semibold">
            Explicit verifier sign-off
          </div>
        </div>

        {/* Step 3 */}
        <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center font-bold text-sm shrink-0">
                3
              </div>
              <h3 className="font-bold text-stone-900 text-base">
                Crowd Safety & Flagging
              </h3>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              If a vendor alters a recipe or a student reports an undeclared topping, the listing is immediately FLAGGED for audit.
            </p>
          </div>
          <div className="mt-5 pt-3 border-t border-stone-100 text-xs text-orange-600 font-semibold">
            Immediate safety response
          </div>
        </div>
      </div>
    </section>
  );
};
