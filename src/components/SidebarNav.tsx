import React from 'react';
import { TeamDeaTab } from '../types';
import {
  LayoutDashboard,
  Database,
  MessageSquare,
  Send,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';

interface SidebarNavProps {
  activeTab: TeamDeaTab;
  onTabChange: (tab: TeamDeaTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  crmCsCount: number;
  campaignCount: number;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  crmCsCount,
  campaignCount,
}) => {
  const navItems: {
    id: TeamDeaTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeTone?: 'emerald' | 'amber' | 'slate';
    section: 'utama' | 'operasional' | 'tim';
  }[] = [
    {
      id: 'customer-happiness',
      label: 'Overview',
      shortLabel: 'Overview',
      icon: LayoutDashboard,
      badge: `${campaignCount} Camp`,
      badgeTone: 'emerald',
      section: 'utama',
    },
    {
      id: 'master-database',
      label: 'CDP (Customer Data Platform)',
      shortLabel: 'CDP',
      icon: Database,
      badge: '349K',
      badgeTone: 'slate',
      section: 'utama',
    },
    {
      id: 'live-chats',
      label: 'Live Chats (WA Tri)',
      shortLabel: 'WA Tri',
      icon: MessageSquare,
      badge: 'WAHA',
      badgeTone: 'emerald',
      section: 'operasional',
    },
    {
      id: 'broadcast-center',
      label: 'Broadcast Center',
      shortLabel: 'Broadcast',
      icon: Send,
      badge: 'Studio',
      badgeTone: 'amber',
      section: 'operasional',
    },
    {
      id: 'crm-cs',
      label: 'WA Commerce (CRM CS)',
      shortLabel: 'CRM CS',
      icon: Users,
      badge: `${crmCsCount} CS`,
      badgeTone: 'slate',
      section: 'tim',
    },
  ];

  const handleSelect = (tab: TeamDeaTab) => {
    onTabChange(tab);
    onCloseMobile();
  };

  const renderSection = (sectionKey: 'utama' | 'operasional' | 'tim', title: string) => {
    const items = navItems.filter((i) => i.section === sectionKey);
    return (
      <div className="space-y-1">
        {!collapsed && (
          <div className="px-3 pt-2 pb-1 text-3xs font-bold uppercase tracking-wider text-slate-400">
            {title}
          </div>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const badgeClass =
            isActive
              ? 'bg-[#127a60] text-white'
              : item.badgeTone === 'emerald'
              ? 'bg-emerald-50 text-[#127a60] border border-emerald-200/80'
              : item.badgeTone === 'amber'
              ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
              : 'bg-slate-100 text-slate-600';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={collapsed ? item.label : undefined}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 rounded-xl transition-all text-left group relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#127a60] focus-visible:ring-offset-1 ${
                collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5'
              } ${
                isActive
                  ? 'bg-[#127a60] text-white font-semibold shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900 font-medium'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 transition-colors ${
                  isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'
                }`}
                aria-hidden="true"
              />
              {!collapsed && (
                <>
                  <span className="text-xs truncate flex-1">{item.label}</span>
                  {item.badge && (
                    <span
                      className={`text-3xs px-1.5 py-0.5 rounded-md font-mono font-bold shrink-0 ${
                        isActive ? 'bg-white/20 text-white' : badgeClass
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </>
              )}
              {collapsed && isActive && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-white" />
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const sidebarContent = (isMobileDrawer = false) => {
    const isCompact = !isMobileDrawer && collapsed;
    return (
      <div className="flex flex-col h-full bg-white border-r border-slate-200/80 select-none">
        {/* Top Brand + Toggle */}
        <div
          className={`h-14 border-b border-slate-200/70 flex items-center shrink-0 ${
            isCompact ? 'justify-center px-2' : 'justify-between px-3.5'
          }`}
        >
          {!isCompact && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#127a60] to-[#0D5C48] text-white flex items-center justify-center font-bold text-xs shadow-2xs shrink-0">
                TD
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-xs tracking-tight text-slate-900 truncate">
                    SCENTPLUS
                  </span>
                  <span className="text-3xs px-1.5 py-0.5 rounded-md bg-emerald-50 text-[#127a60] font-semibold border border-emerald-200/80 shrink-0">
                    Team Dea
                  </span>
                </div>
                <p className="text-3xs text-slate-400 truncate">CRM &amp; Broadcast Suite</p>
              </div>
            </div>
          )}

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Tutup menu"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Buka sidebar' : 'Tutup sidebar'}
              title={collapsed ? 'Buka sidebar' : 'Perkecil sidebar'}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition shrink-0"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4 text-[#127a60]" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Sidebar Navigasi Team Dea"
          className="flex-1 overflow-y-auto p-2.5 space-y-4"
        >
          {renderSection('utama', 'Utama')}
          {renderSection('operasional', 'Operasional')}
          {renderSection('tim', 'Performa Tim CS')}
        </nav>

        {/* Bottom Footer */}
        {!isCompact && (
          <div className="p-3 border-t border-slate-100 bg-slate-50/60 shrink-0">
            <div className="text-3xs font-semibold text-slate-700">PIC Team Dea</div>
            <div className="text-3xs text-slate-400 mt-0.5">
              Dea, Tri, Ibel, Helsi &amp; Tim CS
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Collapsible Sidebar */}
      <aside
        className={`hidden md:block shrink-0 sticky top-0 h-screen z-30 transition-[width] duration-200 ease-in-out ${
          collapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
