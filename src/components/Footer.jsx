import React from 'react';

export const Footer = ({ onNavigate, isAdminLoggedIn, onOpenAdminLogin }) => {
  return (
    <footer className="bg-[#1A1B19] text-stone-300 pt-12 pb-8 border-t border-stone-800 mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Col 1: Project Identity */}
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-8 h-8 rounded-lg bg-[#059669] text-white flex items-center justify-center font-extrabold text-xs tracking-tight">
                CMG
              </div>
              <span className="text-white font-bold text-base tracking-tight">
                Campus Meal Guide
              </span>
            </div>
            <p className="text-xs sm:text-sm text-stone-400 mb-3 max-w-md leading-relaxed">
              A student-focused verified food directory developed for Sorsogon State
              University — Bulan Campus. Helping students discover affordable,
              nutritious meals suited to their dietary restrictions and allergies.
            </p>
            <p className="text-xs text-stone-400">
              College of Information and Communications Technology, Bulan Campus, Sorsogon
            </p>
          </div>

          {/* Col 2: Directory Links */}
          <div>
            <h4 className="text-[11px] font-bold text-stone-200 uppercase tracking-wider mb-3">
              Student Directory
            </h4>
            <ul className="space-y-2 text-xs sm:text-sm text-stone-300">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="hover:text-emerald-400 transition"
                >
                  Home Overview
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('browse')}
                  className="hover:text-emerald-400 transition"
                >
                  Browse Verified Meals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('about')}
                  className="hover:text-emerald-400 transition"
                >
                  Verification Methodology
                </button>
              </li>
              {isAdminLoggedIn ? (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="hover:text-emerald-400 transition"
                  >
                    Administrator Portal
                  </button>
                </li>
              ) : (
                <li>
                  <button
                    type="button"
                    onClick={() => onOpenAdminLogin && onOpenAdminLogin()}
                    className="hover:text-emerald-400 transition text-stone-400"
                  >
                    Verifier Sign In
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Col 3: Trust & Safety */}
          <div>
            <h4 className="text-[11px] font-bold text-stone-200 uppercase tracking-wider mb-3">
              Trust & Safety
            </h4>
            <div className="p-4 rounded-xl bg-stone-900/90 border border-stone-800 text-xs text-stone-300 space-y-1.5">
              <div className="text-emerald-400 font-semibold">
                Verified Status Standard
              </div>
              <p className="leading-relaxed text-stone-400 text-[11px]">
                Listings are verified in-person with campus food vendors. Only verified meals appear in the public directory.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Disclaimer & Copyright */}
        <div className="pt-6 border-t border-stone-800/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[11px] text-stone-400">
          <p className="leading-normal max-w-2xl">
            Notice: Verification confirms that authorized team members checked vendor ingredients at the time of review. It does not guarantee absolute absence of cross-contact.
          </p>
          <div className="text-stone-400 shrink-0">
            © 2026 Team DOY • SSU Bulan Campus
          </div>
        </div>
      </div>
    </footer>
  );
};
