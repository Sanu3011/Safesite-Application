import { HardHat, Menu, ScanEye, X } from 'lucide-react';
import { useState } from 'react';
import type { PageKey } from '../types/safety';

interface NavbarProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
}

const NAV_ITEMS: { key: PageKey; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'detection', label: 'PPE Detection' },
  { key: 'results', label: 'Results' },
  { key: 'about', label: 'About' },
];

export function Navbar({ activePage, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (page: PageKey) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] rounded-md"
        >
          <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-[#0B1E3B] group-hover:bg-[#1D4ED8] text-white transition-colors duration-150 shrink-0">
            <HardHat className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="text-lg font-bold tracking-tight text-[#0B1E3B] whitespace-nowrap">
            SafeSite AI
          </span>
        </button>

        {/* Zone 2: Interactive navigation links */}
        <nav
          className="hidden md:flex items-center gap-2"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                className={`relative px-3.5 py-2 rounded-lg text-sm font-medium transition-all duration-150 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#1D4ED8] bg-blue-50 font-semibold'
                    : 'text-slate-600 hover:text-[#0B1E3B] hover:bg-slate-100'
                }`}
              >
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Detect PPE action + mobile toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('detection')}
            className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#0B1E3B] text-white text-sm font-semibold shadow-sm transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            <ScanEye className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Detect PPE</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden p-2 text-slate-700 hover:bg-blue-50 hover:text-[#1D4ED8] rounded-lg transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#0B1E3B] text-white font-semibold'
                    : 'text-slate-700 hover:bg-blue-50 hover:text-[#1D4ED8]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="pt-2 border-t border-slate-100 sm:hidden">
            <button
              type="button"
              onClick={() => handleSelect('detection')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors"
            >
              <ScanEye className="w-4 h-4" aria-hidden="true" />
              <span>Detect PPE</span>
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}
