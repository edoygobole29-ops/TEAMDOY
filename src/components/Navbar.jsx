import React from 'react';
import { Utensils, Compass, Info, ShieldCheck, User } from 'lucide-react';

export const Navbar = ({
  currentTab,
  setCurrentTab,
  isAdminLoggedIn,
  adminEmail,
  onOpenAdminLogin,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Campus Identity */}
          <div
            onClick={() => setCurrentTab('home')}
            className="flex items-center gap-3 cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm group-hover:bg-emerald-700 transition">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg text-stone-900 tracking-tight">
                  Campus Meal Guide
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                  SSU Bulan
                </span>
              </div>
              <p className="text-xs text-stone-500 hidden md:block">
                Sorsogon State University • College of ICT
              </p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="flex items-center gap-1 sm:gap-2">
            <button
              onClick={() => setCurrentTab('home')}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                currentTab === 'home'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
              }`}
            >
              Home
            </button>
            <button
              onClick={() => setCurrentTab('browse')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                currentTab === 'browse'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
              }`}
            >
              <Compass className="w-4 h-4" />
              <span>Browse Meals</span>
            </button>
            <button
              onClick={() => setCurrentTab('about')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                currentTab === 'about'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
              }`}
            >
              <Info className="w-4 h-4" />
              <span>About</span>
            </button>

            {/* Admin Portal Tab - Only visible when an authorized verifier/admin is logged in */}
            {isAdminLoggedIn && (
              <button
                onClick={() => setCurrentTab('admin')}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
                  currentTab === 'admin'
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span className="hidden sm:inline">Admin Portal</span>
              </button>
            )}
          </nav>

          {/* User state / Auth shortcut */}
          <div className="flex items-center gap-2">
            {isAdminLoggedIn ? (
              <div
                onClick={() => setCurrentTab('admin')}
                className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 cursor-pointer hover:bg-emerald-100 transition"
                title={`Signed in as ${adminEmail}`}
              >
                <div className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-semibold">
                  {adminEmail ? adminEmail[0].toUpperCase() : 'A'}
                </div>
                <span className="text-xs font-medium text-emerald-900 max-w-[100px] truncate">
                  Verifier
                </span>
              </div>
            ) : (
              <button
                onClick={onOpenAdminLogin}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50 transition"
              >
                <User className="w-3.5 h-3.5 text-stone-500" />
                <span>Verifier Sign In</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
