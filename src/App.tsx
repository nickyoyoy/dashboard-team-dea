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
  WahaSyncStatus,
} from './services/crmDataSource';
import { SidebarNav } from './components/SidebarNav';
import { Header } from './components/Header';
import { LiveChatsModule } from './components/LiveChatsModule';
import { BroadcastStudioModule } from './components/BroadcastStudioModule';
import { MasterDatabaseModule } from './components/MasterDatabaseModule';
import { CrmModule } from './components/CrmModule';
import { CustomerHappinessModule } from './components/CustomerHappinessModule';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TeamDeaTab>('customer-happiness');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [liveChatIntent, setLiveChatIntent] = useState<LiveChatIntent | null>(null);

  const handleOpenInLiveChat = (intent: LiveChatIntent) => {
    setLiveChatIntent(intent);
    setActiveTab('live-chats');
  };

  // CRM Live Data (WACOMMERCE REST API)
  const [crmOrders, setCrmOrders] = useState<WacommerceOrderRecord[]>([]);
  const [crmChatsByDate, setCrmChatsByDate] = useState<
    Record<string, DailyChatSummary> | undefined
  >(undefined);
  const [wahaStatus, setWahaStatus] = useState<WahaSyncStatus | undefined>(undefined);
  const currentWibMonth = useMemo(() => {
    const wib = new Date(Date.now() + 7 * 3600 * 1000);
    return wib.toISOString().slice(0, 7);
  }, []);

  const availableCrmMonths = useMemo(() => {
    const list: { key: string; label: string }[] = [];
    const [endY, endM] = currentWibMonth.split('-').map((n) => parseInt(n, 10));
    let y = endY || 2026;
    let m = endM || 12;
    while (y > 2026 || (y === 2026 && m >= 7)) {
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const label = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('id-ID', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
      list.push({ key, label });
      m -= 1;
      if (m < 1) {
        m = 12;
        y -= 1;
      }
    }
    return list;
  }, [currentWibMonth]);

  const [crmMonth, setCrmMonth] = useState<string>(currentWibMonth);
  const [crmSource, setCrmSource] = useState<'live' | 'snapshot'>('snapshot');
  const [crmSyncedAt, setCrmSyncedAt] = useState<string>('');
  const [isCrmSyncing, setIsCrmSyncing] = useState<boolean>(false);

  const loadCrmData = async (forceLive = false) => {
    setIsCrmSyncing(true);
    try {
      const res = await fetchWacommerceOrders(forceLive);
      setCrmOrders(res.orders);
      setCrmChatsByDate(res.chatsByDate);
      setWahaStatus(res.wahaStatus);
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
            <MasterDatabaseModule onOpenInLiveChat={handleOpenInLiveChat} />
          )}

          {activeTab === 'crm-cs' && (
            <CrmModule
              summary={crmSummary}
              selectedMonth={crmMonth}
              onMonthChange={setCrmMonth}
              availableMonths={availableCrmMonths}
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
              wahaStatus={wahaStatus}
              onOpenLiveChats={() => setActiveTab('live-chats')}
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
