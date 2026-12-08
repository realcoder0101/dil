import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { getT } from '../i18n/translations';
import { AppLanguage, TabId } from '../types';

interface HeaderProps {
  lang: AppLanguage;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
}) => {
  const t = getT(lang);

  const navItems: { id: TabId; label: string }[] = [
    { id: 'home', label: t.nav.home },
    { id: 'vocabulary', label: t.nav.vocabulary },
    { id: 'grammar', label: t.nav.grammar },
    { id: 'listening', label: t.nav.listening },
    { id: 'speaking', label: t.nav.speaking },
    { id: 'reader', label: t.nav.reader },
    { id: 'writing', label: t.nav.writing },
    { id: 'games', label: t.nav.games },
    { id: 'exams', label: t.nav.exams },
    { id: 'tasks', label: t.nav.tasks },
    { id: 'stats', label: t.nav.stats },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-[#F7F8FA]/95 backdrop-blur-sm dark:border-slate-800/90 dark:bg-[#0B0F17]/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3 py-2.5 sm:gap-5 sm:px-6 sm:py-3">
        {/* Zone 1: Single-element wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-md"
        >
          Dilçi
        </button>

        {/* Zone 2: Scrollable single-line navigation links */}
        <nav
          aria-label={t.nav.mainNavAria}
          className="hidden md:flex items-center gap-3.5 lg:gap-4 text-[13px] font-medium overflow-x-auto no-scrollbar max-w-full"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-sm border-b-2 ${
                  active
                    ? 'border-emerald-600 text-emerald-600 dark:border-emerald-400 dark:text-emerald-400 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action — Theme toggle */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t.nav.toLightAria : t.nav.toDarkAria}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100 dark:hover:bg-[#1A2232] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>{t.nav.lightTheme}</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-700" />
                <span>{t.nav.darkTheme}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav
        aria-label={t.nav.mobileNavAria}
        className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-slate-200 px-3 py-1.5 dark:border-slate-800/80"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`min-h-[40px] px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 font-semibold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
