import React, { useEffect, useMemo, useState } from 'react';
import { TeamDeaTab, LiveChatIntent } from './types';
import {
  mockCustomerHappinessSummary,
  mockCrmSummary,
} from './data/mockData';
import {
  fetchWacommerceOrders,
  computeCrmSummary,
  WacommerceOrderRecord,
  DailyChatSummary,
} from './services/crmDataSource';
import { SidebarNav } from './components/SidebarNav';
import { Header } from './components/Header';
import { LiveChatsModule } from './components/LiveChatsModule';
import { BroadcastStudioModule } from './components/BroadcastStudioModule';
import { MasterDatabaseModule } from './components/MasterDatabaseModule';
import {
  CdpIntelligenceModule,
  ProfilingFilterPreset,
} from './components/CdpIntelligenceModule';
import { CrmModule } from './components/CrmModule';
import { CustomerHappinessModule } from './components/CustomerHappinessModule';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TeamDeaTab>('live-chats');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [liveChatIntent, setLiveChatIntent] = useState<LiveChatIntent | null>(null);
  const [profilingPreset, setProfilingPreset] = useState<ProfilingFilterPreset | null>(null);

  const handleOpenInLiveChat = (intent: LiveChatIntent) => {
    setLiveChatIntent(intent);
    setActiveTab('live-chats');
  };

  const handleNavigateToProfiling = (preset: ProfilingFilterPreset) => {
    setProfilingPreset(preset);
    setActiveTab('master-database');
  };

  // CRM Live Data (WACOMMERCE REST API)
  const [crmOrders, setCrmOrders] = useState<WacommerceOrderRecord[]>([]);
  const [crmChatsByDate, setCrmChatsByDate] = useState<
    Record<string, DailyChatSummary> | undefined
  >(undefined);
  const [crmMonth, setCrmMonth] = useState<string>('2026-09');
  const [crmSource, setCrmSource] = useState<'live' | 'snapshot'>('snapshot');
  const [crmSyncedAt, setCrmSyncedAt] = useState<string>('');
  const [isCrmSyncing, setIsCrmSyncing] = useState<boolean>(false);

  const loadCrmData = async (forceLive = false) => {
    setIsCrmSyncing(true);
    try {
      const res = await fetchWacommerceOrders(forceLive);
      setCrmOrders(res.orders);
      setCrmChatsByDate(res.chatsByDate);
      setCrmSource(res.source);
      setCrmSyncedAt(res.syncedAt);
    } catch (err) {
      console.error('Failed loading CRM data:', err);
    } finally {
      setIsCrmSyncing(false);
    }
  };

  useEffect(() => {
    loadCrmData(true);
  }, []);

  const crmSummary = useMemo(() => {
    if (crmOrders.length === 0) {
      return mockCrmSummary;
    }
    return computeCrmSummary(crmOrders, crmMonth);
  }, [crmOrders, crmMonth]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex font-sans">
      <SidebarNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        crmCsCount={crmSummary.csList.length}
        campaignCount={mockCustomerHappinessSummary.totalCampaigns}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activeTab={activeTab}
          crmSource={crmSource}
          isSyncing={isCrmSyncing}
          onSyncLive={() => loadCrmData(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4">
          {activeTab === 'live-chats' && (
            <LiveChatsModule
              initialIntent={liveChatIntent}
              onClearIntent={() => setLiveChatIntent(null)}
            />
          )}

          {activeTab === 'broadcast-center' && (
            <BroadcastStudioModule onOpenInLiveChat={handleOpenInLiveChat} />
          )}

          {activeTab === 'master-database' && (
            <MasterDatabaseModule
              onOpenInLiveChat={handleOpenInLiveChat}
              initialPreset={profilingPreset}
              onClearPreset={() => setProfilingPreset(null)}
              onOpenCdpIntelligence={() => setActiveTab('cdp-intelligence')}
            />
          )}

          {activeTab === 'cdp-intelligence' && (
            <CdpIntelligenceModule
              onOpenInLiveChat={handleOpenInLiveChat}
              onNavigateToProfiling={handleNavigateToProfiling}
            />
          )}

          {activeTab === 'crm-cs' && (
            <CrmModule
              summary={crmSummary}
              selectedMonth={crmMonth}
              onMonthChange={setCrmMonth}
              availableMonths={[
                { key: '2026-09', label: 'September 2026' },
                { key: '2026-10', label: 'Oktober 2026' },
                { key: '2026-11', label: 'November 2026' },
                { key: '2026-08', label: 'Agustus 2026' },
              ]}
              dataSource={crmSource}
              syncedAt={crmSyncedAt}
              isSyncing={isCrmSyncing}
              onRefreshLive={() => loadCrmData(true)}
            />
          )}

          {activeTab === 'customer-happiness' && (
            <CustomerHappinessModule
              summary={mockCustomerHappinessSummary}
              orders={crmOrders}
              chatsByDate={crmChatsByDate}
              dataSource={crmSource}
              syncedAt={crmSyncedAt}
              isSyncing={isCrmSyncing}
              onRefreshLive={() => loadCrmData(true)}
            />
          )}
        </main>
      </div>
    </div>
  );
};

export default App;
