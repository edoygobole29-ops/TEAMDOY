import React from 'react';
import { ShieldCheck, Search, ClipboardCheck, Flag, CheckCircle2 } from 'lucide-react';

export const VerificationExplainer = () => {
  return (
    <section className="bg-gradient-to-br from-emerald-50/70 via-stone-50 to-stone-100 rounded-3xl p-6 sm:p-10 border border-emerald-100/80 shadow-xs my-8">
      <div className="max-w-3xl mx-auto text-center mb-10">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold mb-3">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>The Campus Verification Standard</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          How SSU Bulan Meals Are Verified
        </h2>
        <p className="mt-2 text-stone-600 text-sm sm:text-base leading-relaxed">
          Students need trustworthy ingredient and dietary information, not guesswork.
          Our team audits campus vendors in-person before any meal is published.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Step 1 */}
        <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black mb-4">
              1
            </div>
            <h3 className="font-bold text-stone-900 text-base mb-2 flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-600" />
              <span>In-Person Stall Audit</span>
            </h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Authorized student verifiers visit canteens across Bulan Campus, reviewing raw ingredients, cooking broths, and oils directly with food stall cooks.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-stone-100 flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>No unverified assumptions</span>
          </div>
        </div>

        {/* Step 2 */}
        <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center font-black mb-4">
              2
            </div>
            <h3 className="font-bold text-stone-900 text-base mb-2 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-teal-600" />
              <span>Allergen & Diet Review</span>
            </h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Each meal is cross-checked against strict criteria for Halal, Vegan, Vegetarian, Gluten-Free, and major allergens like soy, eggs, and nuts.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-stone-100 flex items-center gap-1.5 text-[11px] text-teal-700 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Explicit verifier sign-off</span>
          </div>
        </div>

        {/* Step 3 */}
        <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-black mb-4">
              3
            </div>
            <h3 className="font-bold text-stone-900 text-base mb-2 flex items-center gap-2">
              <Flag className="w-4 h-4 text-amber-600" />
              <span>Crowd Safety & Flagging</span>
            </h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              If a vendor alters a recipe or a student reports an undeclared topping, the listing is immediately FLAGGED and pulled from public view for investigation.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-stone-100 flex items-center gap-1.5 text-[11px] text-amber-700 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Immediate safety response</span>
          </div>
        </div>
      </div>
    </section>
  );
};
