import React from 'react';

export const Footer = ({ onNavigate, isAdminLoggedIn, onOpenAdminLogin }) => {
  return (
    <footer className="bg-[#1A1B19] text-stone-200 pt-12 pb-24 sm:pb-8 border-t border-stone-800 mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Col 1: Project Identity */}
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-9 h-9 rounded-lg bg-[#047857] text-white flex items-center justify-center font-extrabold text-xs tracking-tight">
                CMG
              </div>
              <span className="text-white font-bold text-lg tracking-tight">
                Campus Meal Guide
              </span>
            </div>
            <p className="text-base text-stone-300 mb-3 max-w-md leading-relaxed">
              A student-focused verified food directory developed for Sorsogon State
              University — Bulan Campus. Helping students discover affordable,
              nutritious meals suited to their dietary restrictions and allergies.
            </p>
            <p className="text-sm text-stone-300">
              College of Information and Communications Technology, Bulan Campus, Sorsogon
            </p>
          </div>

          {/* Col 2: Directory Links */}
          <div>
            <h4 className="text-xs font-bold text-stone-200 uppercase tracking-wider mb-3">
              Student Directory
            </h4>
            <ul className="space-y-1 text-base text-stone-200">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="min-h-[44px] inline-flex items-center hover:text-emerald-300 transition text-left"
                >
                  Home Overview
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('browse')}
                  className="min-h-[44px] inline-flex items-center hover:text-emerald-300 transition text-left"
                >
                  Browse Verified Meals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="min-h-[44px] inline-flex items-center hover:text-emerald-300 transition text-left"
                >
                  Verification Methodology
                </button>
              </li>
              {isAdminLoggedIn ? (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="min-h-[44px] inline-flex items-center hover:text-emerald-300 transition text-left"
                  >
                    Administrator Portal
                  </button>
                </li>
              ) : (
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenAdminLogin && onOpenAdminLogin()}
                    className="min-h-[44px] inline-flex items-center hover:text-emerald-300 transition text-stone-300 text-left"
                  >
                    Verifier Sign In
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Col 3: Trust & Safety */}
          <div>
            <h4 className="text-xs font-bold text-stone-200 uppercase tracking-wider mb-3">
              Trust &amp; Safety
            </h4>
            <div className="p-4 rounded-xl bg-stone-900 border border-stone-700 text-sm text-stone-200 space-y-1.5">
              <div className="text-emerald-300 font-bold">
                Verified Status Standard
              </div>
              <p className="leading-relaxed text-stone-300 text-sm">
                Listings are verified in-person with campus food vendors. Only verified meals appear in the public directory.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Disclaimer & Copyright */}
        <div className="pt-6 border-t border-stone-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-stone-300">
          <p className="leading-normal max-w-2xl">
            Notice: Verification confirms that authorized team members checked vendor ingredients at the time of review. It does not guarantee absolute absence of cross-contact.
          </p>
          <div className="text-stone-300 shrink-0">
            © 2026 Team DOY · SSU Bulan Campus
          </div>
        </div>
      </div>
    </footer>
  );
};
