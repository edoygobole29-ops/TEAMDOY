import React from 'react';

export const VerificationExplainer = () => {
  return (
    <section className="bg-[#EAF7F0]/85 rounded-3xl p-7 sm:p-10 border border-emerald-200/70">
      <div className="max-w-2xl mx-auto text-center mb-8">
        <p className="text-sm font-bold text-[#065F46] mb-2">
          The Campus Verification Standard
        </p>
        <h2 className="text-2xl sm:text-[28px] font-extrabold text-stone-900 tracking-tight">
          How SSU Bulan Meals Are Verified
        </h2>
        <p className="mt-2 text-stone-700 text-base leading-relaxed">
          Students need trustworthy ingredient and dietary information, not guesswork. Our team audits campus vendors in-person before any meal is published.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Step 1 */}
        <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-100 text-[#065F46] flex items-center justify-center font-bold text-base shrink-0">
                1
              </div>
              <h3 className="font-bold text-stone-900 text-lg">
                In-Person Stall Audit
              </h3>
            </div>
            <p className="text-base text-stone-700 leading-relaxed">
              Authorized student verifiers visit canteens across Bulan Campus, reviewing raw ingredients, broths, and oils with cooks.
            </p>
          </div>
          <div className="mt-5 pt-3 border-t border-stone-200 text-sm text-[#065F46] font-bold">
            No unverified assumptions
          </div>
        </div>

        {/* Step 2 */}
        <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-100 text-[#065F46] flex items-center justify-center font-bold text-base shrink-0">
                2
              </div>
              <h3 className="font-bold text-stone-900 text-lg">
                Allergen &amp; Diet Review
              </h3>
            </div>
            <p className="text-base text-stone-700 leading-relaxed">
              Each meal is cross-checked against criteria for Halal, Vegan, Vegetarian, Gluten-Free, and major allergens.
            </p>
          </div>
          <div className="mt-5 pt-3 border-t border-stone-200 text-sm text-[#065F46] font-bold">
            Explicit verifier sign-off
          </div>
        </div>

        {/* Step 3 */}
        <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-lg bg-amber-100 text-[#78350F] flex items-center justify-center font-bold text-base shrink-0">
                3
              </div>
              <h3 className="font-bold text-stone-900 text-lg">
                Crowd Safety &amp; Flagging
              </h3>
            </div>
            <p className="text-base text-stone-700 leading-relaxed">
              If a vendor alters a recipe or a student reports an undeclared topping, the listing is immediately FLAGGED for audit.
            </p>
          </div>
          <div className="mt-5 pt-3 border-t border-stone-200 text-sm text-[#92400E] font-bold">
            Immediate safety response
          </div>
        </div>
      </div>
    </section>
  );
};
