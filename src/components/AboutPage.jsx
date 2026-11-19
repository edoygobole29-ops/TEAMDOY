import React from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  BookOpen,
  Users,
  Building,
  Flag,
  HeartHandshake,
} from 'lucide-react';

export const AboutPage = () => {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      {/* Header */}
      <div className="space-y-3 border-b border-stone-200 pb-8 text-center sm:text-left">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
          <Building className="w-3.5 h-3.5 text-emerald-700" />
          <span>Sorsogon State University • Bulan Campus</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-stone-900 tracking-tight">
          About the Campus Meal Guide
        </h1>
        <p className="text-sm text-stone-600 leading-relaxed max-w-2xl">
          An initiative from the College of Information and Communications Technology (CICT) to provide students with transparent, verified meal data across campus dining stalls.
        </p>
      </div>

      {/* The Problem Addressed */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-stone-900">
          <BookOpen className="w-5 h-5 text-emerald-600" />
          <h2 className="text-xl font-bold">1. The Problem We Address</h2>
        </div>
        <div className="bg-stone-50 rounded-2xl p-6 border border-stone-200/80 text-xs sm:text-sm text-stone-700 space-y-3 leading-relaxed">
          <p>
            Field findings compiled by Team DOY revealed that SorsU Bulan students frequently struggle to find food that is simultaneously affordable, filling, and safe for their dietary restrictions.
          </p>
          <p>
            Due to the lack of clear ingredient lists and allergen declarations in campus canteens and carinderias, students with allergies, lactose intolerance, halal requirements, or plant-based diets often resort to skipping meals or spending scarce daily allowance on food without confidence that it meets their health needs.
          </p>
        </div>
      </section>

      {/* Directory Purpose & MVP Scope */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-stone-900">
          <HeartHandshake className="w-5 h-5 text-teal-600" />
          <h2 className="text-xl font-bold">2. Purpose & Strict MVP Scope</h2>
        </div>
        <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-2xs text-xs sm:text-sm text-stone-700 space-y-3 leading-relaxed">
          <p>
            Campus Meal Guide is a <strong>verified meal directory</strong>, designed to be fast, mobile-friendly, and accessible without requiring students to register or log in.
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-stone-600">
            <li>Zero student account creation needed to view meals or report choices.</li>
            <li>Direct filtering by certified dietary classifications and maximum Philippine Peso (₱) budget.</li>
            <li>Anonymous "I Chose This" action to track actual student dietary interest.</li>
            <li>Free student issue reporting for any discovered ingredient or price change.</li>
          </ul>
        </div>
      </section>

      {/* Verification Methodology */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-stone-900">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          <h2 className="text-xl font-bold">3. How Meal Information is Collected & Verified</h2>
        </div>
        <div className="bg-stone-50 rounded-2xl p-6 border border-stone-200/80 text-xs sm:text-sm text-stone-700 space-y-3 leading-relaxed">
          <p>
            Food information is never scraped or blindly copied. Authorized student verifiers visit vendors at the Bulan Campus Main Canteen, CICT Kiosk, West Gate Alley, and Student Center.
          </p>
          <p>
            Verifiers conduct direct interviews with cook personnel, inspecting raw ingredients, seasonings, and cooking oil practices. Listings must fulfill strict verification prerequisites before receiving the green VERIFIED badge:
          </p>
          <ol className="list-decimal pl-5 space-y-1 text-stone-600">
            <li>Vendor identity and location confirmation.</li>
            <li>Complete transparent ingredient inventory.</li>
            <li>Explicit allergen audit (peanuts, eggs, dairy, soy, wheat, shellfish).</li>
            <li>Verification notes and timestamp signed by an authorized verifier identity.</li>
          </ol>
        </div>
      </section>

      {/* What the Verification Badge Means (and doesn't mean) */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-stone-900">
          <AlertTriangle className="w-5 h-5 text-amber-600" />
          <h2 className="text-xl font-bold">4. Meaning of the Verification Badge & Medical Disclaimer</h2>
        </div>
        <div className="p-6 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs sm:text-sm text-amber-950 space-y-3 leading-relaxed">
          <p className="font-semibold text-amber-900">
            What the VERIFIED badge represents:
          </p>
          <p>
            The badge confirms that an authorized team verifier personally audited the recipe, ingredients, and preparation practices on campus at the date indicated on the card.
          </p>
          <p className="font-semibold text-amber-900 pt-2 border-t border-amber-200/80">
            Important Medical and Kitchen Cross-Contact Disclaimer:
          </p>
          <p>
            The Campus Meal Guide is an educational student directory, <strong>not a medical or clinical certification authority</strong>. Verification confirms vendor declarations at the audit time, but cannot guarantee against accidental cross-contact in busy shared kitchen spaces, nor can it guarantee against subsequent unannounced recipe modifications by stall staff.
          </p>
          <p>
            Students with severe or life-threatening anaphylactic food allergies must always communicate directly with stall servers prior to consuming any meal.
          </p>
        </div>
      </section>

      {/* How Students Can Report Inaccuracies */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-stone-900">
          <Flag className="w-5 h-5 text-rose-600" />
          <h2 className="text-xl font-bold">5. Student Reporting & Flagging Policy</h2>
        </div>
        <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-2xs text-xs sm:text-sm text-stone-700 space-y-3 leading-relaxed">
          <p>
            If a stall changes a recipe, introduces a non-declared allergen topping, or adjusts their pricing, any student can tap the <strong>Report</strong> button on that meal.
          </p>
          <p>
            Reports generate a tracked reference code (e.g. <code>RPT-2026-XXXX</code>). When a report indicates an unlisted allergen or dietary safety violation, verifiers review the case and apply the <strong>FLAGGED</strong> status, immediately removing the listing from the public directory until on-site re-inspection is completed.
          </p>
        </div>
      </section>

      {/* Team DOY & SSU Bulan Acknowledgement */}
      <section className="pt-6 border-t border-stone-200 text-center sm:text-left text-xs text-stone-500 space-y-1">
        <p className="flex items-center justify-center sm:justify-start gap-1.5 font-semibold text-stone-700">
          <Users className="w-4 h-4 text-emerald-600" />
          <span>Compiled Validation Report — Team DOY</span>
        </p>
        <p>
          College of Information and Communications Technology, Sorsogon State University Bulan Campus.
        </p>
      </section>
    </div>
  );
};
