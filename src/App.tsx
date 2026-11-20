import React, { useEffect, useMemo, useState } from 'react';
import { TeamDeaTab } from './types';
import {
  mockCustomerHappinessSummary,
  mockCrmSummary,
} from './data/mockData';
import {
  fetchWacommerceOrders,
  computeCrmSummary,
  WacommerceOrderRecord,
} from './services/crmDataSource';
import { Header } from './components/Header';
import { NavigationTabs } from './components/NavigationTabs';
import { CustomerHappinessModule } from './components/CustomerHappinessModule';
import { CrmModule } from './components/CrmModule';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TeamDeaTab>('crm-cs');

  // CRM Live Data (WACOMMERCE REST API)
  const [crmOrders, setCrmOrders] = useState<WacommerceOrderRecord[]>([]);
  const [crmMonth, setCrmMonth] = useState<string>('2026-09');
  const [crmSource, setCrmSource] = useState<'live' | 'snapshot'>('snapshot');
  const [crmSyncedAt, setCrmSyncedAt] = useState<string>('');
  const [isCrmSyncing, setIsCrmSyncing] = useState<boolean>(false);

  const loadCrmData = async (forceLive = false) => {
    setIsCrmSyncing(true);
    try {
      const res = await fetchWacommerceOrders(forceLive);
      setCrmOrders(res.orders);
      setCrmSource(res.source);
      setCrmSyncedAt(res.syncedAt);
    } catch (err) {
      console.error('Failed loading CRM data:', err);
    } finally {
      setIsCrmSyncing(false);
    }
  };

  useEffect(() => {
    loadCrmData(false);
  }, []);

  const crmSummary = useMemo(() => {
    if (crmOrders.length === 0) {
      return mockCrmSummary;
    }
    return computeCrmSummary(crmOrders, crmMonth);
  }, [crmOrders, crmMonth]);

  const totalTeamOmzet =
    crmSummary.timActualOmzet + mockCustomerHappinessSummary.actualRevenueAttributed;
  const totalTeamPayout = crmSummary.totalPayoutTim;

  const handleExport = () => {
    if (activeTab === 'crm-cs') {
      const headers = [
        'Nama_CS',
        'Status_Syarat',
        'Poin',
        'Leads_Baru',
        'Outbound',
        'Omzet_Valid',
        'Tarif_Omzet',
        'Komisi_Omzet',
        'Bonus_Conversion',
        'Bonus_Growth',
        'Bruto',
        'Potongan_Sistem_5pct',
        'Bersih_Net',
      ];
      const csvRows = [
        headers.join(','),
        ...crmSummary.csList.map((cs) =>
          [
            `"${cs.name}"`,
            cs.syaratLolos ? 'Lolos' : 'Belum Syarat',
            cs.poin,
            cs.leadsBaru,
            cs.outbound,
            cs.omzetValid,
            `${(cs.tarifOmzetPct * 100).toFixed(1)}%`,
            cs.komisiOmzet,
            cs.bonusConversion,
            cs.bonusGrowth,
            cs.bruto,
            cs.potonganSistem,
            cs.bersih,
          ].join(',')
        ),
        [
          `"LEADER: ${crmSummary.leaderName}"`,
          'Lolos Target Tim',
          '-',
          '-',
          '-',
          crmSummary.timActualOmzet,
          `${(crmSummary.leaderTarifPct * 100).toFixed(2)}%`,
          crmSummary.leaderKomisiOmzet,
          crmSummary.leaderBonusConversion,
          crmSummary.leaderBonusGrowth,
          crmSummary.leaderBruto,
          crmSummary.leaderPotongan,
          crmSummary.leaderBersih,
        ].join(','),
      ];
      const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rekap-team-dea-crm-${crmMonth}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    // Export Customer Happiness Indicators
    const headers = [
      'ID',
      'Indikator',
      'Kategori',
      'Bobot_Pct',
      'Target',
      'Realisasi',
      'Unit',
      'Capaian_Pct',
      'Skor_Bobot',
    ];
    const csvRows = [
      headers.join(','),
      ...mockCustomerHappinessSummary.indicators.map((ind) =>
        [
          ind.id,
          `"${ind.name}"`,
          `"${ind.category}"`,
          ind.bobotPct,
          ind.targetValue,
          ind.realisasiValue,
          `"${ind.unit}"`,
          ind.capaianPct.toFixed(1),
          ind.skorBobot.toFixed(2),
        ].join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-team-dea-customer-happiness.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col font-sans">
      <Header
        totalTeamOmzet={totalTeamOmzet}
        totalTeamPayout={totalTeamPayout}
        crmSource={crmSource}
        isSyncing={isCrmSyncing}
        onSyncLive={() => loadCrmData(true)}
        onExport={handleExport}
      />

      <NavigationTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
        crmCsCount={crmSummary.csList.length}
        campaignCount={mockCustomerHappinessSummary.totalCampaigns}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4">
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
          <CustomerHappinessModule summary={mockCustomerHappinessSummary} />
        )}
      </main>
    </div>
  );
};

export default App;
