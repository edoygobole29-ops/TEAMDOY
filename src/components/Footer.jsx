import React from 'react';
import { ShieldCheck, MapPin, AlertTriangle } from 'lucide-react';

export const Footer = ({ onNavigate, isAdminLoggedIn, onOpenAdminLogin }) => {
  return (
    <footer className="bg-stone-900 text-stone-300 pt-12 pb-8 border-t border-stone-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          {/* Col 1: Project Identity */}
          <div className="md:col-span-2">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500 text-stone-950 flex items-center justify-center font-bold">
                CMG
              </div>
              <span className="text-white font-bold text-lg tracking-tight">
                Campus Meal Guide
              </span>
            </div>
            <p className="text-sm text-stone-400 mb-4 max-w-md leading-relaxed">
              A student-focused verified food directory developed for Sorsogon State
              University — Bulan Campus. Helping students discover affordable,
              nutritious meals suited to their dietary restrictions and allergies.
            </p>
            <div className="flex items-center gap-2 text-xs text-stone-400">
              <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>College of Information and Communications Technology, Bulan Campus, Sorsogon, Philippines</span>
            </div>
          </div>

          {/* Col 2: Directory Links */}
          <div>
            <h4 className="text-xs font-semibold text-stone-100 uppercase tracking-wider mb-3">
              Student Directory
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <button
                  onClick={() => onNavigate('home')}
                  className="hover:text-emerald-400 transition"
                >
                  Home Overview
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('browse')}
                  className="hover:text-emerald-400 transition"
                >
                  Browse Verified Meals
                </button>
              </li>
              <li>
                <button
                  onClick={() => onNavigate('about')}
                  className="hover:text-emerald-400 transition"
                >
                  Verification Methodology
                </button>
              </li>
              {isAdminLoggedIn ? (
                <li>
                  <button
                    onClick={() => onNavigate('admin')}
                    className="hover:text-emerald-400 transition"
                  >
                    Administrator Portal
                  </button>
                </li>
              ) : (
                <li>
                  <button
                    onClick={() => onOpenAdminLogin && onOpenAdminLogin()}
                    className="hover:text-emerald-400 transition text-stone-500"
                  >
                    Verifier Sign In
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Col 3: Verification Standard */}
          <div>
            <h4 className="text-xs font-semibold text-stone-100 uppercase tracking-wider mb-3">
              Trust & Safety
            </h4>
            <div className="p-3 rounded-xl bg-stone-800/80 border border-stone-700/60 text-xs text-stone-300 space-y-2">
              <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <ShieldCheck className="w-4 h-4" />
                <span>Verified Status Standard</span>
              </div>
              <p className="leading-relaxed text-stone-400">
                Listings are verified in-person with campus food vendors. Only verified meals appear in the public directory.
              </p>
            </div>
          </div>
        </div>

        {/* Medical & Cross-contact Disclaimer (Mandatory per PDF page 6 & 14) */}
        <div className="pt-6 border-t border-stone-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-400">
          <div className="flex items-start gap-2 max-w-2xl">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-normal">
              <strong>Notice:</strong> Verification confirms that authorized team members checked vendor ingredients at the time of review. It does not guarantee the absolute absence of accidental cross-contact or unannounced recipe changes. If you have severe medical allergies, always reconfirm directly with the stall attendant.
            </p>
          </div>
          <div className="text-stone-400 shrink-0">
            © 2026 Team DOY • SSU Bulan Campus
          </div>
        </div>
      </div>
    </footer>
  );
};
