import React from 'react';

export const Navbar = ({
  currentTab,
  setCurrentTab,
  isAdminLoggedIn,
  adminEmail,
  onOpenAdminLogin,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200/90">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 h-16">
          {/* Logo & Campus Identity */}
          <button
            type="button"
            onClick={() => setCurrentTab('home')}
            className="flex items-center gap-3 text-left cursor-pointer group shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-[#059669] text-white flex items-center justify-center font-extrabold text-xs tracking-tight shadow-2xs group-hover:bg-[#047857] transition">
              CMG
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-[15px] text-stone-900 tracking-tight whitespace-nowrap">
                  Campus Meal Guide
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 whitespace-nowrap">
                  SSU Bulan
                </span>
              </div>
              <p className="text-[11px] text-stone-500 hidden md:block whitespace-nowrap">
                Sorsogon State University • College of ICT
              </p>
            </div>
          </button>

          {/* Navigation Links */}
          <nav className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setCurrentTab('home')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                currentTab === 'home'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100/70'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => setCurrentTab('browse')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                currentTab === 'browse'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100/70'
              }`}
            >
              Browse Meals
            </button>
            <button
              type="button"
              onClick={() => setCurrentTab('about')}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                currentTab === 'about'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100/70'
              }`}
            >
              About
            </button>

            {isAdminLoggedIn && (
              <button
                type="button"
                onClick={() => setCurrentTab('admin')}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                  currentTab === 'admin'
                    ? 'bg-[#A7F3D0] text-[#064E3B]'
                    : 'text-stone-700 hover:text-stone-900 hover:bg-stone-100/70'
                }`}
              >
                Admin Portal
              </button>
            )}
          </nav>

          {/* User state / Auth shortcut */}
          <div className="flex items-center gap-2 shrink-0">
            {isAdminLoggedIn ? (
              <button
                type="button"
                onClick={() => setCurrentTab('admin')}
                className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 cursor-pointer hover:bg-emerald-100 transition"
                title={`Signed in as ${adminEmail}`}
              >
                <div className="w-6 h-6 rounded-full bg-[#059669] text-white flex items-center justify-center text-xs font-bold">
                  {adminEmail ? adminEmail[0].toUpperCase() : 'V'}
                </div>
                <span className="text-xs font-semibold text-emerald-900 whitespace-nowrap">
                  Verifier
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className="inline-flex items-center px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-800 hover:bg-stone-50 shadow-2xs transition whitespace-nowrap"
              >
                Verifier Sign In
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
