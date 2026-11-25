import React from 'react';
import { RefreshCw, Menu, PanelLeftOpen } from 'lucide-react';
import { TeamDeaTab } from '../types';

interface HeaderProps {
  activeTab: TeamDeaTab;
  crmSource: 'live' | 'snapshot';
  isSyncing: boolean;
  onSyncLive: () => void;
  onOpenMobileMenu: () => void;
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
}

const TAB_TITLES: Record<TeamDeaTab, { title: string; subtitle: string }> = {
  'live-chats': {
    title: 'Live Chats & Inbox (WA Business Tri)',
    subtitle: 'Balas chat & broadcast langsung dari nomor WA Business Tri tanpa pegang HP',
  },
  'broadcast-center': {
    title: 'Broadcast Center',
    subtitle: 'Segmentasi target 252K customer, template copywriting & batching WA aman',
  },
  'master-database': {
    title: 'Customer Profiling',
    subtitle: 'Database profil customer unik lintas Shopee, TikTok, Tokopedia, Lazada & WA Commerce',
  },
  'crm-cs': {
    title: 'WA Commerce (CRM CS)',
    subtitle: 'Monitoring omzet, konversi, dan komisi tim CS Team Dea',
  },
  'customer-happiness': {
    title: 'Customer Happiness (WA)',
    subtitle: 'Analisis funnel leads, paid conversion, dan evaluasi loss sales',
  },
};

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  crmSource,
  isSyncing,
  onSyncLive,
  onOpenMobileMenu,
  sidebarCollapsed,
  onExpandSidebar,
}) => {
  const meta = TAB_TITLES[activeTab] || TAB_TITLES['live-chats'];

  return (
    <header className="h-14 bg-white/95 border-b border-slate-200/80 sticky top-0 z-20 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
      {/* Left: Mobile drawer trigger / Desktop expand button + Active Module Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="md:hidden p-2 -ml-1 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
        >
          <Menu className="w-5 h-5" />
        </button>

        {sidebarCollapsed && (
          <button
            type="button"
            onClick={onExpandSidebar}
            title="Buka sidebar"
            className="hidden md:inline-flex p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-[#127a60] transition"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        )}

        <div className="min-w-0">
          <h1 className="font-bold text-sm text-slate-900 tracking-tight truncate">
            {meta.title}
          </h1>
          <p className="hidden sm:block text-2xs text-slate-500 truncate">{meta.subtitle}</p>
        </div>
      </div>

      {/* Right: Global Sync Action */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onSyncLive}
          disabled={isSyncing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 text-xs font-semibold transition shadow-2xs disabled:opacity-60"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#127a60] ${isSyncing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">
            {isSyncing
              ? 'Menyinkronkan...'
              : crmSource === 'live'
              ? 'WACOMMERCE Live'
              : 'Sync Live API'}
          </span>
        </button>
      </div>
    </header>
  );
};
