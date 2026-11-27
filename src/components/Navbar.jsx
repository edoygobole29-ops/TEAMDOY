import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, LogOut } from 'lucide-react';

export const Navbar = ({
  currentTab,
  setCurrentTab,
  isAdminLoggedIn,
  adminEmail,
  onOpenAdminLogin,
  onLogout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200/90">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 sm:gap-8 h-16">
            {/* Zone 1: Brand Wordmark */}
            <button
              type="button"
              onClick={() => setCurrentTab('home')}
              className="flex items-center gap-3 text-left cursor-pointer group shrink-0 min-h-[44px]"
            >
              <div className="w-10 h-10 rounded-xl bg-[#047857] text-white flex items-center justify-center font-extrabold text-sm tracking-tight shadow-2xs group-hover:bg-[#065F46] transition">
                CMG
              </div>
              <span className="font-extrabold text-base sm:text-lg text-stone-900 tracking-tight whitespace-nowrap">
                Campus Meal Guide
              </span>
            </button>

            {/* Zone 2: Desktop Navigation Links */}
            <nav
              aria-label="Primary Navigation"
              className="hidden sm:flex items-center gap-2"
            >
              <button
                type="button"
                onClick={() => setCurrentTab('home')}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                  currentTab === 'home'
                    ? 'bg-emerald-50 text-[#065F46] underline decoration-2 underline-offset-4'
                    : 'text-stone-700 hover:text-stone-900 hover:bg-stone-100/80'
                }`}
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => setCurrentTab('browse')}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                  currentTab === 'browse'
                    ? 'bg-emerald-50 text-[#065F46] underline decoration-2 underline-offset-4'
                    : 'text-stone-700 hover:text-stone-900 hover:bg-stone-100/80'
                }`}
              >
                Browse Meals
              </button>
              <button
                type="button"
                onClick={() => setCurrentTab('about')}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                  currentTab === 'about'
                    ? 'bg-emerald-50 text-[#065F46] underline decoration-2 underline-offset-4'
                    : 'text-stone-700 hover:text-stone-900 hover:bg-stone-100/80'
                }`}
              >
                About
              </button>

              {isAdminLoggedIn && (
                <button
                  type="button"
                  onClick={() => setCurrentTab('admin')}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                    currentTab === 'admin'
                      ? 'bg-[#D1FAE5] text-[#064E3B] underline decoration-2 underline-offset-4'
                      : 'text-stone-700 hover:text-stone-900 hover:bg-stone-100/80'
                  }`}
                >
                  Admin Portal
                </button>
              )}
            </nav>

            {/* Zone 3: Single Primary Action / Verifier Menu */}
            <div className="flex items-center gap-2 shrink-0 relative" ref={menuRef}>
              {isAdminLoggedIn ? (
                <>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    className="min-h-[44px] flex items-center gap-2 pl-2.5 pr-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-300 cursor-pointer hover:bg-emerald-100 transition"
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                  >
                    <div className="w-7 h-7 rounded-lg bg-[#047857] text-white flex items-center justify-center text-xs font-bold">
                      V
                    </div>
                    <span className="text-sm font-semibold text-emerald-950 whitespace-nowrap">
                      Verifier
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#065F46] transition-transform ${
                        menuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-2 w-64 rounded-2xl bg-white border border-stone-200 shadow-lg py-2 z-50"
                    >
                      <div className="px-4 py-2.5 border-b border-stone-100">
                        <div className="text-xs font-bold uppercase tracking-wider text-[#065F46]">
                          Authorized Verifier
                        </div>
                        <div className="text-sm font-semibold text-stone-900 mt-0.5 break-all">
                          {adminEmail || 'adminverifier@sorsu.com'}
                        </div>
                      </div>

                      <div className="p-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            if (onLogout) onLogout();
                          }}
                          className="w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-[#B91C1C] hover:bg-rose-50 transition text-left"
                        >
                          <LogOut className="w-4 h-4 text-[#B91C1C]" />
                          <span>Log out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAdminLogin}
                  className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-sm font-semibold text-white shadow-2xs transition whitespace-nowrap"
                >
                  Verifier Sign In
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (44px+ thumb targets) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200 px-2 py-1"
      >
        <div className={`grid ${isAdminLoggedIn ? 'grid-cols-4' : 'grid-cols-3'} gap-1`}>
          <button
            type="button"
            onClick={() => setCurrentTab('home')}
            className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl text-xs font-bold transition ${
              currentTab === 'home'
                ? 'bg-emerald-50 text-[#065F46]'
                : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentTab('browse')}
            className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl text-xs font-bold transition ${
              currentTab === 'browse'
                ? 'bg-emerald-50 text-[#065F46]'
                : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            <span>Browse</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentTab('about')}
            className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl text-xs font-bold transition ${
              currentTab === 'about'
                ? 'bg-emerald-50 text-[#065F46]'
                : 'text-stone-700 hover:bg-stone-100'
            }`}
          >
            <span>About</span>
          </button>
          {isAdminLoggedIn && (
            <button
              type="button"
              onClick={() => setCurrentTab('admin')}
              className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl text-xs font-bold transition ${
                currentTab === 'admin'
                  ? 'bg-[#D1FAE5] text-[#064E3B]'
                  : 'text-stone-700 hover:bg-stone-100'
              }`}
            >
              <span>Admin</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
};
