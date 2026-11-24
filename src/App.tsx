import React, { useEffect, useMemo, useState } from 'react';
import { TeamDeaTab, CustomerProfileRecord } from './types';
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
import { fetchCustomerProfiles } from './services/nocodbService';
import { Header } from './components/Header';
import { NavigationTabs } from './components/NavigationTabs';
import { CustomerHappinessModule } from './components/CustomerHappinessModule';
import { CrmModule } from './components/CrmModule';
import { CustomerProfilingModule } from './components/CustomerProfilingModule';
import { MasterDatabaseModule } from './components/MasterDatabaseModule';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TeamDeaTab>('customer-profiling');

  // CRM Live Data (WACOMMERCE REST API)
  const [crmOrders, setCrmOrders] = useState<WacommerceOrderRecord[]>([]);
  const [crmChatsByDate, setCrmChatsByDate] = useState<Record<string, DailyChatSummary> | undefined>(undefined);
  const [crmMonth, setCrmMonth] = useState<string>('2026-09');
  const [crmSource, setCrmSource] = useState<'live' | 'snapshot'>('snapshot');
  const [crmSyncedAt, setCrmSyncedAt] = useState<string>('');
  const [isCrmSyncing, setIsCrmSyncing] = useState<boolean>(false);

  // Customer Profiling Live Data (NOCODB DOKPLOY REST API)
  const [profileRecords, setProfileRecords] = useState<CustomerProfileRecord[]>([]);
  const [profileTotal, setProfileTotal] = useState<number>(0);
  const [profileSource, setProfileSource] = useState<'live' | 'snapshot'>('snapshot');
  const [profileSyncedAt, setProfileSyncedAt] = useState<string>('');
  const [isProfileSyncing, setIsProfileSyncing] = useState<boolean>(false);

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

  const loadProfileData = async (forceLive = false) => {
    setIsProfileSyncing(true);
    try {
      const res = await fetchCustomerProfiles(forceLive);
      setProfileRecords(res.records);
      setProfileTotal(res.total);
      setProfileSource(res.source);
      setProfileSyncedAt(res.syncedAt);
    } catch (err) {
      console.error('Failed loading profile data from NocoDB:', err);
    } finally {
      setIsProfileSyncing(false);
    }
  };

  useEffect(() => {
    loadCrmData(true);
    loadProfileData(true);
  }, []);

  const handleRecordStatusChange = (id: number, newStatus: string) => {
    setProfileRecords((prev) =>
      prev.map((r) => (r.id === id ? { ...r, statusFollowUp: newStatus } : r))
    );
  };

  const crmSummary = useMemo(() => {
    if (crmOrders.length === 0) {
      return mockCrmSummary;
    }
    return computeCrmSummary(crmOrders, crmMonth);
  }, [crmOrders, crmMonth]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col font-sans">
      <Header
        crmSource={crmSource}
        isSyncing={isCrmSyncing}
        onSyncLive={() => loadCrmData(true)}
      />

      <NavigationTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        crmCsCount={crmSummary.csList.length}
        campaignCount={mockCustomerHappinessSummary.totalCampaigns}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4">
        {activeTab === 'customer-profiling' && (
          <CustomerProfilingModule
            records={profileRecords}
            totalRows={profileTotal || profileRecords.length}
            dataSource={profileSource}
            syncedAt={profileSyncedAt}
            isSyncing={isProfileSyncing}
            onRefresh={() => loadProfileData(true)}
            onRecordStatusChange={handleRecordStatusChange}
          />
        )}

        {activeTab === 'master-database' && <MasterDatabaseModule />}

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
  );
};

export default App;
