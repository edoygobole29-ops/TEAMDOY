import React from 'react';

export const AboutPage = () => {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      {/* Header */}
      <div className="space-y-3 pb-2">
        <span className="inline-block px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
          Sorsogon State University • Bulan Campus
        </span>
        <h1 className="text-3xl sm:text-4xl font-black text-stone-900 tracking-tight">
          About the Campus Meal Guide
        </h1>
        <p className="text-sm text-stone-600 leading-relaxed max-w-2xl">
          An initiative from the College of Information and Communications Technology (CICT) to provide students with transparent, verified meal data across campus dining stalls.
        </p>
      </div>

      {/* Section Cards */}
      <div className="space-y-4">
        <section className="bg-white rounded-2xl p-6 border border-stone-200/90 shadow-2xs">
          <h2 className="text-sm sm:text-base font-bold text-stone-900 mb-2">
            1. The Problem We Address
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            Field findings compiled by Team DOY revealed that SorsU Bulan students struggle to find food that is affordable, filling, and safe for dietary restrictions due to missing ingredient lists and allergen notices.
          </p>
        </section>

        <section className="bg-white rounded-2xl p-6 border border-stone-200/90 shadow-2xs">
          <h2 className="text-sm sm:text-base font-bold text-stone-900 mb-2">
            2. Purpose &amp; Strict MVP Scope
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            Zero student account creation needed • Filter by verified dietary classifications &amp; Philippine Peso budget • Anonymous &quot;I Chose This&quot; intent tracking • Free community safety reporting.
          </p>
        </section>

        <section className="bg-white rounded-2xl p-6 border border-stone-200/90 shadow-2xs">
          <h2 className="text-sm sm:text-base font-bold text-stone-900 mb-2">
            3. How Meal Information is Collected &amp; Verified
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            Authorized student verifiers interview cooks on campus and inspect: (1) Vendor identity, (2) Complete ingredient inventory, (3) Allergen audit, and (4) Verifier notes &amp; timestamp.
          </p>
        </section>

        <section className="bg-amber-50/70 rounded-2xl p-6 border border-amber-200">
          <h2 className="text-sm sm:text-base font-bold text-amber-950 mb-2">
            4. Meaning of the Verification Badge &amp; Medical Disclaimer
          </h2>
          <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
            Verification confirms ingredients were audited on campus at the listed date. It is NOT a medical certification and cannot guarantee against accidental cross-contact in shared kitchens.
          </p>
        </section>

        <section className="bg-white rounded-2xl p-6 border border-stone-200/90 shadow-2xs">
          <h2 className="text-sm sm:text-base font-bold text-stone-900 mb-2">
            5. Student Reporting &amp; Flagging Policy
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            Reports generate a tracked reference code (RPT-2026-XXXX). Verified allergen or safety alerts transition the meal to FLAGGED, pulling it from the public directory immediately.
          </p>
        </section>
      </div>
    </div>
  );
};
