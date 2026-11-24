import React from 'react';
import { TeamDeaTab } from '../types';
import { HeartHandshake, Users, Sparkles, Database } from 'lucide-react';

interface NavigationTabsProps {
  activeTab: TeamDeaTab;
  onTabChange: (tab: TeamDeaTab) => void;
  crmCsCount: number;
  campaignCount: number;
}

export const NavigationTabs: React.FC<NavigationTabsProps> = ({
  activeTab,
  onTabChange,
  crmCsCount,
  campaignCount,
}) => {
  const tabs = [
    {
      id: 'customer-profiling' as TeamDeaTab,
      label: 'E-Commerce (TikTok Profiling)',
      icon: Sparkles,
      activeIconColor: 'text-violet-600',
    },
    {
      id: 'master-database' as TeamDeaTab,
      label: 'Master Database (252K)',
      icon: Database,
      badge: '2024–25',
      activeIconColor: 'text-[#127a60]',
    },
    {
      id: 'crm-cs' as TeamDeaTab,
      label: 'WA Commerce (CRM CS)',
      icon: Users,
      badge: `${crmCsCount} CS`,
      activeIconColor: 'text-amber-600',
    },
    {
      id: 'customer-happiness' as TeamDeaTab,
      label: 'Customer Happiness (WA)',
      icon: HeartHandshake,
      badge: `${campaignCount} Camp`,
      activeIconColor: 'text-[#127a60]',
    },
  ];


  return (
    <nav
      aria-label="Navigasi Modul Team Dea"
      className="bg-white border-b border-slate-200/70 py-2 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div
          role="tablist"
          className="inline-flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/70 overflow-x-auto max-w-full no-scrollbar"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-semibold text-xs whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 border border-transparent'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? tab.activeIconColor : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`text-3xs px-1.5 py-0.5 rounded-full font-mono font-bold ${
                      isActive
                        ? 'bg-[#127a60] text-white'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <span className="hidden md:inline-block text-2xs text-slate-400 font-medium">
          PIC: Dea, Tri, Ibel, Helsi &amp; Tim CS
        </span>
      </div>
    </nav>
  );
};
