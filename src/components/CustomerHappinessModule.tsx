import React, { useState, useMemo, useEffect, useRef } from 'react';
import { CustomerHappinessSummary, DatePreset } from '../types';
import { WacommerceOrderRecord, DailyChatSummary } from '../services/crmDataSource';
import {
  computeHappinessFromOrders,
  UnpaidUrgencyStage,
} from '../services/happinessDataSource';
import {
  CustomerDbPhoneProfile,
  checkPhonesInCustomerDB,
} from '../services/marketplaceService';
import {
  HAPPINESS_CAMPAIGN_ROWS,
  HAPPINESS_10_INDICATORS,
  HAPPINESS_DAILY_TRAFFIC,
  HAPPINESS_AFTERSALES_DATA,
  HAPPINESS_AVAILABLE_DATES,
  HappinessSubChannel,
} from '../data/customerHappinessData';
import {
  formatCurrencyIDR,
  formatNumber,
  formatPercent,
  formatDateWIB,
} from '../utils/formatters';
import { DateRangePicker } from './DateRangePicker';
import {
  ListChecks,
  X,
  TrendingUp,
  MessagesSquare,
  UserCheck,
  Package,
  PackageCheck,
  Layers,
  BarChart3,
  ShoppingBag,
  CheckCircle2,
  Clock,
  RefreshCw,
  AlertTriangle,
  Info,
  MessageCircle,
  ExternalLink,
  Filter,
  Flame,
  UserPlus,
  Repeat,
  ClipboardCheck,
  Search,
  Database,
  PieChart,
} from 'lucide-react';

interface CustomerHappinessModuleProps {
  summary?: CustomerHappinessSummary;
  orders?: WacommerceOrderRecord[];
  chatsByDate?: Record<string, DailyChatSummary>;
  dataSource?: 'live' | 'snapshot';
  syncedAt?: string;
  isSyncing?: boolean;
  onRefreshLive?: () => void;
}

const PAGE_SIZE = 7;

type ViewMode =
  | 'overview'
  | 'leads_breakdown'
  | 'unpaid_sop'
  | 'daily'
  | 'aftersales'
  | 'rubric';

type BreakdownFilterType =
  | 'all'
  | 'new_buyer'
  | 'repeat_order'
  | 'closing_unpaid'
  | 'paid'
  | 'after_sales';

export const CustomerHappinessModule: React.FC<CustomerHappinessModuleProps> = ({
  orders = [],
  chatsByDate,
  dataSource = 'snapshot',
  syncedAt = '',
  isSyncing = false,
  onRefreshLive,
}) => {
  const [activeView, setActiveView] = useState<ViewMode>('overview');
  const [selectedSubChannel, setSelectedSubChannel] = useState<'all' | HappinessSubChannel>('all');
  const [page, setPage] = useState<number>(0);
  const [selectedCampaignId, setSelectedCampaignId] = useState<number | null>(null);
  const [dailyMetric, setDailyMetric] = useState<'revenue' | 'chats' | 'leads' | 'aov'>('revenue');
  const [aftersalesFilter, setAftersalesFilter] = useState<'all' | 'akan_dikirim' | 'sedang_dikirim' | 'sudah_diterima'>('all');
  const [unpaidStageFilter, setUnpaidStageFilter] = useState<'all' | UnpaidUrgencyStage>('all');

  // Leads & Chat Breakdown state (Dea's 6 Indicators + NocoDB 348K Cross-Check)
  const [breakdownScope, setBreakdownScope] = useState<'all' | 'happiness'>('all');
  const [breakdownFilter, setBreakdownFilter] = useState<BreakdownFilterType>('all');
  const [breakdownSearch, setBreakdownSearch] = useState<string>('');
  const [dbPhoneProfiles, setDbPhoneProfiles] = useState<Record<string, CustomerDbPhoneProfile>>({});
  const [isCheckingDb, setIsCheckingDb] = useState<boolean>(false);
  const checkedPhonesRef = useRef<Set<string>>(new Set());

  // Date Range Filter State (Default to October 2026 baseline or live November MTD)
  const [datePreset, setDatePreset] = useState<DatePreset>('mtd');
  const [startDate, setStartDate] = useState<string>('2026-11-01');
  const [endDate, setEndDate] = useState<string>('2026-11-30');

  const handleApplyDateRange = (start?: string, end?: string, preset?: DatePreset) => {
    if (preset) setDatePreset(preset);
    if (start) setStartDate(start);
    if (end) setEndDate(end);
    setPage(0);
    setSelectedCampaignId(null);
  };

  // Compute live datasets directly from WACommerce API orders + chats summary + NocoDB repeat cross-check
  const liveDataset = useMemo(() => {
    return computeHappinessFromOrders(orders, startDate, endDate, chatsByDate, dbPhoneProfiles);
  }, [orders, startDate, endDate, chatsByDate, dbPhoneProfiles]);

  // Cross-check period customer phones against NocoDB 348K Customer Profiling when Leads Breakdown is opened
  useEffect(() => {
    if (activeView !== 'leads_breakdown') return;
    const unchecked = liveDataset.periodOrderPhones.filter(
      (p) => p && !checkedPhonesRef.current.has(p)
    );
    if (unchecked.length === 0) return;

    const controller = new AbortController();
    setIsCheckingDb(true);
    checkPhonesInCustomerDB(unchecked, controller.signal)
      .then((matched) => {
        unchecked.forEach((p) => checkedPhonesRef.current.add(p));
        if (Object.keys(matched).length > 0) {
          setDbPhoneProfiles((prev) => ({ ...prev, ...matched }));
        }
      })
      .catch(() => {
        // Non-fatal: fallback to WA Commerce history repeat detection
      })
      .finally(() => {
        setIsCheckingDb(false);
      });

    return () => controller.abort();
  }, [activeView, liveDataset.periodOrderPhones]);

  const activeBreakdown =
    breakdownScope === 'all'
      ? liveDataset.leadsBreakdownAll
      : liveDataset.leadsBreakdownHappiness;

  const filteredBreakdownItems = useMemo(() => {
    const q = breakdownSearch.trim().toLowerCase();
    return activeBreakdown.items.filter((item) => {
      if (breakdownFilter === 'new_buyer' && item.buyerType !== 'new_buyer') return false;
      if (breakdownFilter === 'repeat_order' && item.buyerType !== 'repeat_order') return false;
      if (
        breakdownFilter === 'closing_unpaid' &&
        item.stage !== 'closing_pending' &&
        item.stage !== 'closing_cancel'
      ) {
        return false;
      }
      if (breakdownFilter === 'paid' && !item.isPaid) return false;
      if (breakdownFilter === 'after_sales' && !item.isAfterSales) return false;
      if (q) {
        const hay = `${item.customerName} ${item.phone} ${item.orderId} ${item.campaignName} ${item.repeatOriginLabel} ${item.handledBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeBreakdown.items, breakdownFilter, breakdownSearch]);

  const filteredUnpaidItems = useMemo(() => {
    if (unpaidStageFilter === 'all') return liveDataset.unpaidPipeline.items;
    return liveDataset.unpaidPipeline.items.filter((item) => item.stage === unpaidStageFilter);
  }, [liveDataset.unpaidPipeline.items, unpaidStageFilter]);

  const isLiveConnected = dataSource === 'live' && liveDataset.isLiveAttributed;

  const availableDates = useMemo(() => {
    return isLiveConnected && liveDataset.availableDates.length > 0
      ? liveDataset.availableDates
      : HAPPINESS_AVAILABLE_DATES;
  }, [isLiveConnected, liveDataset.availableDates]);

  // Helper to check if a campaign schedule overlaps with the selected date range (fallback mode)
  const isCampaignInPeriod = (schedule: string, sDate?: string, eDate?: string) => {
    if (!sDate || !eDate) return true;
    if (!schedule) return true; // Evergreen / ongoing campaign
    const parts = schedule.split(' → ');
    const cStart = parts[0]?.trim();
    const cEnd = parts[1]?.trim() || cStart;
    if (!cStart) return true;
    return cStart <= eDate && cEnd >= sDate;
  };

  // Campaigns active in the selected date range
  const periodCampaigns = useMemo(() => {
    if (isLiveConnected) {
      return liveDataset.campaigns;
    }
    return HAPPINESS_CAMPAIGN_ROWS.filter((r) => isCampaignInPeriod(r.schedule, startDate, endDate));
  }, [isLiveConnected, liveDataset.campaigns, startDate, endDate]);

  // Filtered rows for the campaign table (by sub-channel and period)
  const filteredRows = useMemo(() => {
    return periodCampaigns.filter((r) => {
      if (selectedSubChannel === 'all') return true;
      return r.subChannel === selectedSubChannel;
    }).sort((a, b) => b.revenue - a.revenue || a.id - b.id);
  }, [periodCampaigns, selectedSubChannel]);

  // Filtered daily traffic for the selected date range
  const filteredDailyTraffic = useMemo(() => {
    if (isLiveConnected) {
      return liveDataset.dailyTraffic;
    }
    return HAPPINESS_DAILY_TRAFFIC.filter((d) => {
      if (startDate && d.date < startDate) return false;
      if (endDate && d.date > endDate) return false;
      return true;
    });
  }, [isLiveConnected, liveDataset.dailyTraffic, startDate, endDate]);

  // Active After-Sales summary (Live WACommerce vs fallback snapshot)
  const aftersalesData = useMemo(() => {
    return isLiveConnected ? liveDataset.aftersales : HAPPINESS_AFTERSALES_DATA;
  }, [isLiveConnected, liveDataset.aftersales]);

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const paginatedRows = useMemo(() => {
    return filteredRows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  }, [filteredRows, currentPage]);

  // Overall totals across campaigns active in the period
  const grandTotals = useMemo(() => {
    return periodCampaigns.reduce(
      (acc, r) => ({
        chats: acc.chats + r.chats,
        leads: acc.leads + r.leads,
        paid: acc.paid + r.paid,
        revenue: acc.revenue + r.revenue,
      }),
      { chats: 0, leads: 0, paid: 0, revenue: 0 }
    );
  }, [periodCampaigns]);

  // Overall AOV
  const overallAov = useMemo(() => {
    return grandTotals.paid > 0 ? Math.round(grandTotals.revenue / grandTotals.paid) : 0;
  }, [grandTotals]);

  // Filtered totals for campaign table footer
  const filteredTotals = useMemo(() => {
    const res = filteredRows.reduce(
      (acc, r) => ({
        chats: acc.chats + r.chats,
        leads: acc.leads + r.leads,
        paid: acc.paid + r.paid,
        revenue: acc.revenue + r.revenue,
      }),
      { chats: 0, leads: 0, paid: 0, revenue: 0 }
    );
    const aov = res.paid > 0 ? Math.round(res.revenue / res.paid) : 0;
    return { ...res, aov };
  }, [filteredRows]);

  // Detailed Source Performance Breakdown (MetaAds & TanpaAttribution dihapus sesuai SOP Team Dea)
  const sourcePerformance = useMemo(() => {
    const subChannels: HappinessSubChannel[] = [
      'ScentplusClub',
      'Instagram',
      'TikTok',
      'StoryWA',
      'Threads',
    ];

    const totalRev = grandTotals.revenue || 1;
    const totalChats = grandTotals.chats || 1;
    const totalLeads = grandTotals.leads || 1;
    const totalPaid = grandTotals.paid || 1;

    return subChannels.map((sc) => {
      const rows = periodCampaigns.filter((r) => r.subChannel === sc);
      const revenue = rows.reduce((acc, r) => acc + r.revenue, 0);
      const chats = rows.reduce((acc, r) => acc + r.chats, 0);
      const leads = rows.reduce((acc, r) => acc + r.leads, 0);
      const paid = rows.reduce((acc, r) => acc + r.paid, 0);
      const aov = paid > 0 ? Math.round(revenue / paid) : 0;
      const cvr = chats > 0 ? (paid / chats) * 100 : 0;

      return {
        subChannel: sc,
        count: rows.length,
        revenue,
        chats,
        leads,
        paid,
        aov,
        cvr,
        shareRevPct: (revenue / totalRev) * 100,
        shareChatsPct: (chats / totalChats) * 100,
        shareLeadsPct: (leads / totalLeads) * 100,
        sharePaidPct: (paid / totalPaid) * 100,
      };
    }).sort((a, b) => b.revenue - a.revenue);
  }, [grandTotals, periodCampaigns]);

  // Top 5 ranking campaigns by revenue in period
  const top5Campaigns = useMemo(() => {
    return [...periodCampaigns]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [periodCampaigns]);

  // Selected campaign for detail panel
  const selectedCampaign = useMemo(() => {
    if (selectedCampaignId === null) return null;
    return periodCampaigns.find((r) => r.id === selectedCampaignId) ?? null;
  }, [selectedCampaignId, periodCampaigns]);

  // Filtered aftersales tickets
  const filteredTickets = useMemo(() => {
    if (aftersalesFilter === 'all') return aftersalesData.tickets;
    return aftersalesData.tickets.filter((t) => t.packageStatus === aftersalesFilter);
  }, [aftersalesFilter, aftersalesData.tickets]);

  // Max value calculation for Daily Chart scaling based on filtered days
  const dailyMaxVal = useMemo(() => {
    if (filteredDailyTraffic.length === 0) return 1;
    if (dailyMetric === 'revenue') {
      return Math.max(...filteredDailyTraffic.map((d) => d.revenue), 1);
    }
    if (dailyMetric === 'chats') {
      return Math.max(...filteredDailyTraffic.map((d) => d.chats), 1);
    }
    if (dailyMetric === 'leads') {
      return Math.max(...filteredDailyTraffic.map((d) => d.leads), 1);
    }
    return Math.max(...filteredDailyTraffic.map((d) => d.aov), 1);
  }, [dailyMetric, filteredDailyTraffic]);



  const getSubChannelBadge = (subChannel: HappinessSubChannel) => {
    switch (subChannel) {
      case 'ScentplusClub':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200';
      case 'Instagram':
        return 'bg-sky-50 text-sky-800 border-sky-200';
      case 'TikTok':
        return 'bg-violet-50 text-violet-800 border-violet-200';
      case 'StoryWA':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'Threads':
        return 'bg-slate-100 text-slate-800 border-slate-300';
      case 'MetaAds':
        return 'bg-blue-50 text-blue-800 border-blue-200';
      case 'TanpaAttribution':
        return 'bg-stone-100 text-stone-700 border-stone-300';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-4 text-slate-800">
      {/* 1. Header Banner & View Controls */}
      <div className="bg-white rounded-xl px-4 py-3.5 border border-slate-200/90 shadow-card">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-2xs font-bold tracking-widest text-[#127a60] uppercase">
                CUSTOMER HAPPINESS &amp; RETENTION
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-3xs font-semibold border ${
                  isLiveConnected
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isLiveConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                  aria-hidden="true"
                />
                {isLiveConnected ? 'WACommerce API Live' : 'Snapshot Baseline'}
              </span>
              {syncedAt && (
                <span className="text-3xs text-slate-400 font-mono">Sync: {syncedAt}</span>
              )}
            </div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight mt-0.5">
              Customer Happiness &amp; Retention · Tri
            </h1>
            <p className="text-2xs text-slate-500 mt-0.5">
              Akuisisi Multi-Channel, AOV, Traffic Harian, dan After-Sales Upselling via WACommerce.
            </p>
          </div>

          {/* Date Range Picker & Sync Live */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onRefreshLive && (
              <button
                type="button"
                onClick={onRefreshLive}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 rounded-lg transition disabled:opacity-50 cursor-pointer"
                title="Sinkronisasi data terbaru dari WACommerce API"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-emerald-600' : ''}`} />
                <span>{isSyncing ? 'Menyinkronkan...' : 'Sync Live'}</span>
              </button>
            )}
            <DateRangePicker
              startDate={startDate}
              endDate={endDate}
              datePreset={datePreset}
              availableDates={availableDates}
              activeDateRangeText={
                datePreset === 'mtd'
                  ? 'November 2026 (MTD)'
                  : datePreset === 'prev_month'
                  ? 'Oktober 2026'
                  : undefined
              }
              onApply={handleApplyDateRange}
            />
          </div>
        </div>

        {/* Segmented View Control (Executive Segmented Control) */}
        <div className="bg-slate-100/90 p-1 rounded-xl inline-flex flex-wrap gap-1 border border-slate-200/80 mt-3">
          <button
            type="button"
            onClick={() => setActiveView('overview')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition ${
              activeView === 'overview'
                ? 'bg-white text-slate-900 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 font-medium'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-slate-500" />
            <span>Overview &amp; Funnel</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('leads_breakdown')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition ${
              activeView === 'leads_breakdown'
                ? 'bg-white text-slate-900 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 font-medium'
            }`}
          >
            <PieChart className="w-3.5 h-3.5 text-[#127a60]" />
            <span>Leads &amp; Chat Breakdown</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('unpaid_sop')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition ${
              activeView === 'unpaid_sop'
                ? 'bg-white text-slate-900 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 font-medium'
            }`}
          >
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            <span>Follow-Up Pending (SOP Tri)</span>
            {liveDataset.unpaidPipeline.totalUnpaid > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-3xs font-mono font-bold bg-amber-100 text-amber-800 border border-amber-200">
                {liveDataset.unpaidPipeline.totalUnpaid}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveView('daily')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition ${
              activeView === 'daily'
                ? 'bg-white text-slate-900 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 font-medium'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-slate-500" />
            <span>Traffic Day by Day</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('aftersales')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition ${
              activeView === 'aftersales'
                ? 'bg-white text-slate-900 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 font-medium'
            }`}
          >
            <Package className="w-3.5 h-3.5 text-slate-500" />
            <span>After-Sales &amp; Upsell WACommerce</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('rubric')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs transition ${
              activeView === 'rubric'
                ? 'bg-white text-slate-900 font-semibold shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 font-medium'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5 text-slate-500" />
            <span>Ketentuan &amp; Target KPI</span>
          </button>
        </div>
      </div>

      {/* 2. Top 5 Executive Stat Cards (Clean Executive Cards, No Rainbow Gradient) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3" aria-label="Ringkasan performa utama Customer Happiness">
        {/* Stat 1: Revenue Attribution */}
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/90 shadow-card flex flex-col justify-between hover:border-slate-300 transition-colors">
          <div className="flex items-center justify-between gap-1.5 mb-1.5">
            <span className="text-2xs font-semibold text-slate-500 truncate">Revenue Attribution</span>
            <div className="w-6 h-6 rounded-md bg-[#EAF2E8] text-[#133326] flex items-center justify-center shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-base sm:text-lg font-bold text-slate-900 tracking-tight font-sans tabular-nums truncate my-0.5">
            {formatCurrencyIDR(grandTotals.revenue)}
          </div>
          <div className="pt-1.5 mt-1 border-t border-slate-100 flex items-center justify-between text-3xs text-slate-400">
            <span>Cakupan:</span>
            <span className="font-semibold text-slate-700">{periodCampaigns.length} Kampanye Aktif</span>
          </div>
        </div>

        {/* Stat 2: AOV (Average Order Value) - Req Tri */}
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/90 shadow-card flex flex-col justify-between hover:border-slate-300 transition-colors">
          <div className="flex items-center justify-between gap-1.5 mb-1.5">
            <span className="text-2xs font-semibold text-slate-500 truncate">AOV (Rata-rata Order)</span>
            <div className="w-6 h-6 rounded-md bg-[#EAF2E8] text-[#133326] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-base sm:text-lg font-bold text-slate-900 tracking-tight font-sans tabular-nums truncate my-0.5">
            {formatCurrencyIDR(overallAov)}
          </div>
          <div className="pt-1.5 mt-1 border-t border-slate-100 flex items-center justify-between text-3xs text-slate-400">
            <span>Rasio:</span>
            <span className="font-semibold text-slate-700">Omzet ÷ {grandTotals.paid} Paid</span>
          </div>
        </div>

        {/* Stat 3: Total Chat / Leads Masuk (Termasuk Ghosting & Non-Closing) */}
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/90 shadow-card flex flex-col justify-between hover:border-slate-300 transition-colors">
          <div className="flex items-center justify-between gap-1.5 mb-1.5">
            <span className="text-2xs font-semibold text-slate-500 truncate">Chat / Leads Masuk</span>
            <div className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <MessagesSquare className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-base sm:text-lg font-bold text-slate-900 tracking-tight font-sans tabular-nums truncate my-0.5">
            {formatNumber(liveDataset.funnel.totalInboundLeads || grandTotals.chats)}
          </div>
          <div className="pt-1.5 mt-1 border-t border-slate-100 flex items-center justify-between text-3xs text-slate-400">
            <span>Order CS / Loss:</span>
            <span className="font-semibold text-slate-700">
              {formatNumber(grandTotals.chats)} / <span className="text-rose-700">{formatNumber(liveDataset.funnel.lossSalesCount)}</span>
            </span>
          </div>
        </div>

        {/* Stat 4: Unpaid & Paid Won */}
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/90 shadow-card flex flex-col justify-between hover:border-slate-300 transition-colors">
          <div className="flex items-center justify-between gap-1.5 mb-1.5">
            <span className="text-2xs font-semibold text-slate-500 truncate">Pending / Paid Won</span>
            <div className="w-6 h-6 rounded-md bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <UserCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-base sm:text-lg font-bold text-slate-900 tracking-tight font-sans tabular-nums truncate my-0.5">
            {formatNumber(grandTotals.leads)} <span className="text-xs font-normal text-slate-400">/ {grandTotals.paid}</span>
          </div>
          <div className="pt-1.5 mt-1 border-t border-slate-100 flex items-center justify-between text-3xs text-slate-400">
            <span>Closing Rate:</span>
            <span className="font-semibold text-emerald-800">{formatPercent(grandTotals.chats > 0 ? grandTotals.paid / grandTotals.chats : 0, 1)}</span>
          </div>
        </div>

        {/* Stat 5: After-Sales Upsell Revenue (WACommerce) - Req Tri */}
        <div className="bg-white rounded-xl p-3.5 border border-slate-200/90 shadow-card flex flex-col justify-between hover:border-slate-300 transition-colors">
          <div className="flex items-center justify-between gap-1.5 mb-1.5">
            <span className="text-2xs font-semibold text-slate-500 truncate">After-Sales Upsell</span>
            <div className="w-6 h-6 rounded-md bg-[#EAF2E8] text-[#133326] flex items-center justify-center shrink-0">
              <PackageCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-base sm:text-lg font-bold text-slate-900 tracking-tight font-sans tabular-nums truncate my-0.5">
            {formatCurrencyIDR(aftersalesData.totalUpsellRevenue)}
          </div>
          <div className="pt-1.5 mt-1 border-t border-slate-100 flex items-center justify-between text-3xs text-slate-400">
            <span>Closing WA:</span>
            <span className="font-semibold text-emerald-800">{aftersalesData.upsellClosingCount} Won ({formatPercent(aftersalesData.upsellConversionPct / 100, 1)})</span>
          </div>
        </div>
      </div>

      {/* 3. Insight Operasional Harian (Clean Executive Briefing, Anti AI-Slop, No Emojis, Quiet Chrome) */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-card">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#127a60]" aria-hidden="true" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Insight Operasional Hari Ini · Tri Customer Happiness
            </h2>
          </div>
          <span className="text-3xs font-mono text-slate-400">
            Periode Evaluasi Oktober
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
          <div className="space-y-1">
            <span className="text-3xs font-bold text-slate-400 uppercase tracking-wider block">
              Akuisisi &amp; Saluran
            </span>
            <p className="leading-relaxed text-slate-700">
              <strong className="text-slate-900 font-semibold">ScentplusClub (SC)</strong> menyumbang <span className="font-semibold text-emerald-800">89,2%</span> dari total omzet akuisisi, sementara kanal Threads dan TikTok mulai berkontribusi pada leads baru.
            </p>
          </div>

          <div className="space-y-1 md:border-l md:border-slate-100 md:pl-4">
            <span className="text-3xs font-bold text-slate-400 uppercase tracking-wider block">
              Basket Size &amp; AOV
            </span>
            <p className="leading-relaxed text-slate-700">
              Rata-rata nilai belanja konsisten di angka <strong className="text-slate-900 font-semibold">{formatCurrencyIDR(overallAov)}</strong> per order, didorong transaksi bundling kampanye 925 dan promo Scentplus Day.
            </p>
          </div>

          <div className="space-y-1 md:border-l md:border-slate-100 md:pl-4">
            <span className="text-3xs font-bold text-slate-400 uppercase tracking-wider block">
              After-Sales &amp; Retensi
            </span>
            <p className="leading-relaxed text-slate-700">
              Dari 265 customer berstatus paket dikirim yang ditawari promo via WACommerce, <strong className="text-slate-900 font-semibold">58 customer</strong> berhasil closing repeat order baru (+Rp13,92 Juta).
            </p>
          </div>
        </div>
      </div>

      {/* VIEW 1: OVERVIEW, FUNNEL KONVERSI & SOURCE PERFORMANCE (DEFAULT) */}
      {activeView === 'overview' && (
        <div className="space-y-4">
          {/* Funnel Konversi Chat/Leads -> Sales & Loss Sales Tracker (Poin 1 Meeting Team Dea) */}
          <section className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
              <div>
                <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <Filter className="w-4 h-4 text-[#127a60]" />
                  Funnel Konversi Leads → Sales &amp; Loss Sales Tracker
                </h2>
                <p className="text-2xs text-slate-500 mt-0.5">
                  Menghitung seluruh chat/leads masuk (termasuk tanya-tanya / ghosting) hingga closing Paid untuk memantau rasio konversi dan loss sales.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-3xs font-semibold bg-slate-50 text-slate-600 border border-slate-200">
                <Info className="w-3 h-3 text-slate-400" />
                {liveDataset.funnel.isChatsLive
                  ? 'Sumber Leads: API Chats Live WACommerce'
                  : 'Sumber Leads: Total Order Masuk (Paid + Pending + Cancel)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Stage 1: Total Leads / Chat Masuk */}
              <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80">
                <div className="flex items-center justify-between text-2xs font-semibold text-slate-500">
                  <span>1. Total Chat / Leads Masuk</span>
                  <span className="text-3xs font-mono bg-slate-200/70 text-slate-700 px-1.5 py-0.5 rounded">100%</span>
                </div>
                <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {formatNumber(liveDataset.funnel.totalInboundLeads || grandTotals.chats)}
                </div>
                <p className="text-3xs text-slate-500 mt-1">
                  Semua klik iklan, bot WA &amp; interaksi masuk
                </p>
              </div>

              {/* Stage 2: Closing (Isi Format Order) */}
              <div className="bg-sky-50/50 rounded-xl p-3.5 border border-sky-200/70">
                <div className="flex items-center justify-between text-2xs font-semibold text-sky-800">
                  <span>2. Closing (Format Order)</span>
                  <span className="text-3xs font-mono bg-sky-100 text-sky-800 px-1.5 py-0.5 rounded">
                    {formatPercent(
                      (liveDataset.funnel.totalInboundLeads || grandTotals.chats) > 0
                        ? (liveDataset.funnel.totalOrdersCreated || grandTotals.chats) /
                            (liveDataset.funnel.totalInboundLeads || grandTotals.chats)
                        : 0,
                      1
                    )}
                  </span>
                </div>
                <div className="text-xl font-bold text-sky-950 tabular-nums mt-1">
                  {formatNumber(liveDataset.funnel.totalOrdersCreated || grandTotals.chats)}
                </div>
                <p className="text-3xs text-sky-700 mt-1">
                  Sudah isi format order (masih ada potensi belum bayar)
                </p>
              </div>

              {/* Stage 3: Paid (Valid Order) */}
              <div className="bg-emerald-50/60 rounded-xl p-3.5 border border-emerald-200/80">
                <div className="flex items-center justify-between text-2xs font-semibold text-emerald-800">
                  <span>3. Paid (Valid Order)</span>
                  <span className="text-3xs font-mono bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-bold">
                    CVR {formatPercent(liveDataset.funnel.chatToSalesPct / 100, 1)}
                  </span>
                </div>
                <div className="text-xl font-bold text-emerald-900 tabular-nums mt-1">
                  {formatNumber(liveDataset.funnel.totalPaidOrders || grandTotals.paid)}
                </div>
                <p className="text-3xs text-emerald-700 mt-1">
                  Closing → Paid: <strong>{formatPercent(liveDataset.funnel.orderToPaidPct / 100, 1)}</strong> · {formatCurrencyIDR(grandTotals.revenue)}
                </p>
              </div>

              {/* Stage 4: Loss Sales / Ghosting */}
              <div className="bg-rose-50/60 rounded-xl p-3.5 border border-rose-200/80">
                <div className="flex items-center justify-between text-2xs font-semibold text-rose-800">
                  <span>4. Loss Sales / Ghosting</span>
                  <span className="text-3xs font-mono bg-rose-100 text-rose-800 px-1.5 py-0.5 rounded font-bold">
                    Loss {formatPercent(liveDataset.funnel.lossRatePct / 100, 1)}
                  </span>
                </div>
                <div className="text-xl font-bold text-rose-900 tabular-nums mt-1">
                  {formatNumber(liveDataset.funnel.lossSalesCount)}
                </div>
                <p className="text-3xs text-rose-700 mt-1">
                  Pending: <strong>{liveDataset.funnel.totalUnpaidOpen}</strong> · Cancel: <strong>{liveDataset.funnel.totalCancelled}</strong> · Potensi hilang: {formatCurrencyIDR(liveDataset.funnel.lossSalesRevenueEstimate)}
                </p>
              </div>
            </div>
          </section>

          {/* Source Performance Section with Sub-channels & Percentages */}
          <section className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#127a60]" />
                  Kontribusi Channel &amp; Source Performance (%)
                </h2>
                <p className="text-2xs text-slate-500 mt-0.5">
                  Rincian sub-channel akuisisi (ScentplusClub, Instagram, Threads, TikTok, Story WA) lengkap dengan proporsi omzet &amp; AOV.
                </p>
              </div>
              <span className="text-2xs text-slate-600 bg-slate-50 border border-slate-200 px-2 py-1 rounded-md font-mono">
                Total: {formatCurrencyIDR(grandTotals.revenue)}
              </span>
            </div>

            {/* Visual Stack Bar */}
            <div className="mb-4">
              <div className="flex h-3.5 rounded-lg overflow-hidden bg-slate-100 p-0.5 border border-slate-200" role="img" aria-label="Distribusi revenue per sub-channel">
                {sourcePerformance.map((src) => (
                  <div
                    key={src.subChannel}
                    style={{ width: `${Math.max(src.shareRevPct, 1.5)}%` }}
                    className={`h-full transition-all ${
                      src.subChannel === 'ScentplusClub'
                        ? 'bg-[#127a60]'
                        : src.subChannel === 'Instagram'
                        ? 'bg-[#0284c7]'
                        : src.subChannel === 'TikTok'
                        ? 'bg-[#7c3aed]'
                        : src.subChannel === 'StoryWA'
                        ? 'bg-[#d97706]'
                         : src.subChannel === 'MetaAds'
                         ? 'bg-[#1d4ed8]'
                         : src.subChannel === 'TanpaAttribution'
                         ? 'bg-[#a8a29e]'
                        : 'bg-[#475569]'
                    }`}
                    title={`${src.subChannel}: ${formatPercent(src.shareRevPct / 100, 1)} (${formatCurrencyIDR(src.revenue)})`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3 mt-2 text-3xs text-slate-600">
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-[#127a60]" /> ScentplusClub (SC)</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-[#0284c7]" /> Instagram</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-[#7c3aed]" /> TikTok</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-[#d97706]" /> Story WA</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-xs bg-[#475569]" /> Threads</span>
              </div>
            </div>

            {/* Source Performance Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {sourcePerformance.map((src) => (
                <div
                  key={src.subChannel}
                  className="bg-slate-50/70 hover:bg-slate-50 rounded-xl p-3 border border-slate-200/80 transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span className={`px-2 py-0.5 rounded text-3xs font-bold border ${getSubChannelBadge(src.subChannel)}`}>
                        {src.subChannel === 'ScentplusClub' ? 'ScentplusClub (SC)' : src.subChannel}
                      </span>
                      <span className="text-xs font-bold text-[#127a60] font-mono tabular-nums">
                        {formatPercent(src.shareRevPct / 100, 1)}
                      </span>
                    </div>

                    <div className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrencyIDR(src.revenue)}
                    </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-200/70 text-3xs space-y-1 text-slate-600">
                    <div className="flex items-center justify-between">
                      <span>AOV:</span>
                      <strong className="text-slate-900 font-semibold tabular-nums">{formatCurrencyIDR(src.aov)}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Order Masuk / Pending:</span>
                      <span className="tabular-nums">{src.chats} / {src.leads}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Paid / CVR:</span>
                      <span className="font-semibold text-emerald-700 tabular-nums">{src.paid} ({formatPercent(src.cvr / 100, 1)})</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 2-Column: Top 5 Campaigns & Bonus Growth */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Panel 1: Top 5 Campaigns Ranking */}
            <section className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-bold text-slate-900 tracking-tight">Campaign dengan Revenue Terbesar</h2>
                  <span className="text-2xs text-slate-500 font-medium">5 Baris Teratas</span>
                </div>

                <div className="space-y-3.5">
                  {top5Campaigns.map((camp, idx) => {
                    const pct = (camp.revenue / grandTotals.revenue) * 100;
                    return (
                      <div key={camp.id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5 truncate max-w-[70%]">
                            <span className="font-bold text-slate-400 text-2xs">{idx + 1}.</span>
                            <span className="font-semibold text-slate-800 truncate">{camp.name}</span>
                            <span className={`px-1.5 py-0.2 rounded text-3xs font-semibold border shrink-0 ${getSubChannelBadge(camp.subChannel)}`}>
                              {camp.subChannel}
                            </span>
                          </div>
                          <span className="font-bold text-slate-900 tabular-nums">
                            {formatCurrencyIDR(camp.revenue)}
                          </span>
                        </div>
                        <div
                          className="h-2 rounded-full bg-slate-100 overflow-hidden"
                          role="img"
                          aria-label={`${camp.name}: ${formatPercent(pct / 100, 2)} dari total revenue`}
                        >
                          <div
                            className="h-full bg-[#127a60] rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-2xs text-slate-500 mt-4 pt-3 border-t border-slate-100">
                Porsi kontribusi terhadap total revenue attribution Scentplus Customer Happiness.
              </p>
            </section>

            {/* Panel 2: Bonus Revenue Growth */}
            <section className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3.5">
                  <h2 className="text-sm font-bold text-slate-900 tracking-tight">Bonus Revenue Growth (30% MoM)</h2>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-2xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                    Di luar KPI
                  </span>
                </div>

                <div className="divide-y divide-slate-100 text-xs">
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-600">Baseline Oktober</span>
                    <strong className="text-slate-900 font-bold tabular-nums">
                      {formatCurrencyIDR(53275260)}
                    </strong>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-600">Syarat Growth</span>
                    <strong className="text-slate-900 font-bold">≥30% MoM</strong>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-600">Target Ambang November</span>
                    <strong className="text-slate-900 font-bold tabular-nums">
                      {formatCurrencyIDR(69257838)}
                    </strong>
                  </div>
                  <div className="py-2.5 flex items-center justify-between">
                    <span className="text-slate-600">Actual November</span>
                    {isLiveConnected ? (
                      <strong className="text-[#127a60] font-bold tabular-nums">
                        {formatCurrencyIDR(liveDataset.novemberActuals.revenue)} (Live MTD)
                      </strong>
                    ) : (
                      <strong className="text-slate-400 font-mono font-bold">— (Dalam Proses)</strong>
                    )}
                  </div>
                </div>

                <p className="text-xs font-semibold text-[#8c5e18] mt-3">
                  Kelayakan bonus dinilai setelah realisasi akhir bulan terverifikasi.
                </p>
              </div>

              <p className="text-2xs text-slate-500 mt-3 pt-3 border-t border-slate-100">
                Revenue harus paid, tervalidasi, tanpa double attribution, dan tracking konsisten.
              </p>
            </section>
          </div>
        </div>
      )}

      {/* VIEW 1A: LEADS & CHAT BREAKDOWN (6 INDIKATOR DEA) */}
      {activeView === 'leads_breakdown' && (() => {
        const b = activeBreakdown;
        const totalUniqueBuyers = b.newBuyerCount + b.repeatOrderCount;
        const newBuyerPct = totalUniqueBuyers > 0 ? (b.newBuyerCount / totalUniqueBuyers) * 100 : 0;
        const repeatBuyerPct = totalUniqueBuyers > 0 ? (b.repeatOrderCount / totalUniqueBuyers) * 100 : 0;
        const totalBuyerRev = b.newBuyerRevenue + b.repeatOrderRevenue;
        const repeatRevPct = totalBuyerRev > 0 ? (b.repeatOrderRevenue / totalBuyerRev) * 100 : 0;
        const hotLeadsPct = b.totalChats > 0 ? (b.hotLeadsCount / b.totalChats) * 100 : 0;
        const chatToClosingPct = b.totalChats > 0 ? (b.closingCount / b.totalChats) * 100 : 0;

        return (
          <div className="space-y-4">
            {/* Header & Scope Controls */}
            <section className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-card space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                      <PieChart className="w-4 h-4 text-[#127a60]" />
                      Leads &amp; Chat Breakdown (6 Indikator Team Dea)
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-3xs font-semibold border ${
                        isCheckingDb
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-[#127a60] border-emerald-200/80'
                      }`}
                    >
                      <Database className={`w-3 h-3 ${isCheckingDb ? 'animate-pulse' : ''}`} />
                      {isCheckingDb
                        ? 'Mencocokkan Database 348K...'
                        : `Cross-check Database 348K Aktif (${formatNumber(Object.keys(dbPhoneProfiles).length)} cocok)`}
                    </span>
                  </div>
                  <p className="text-2xs text-slate-500 mt-0.5">
                    Memecah seluruh chat &amp; pembeli pada periode terpilih ke 6 tahap: New Buyer, Repeat Order (termasuk pembeli lama marketplace di NocoDB 348K), Hot Leads, Closing, Paid, dan After Sales.
                  </p>
                </div>

                {/* Scope Switcher */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80 self-start lg:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => setBreakdownScope('all')}
                    className={`px-3 py-1.5 rounded-lg text-2xs font-semibold transition ${
                      breakdownScope === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semua WA Commerce
                  </button>
                  <button
                    type="button"
                    onClick={() => setBreakdownScope('happiness')}
                    className={`px-3 py-1.5 rounded-lg text-2xs font-semibold transition ${
                      breakdownScope === 'happiness'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Khusus Happiness (Non-Ads)
                  </button>
                </div>
              </div>

              {/* Mini Funnel Flow Strip */}
              <div className="flex flex-wrap items-center gap-2 text-2xs bg-slate-50/90 border border-slate-200/70 rounded-xl px-3.5 py-2.5">
                <span className="font-semibold text-slate-700">Alur Konversi:</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 font-semibold text-slate-800 tabular-nums">
                  Total Chat: {formatNumber(b.totalChats)}
                </span>
                <span className="text-slate-400">→</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 font-semibold text-amber-800 tabular-nums">
                  Hot Leads: {formatNumber(b.hotLeadsCount)} ({formatPercent(hotLeadsPct / 100, 1)})
                </span>
                <span className="text-slate-400">→</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 font-semibold text-sky-800 tabular-nums">
                  Closing: {formatNumber(b.closingCount)} ({formatPercent(chatToClosingPct / 100, 1)})
                </span>
                <span className="text-slate-400">→</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 font-semibold text-emerald-800 tabular-nums">
                  Paid: {formatNumber(b.paidCount)} ({formatPercent(b.closingToPaidPct / 100, 1)})
                </span>
                <span className="text-slate-400">→</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 font-semibold text-teal-900 tabular-nums">
                  After Sales: {formatNumber(b.afterSalesCount)} ({formatPercent(b.paidToAfterSalesPct / 100, 1)})
                </span>
              </div>

              {/* 6 Indicator Cards (2x3 grid on desktop) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {/* 1. New Buyer */}
                <button
                  type="button"
                  onClick={() =>
                    setBreakdownFilter(breakdownFilter === 'new_buyer' ? 'all' : 'new_buyer')
                  }
                  className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
                    breakdownFilter === 'new_buyer'
                      ? 'bg-sky-50 border-sky-400 ring-2 ring-sky-200'
                      : 'bg-sky-50/40 border-sky-200/80 hover:bg-sky-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-900">
                      <UserPlus className="w-4 h-4 text-sky-600" />
                      1. New Buyer
                    </span>
                    <span className="text-3xs font-mono font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800">
                      {formatPercent(newBuyerPct / 100, 1)} pembeli
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
                    {formatNumber(b.newBuyerCount)}{' '}
                    <span className="text-xs font-medium text-slate-500">
                      orang ({formatNumber(b.newBuyerOrders)} order)
                    </span>
                  </div>
                  <div className="text-2xs font-semibold text-sky-800 mt-1 tabular-nums">
                    Paid: {formatNumber(b.newBuyerPaidOrders)} order · {formatCurrencyIDR(b.newBuyerRevenue)}
                  </div>
                  <p className="text-3xs text-slate-500 mt-1.5 pt-1.5 border-t border-sky-200/60">
                    Pembeli baru — belum ada riwayat pembelian sebelumnya di database.
                  </p>
                </button>

                {/* 2. Repeat Order */}
                <button
                  type="button"
                  onClick={() =>
                    setBreakdownFilter(breakdownFilter === 'repeat_order' ? 'all' : 'repeat_order')
                  }
                  className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
                    breakdownFilter === 'repeat_order'
                      ? 'bg-violet-50 border-violet-400 ring-2 ring-violet-200'
                      : 'bg-violet-50/40 border-violet-200/80 hover:bg-violet-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-violet-900">
                      <Repeat className="w-4 h-4 text-violet-600" />
                      2. Repeat Order
                    </span>
                    <span className="text-3xs font-mono font-bold px-2 py-0.5 rounded-full bg-violet-100 text-violet-800">
                      {formatPercent(repeatBuyerPct / 100, 1)} pembeli
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
                    {formatNumber(b.repeatOrderCount)}{' '}
                    <span className="text-xs font-medium text-slate-500">
                      orang ({formatNumber(b.repeatOrderOrders)} order)
                    </span>
                  </div>
                  <div className="text-2xs font-semibold text-violet-800 mt-1 tabular-nums flex flex-wrap items-center gap-1.5">
                    <span>
                      Paid: {formatNumber(b.repeatOrderPaidOrders)} · {formatCurrencyIDR(b.repeatOrderRevenue)}
                    </span>
                    {b.crossChannelRepeatCount > 0 && (
                      <span className="text-3xs px-1.5 py-0.5 rounded bg-violet-200/70 text-violet-900 font-bold">
                        {b.crossChannelRepeatCount} Ex-Marketplace
                      </span>
                    )}
                  </div>
                  <p className="text-3xs text-slate-500 mt-1.5 pt-1.5 border-t border-violet-200/60">
                    Sudah pernah beli &amp; tercatat di database (Shopee/TikTok/WA sebelumnya).
                  </p>
                </button>

                {/* 3. Hot Leads */}
                <div className="text-left rounded-2xl p-4 border bg-amber-50/40 border-amber-200/80">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <Flame className="w-4 h-4 text-amber-600" />
                      3. Hot Leads
                    </span>
                    <span className="text-3xs font-mono font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      {formatPercent(hotLeadsPct / 100, 1)} dr chat
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
                    {formatNumber(b.hotLeadsCount)}{' '}
                    <span className="text-xs font-medium text-slate-500">chat hangat</span>
                  </div>
                  <div className="text-2xs font-semibold text-amber-800 mt-1 tabular-nums">
                    Total Chat Masuk: {formatNumber(b.totalChats)} · Lead Baru: {formatNumber(b.leadBaruChats)}
                  </div>
                  <p className="text-3xs text-slate-500 mt-1.5 pt-1.5 border-t border-amber-200/60">
                    Chat berstatus <code className="font-mono text-amber-900">HOT_LEAD</code> di WACommerce pada periode terpilih.
                  </p>
                </div>

                {/* 4. Closing (Format Order) */}
                <button
                  type="button"
                  onClick={() =>
                    setBreakdownFilter(
                      breakdownFilter === 'closing_unpaid' ? 'all' : 'closing_unpaid'
                    )
                  }
                  className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
                    breakdownFilter === 'closing_unpaid'
                      ? 'bg-cyan-50 border-cyan-400 ring-2 ring-cyan-200'
                      : 'bg-cyan-50/40 border-cyan-200/80 hover:bg-cyan-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-900">
                      <ClipboardCheck className="w-4 h-4 text-cyan-700" />
                      4. Closing (Format Order)
                    </span>
                    <span className="text-3xs font-mono font-bold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800">
                      {formatPercent(chatToClosingPct / 100, 1)} dr chat
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
                    {formatNumber(b.closingCount)}{' '}
                    <span className="text-xs font-medium text-slate-500">order terbuat</span>
                  </div>
                  <div className="text-2xs font-semibold text-cyan-900 mt-1 tabular-nums">
                    Paid: {formatNumber(b.paidCount)} · Pending: {formatNumber(b.closingPendingCount)} · Cancel: {formatNumber(b.closingCancelCount)}
                  </div>
                  <p className="text-3xs text-slate-500 mt-1.5 pt-1.5 border-t border-cyan-200/60">
                    Sudah isi format order (masih ada potensi tidak bayar). Klik untuk lihat yg belum bayar.
                  </p>
                </button>

                {/* 5. Paid (Valid Order) */}
                <button
                  type="button"
                  onClick={() =>
                    setBreakdownFilter(breakdownFilter === 'paid' ? 'all' : 'paid')
                  }
                  className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
                    breakdownFilter === 'paid'
                      ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200'
                      : 'bg-emerald-50/40 border-emerald-200/80 hover:bg-emerald-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 text-[#127a60]" />
                      5. Paid (Valid Order)
                    </span>
                    <span className="text-3xs font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      {formatPercent(b.closingToPaidPct / 100, 1)} dr closing
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-emerald-950 mt-1.5 tabular-nums">
                    {formatNumber(b.paidCount)}{' '}
                    <span className="text-xs font-medium text-emerald-700">valid order</span>
                  </div>
                  <div className="text-2xs font-bold text-[#127a60] mt-1 tabular-nums">
                    Omzet Valid: {formatCurrencyIDR(b.paidRevenue)}
                  </div>
                  <p className="text-3xs text-slate-500 mt-1.5 pt-1.5 border-t border-emerald-200/60">
                    Pesanan yang sudah dibayar lunas (status payment PAID).
                  </p>
                </button>

                {/* 6. After Sales (Produk Sampai) */}
                <button
                  type="button"
                  onClick={() =>
                    setBreakdownFilter(breakdownFilter === 'after_sales' ? 'all' : 'after_sales')
                  }
                  className={`text-left rounded-2xl p-4 border transition cursor-pointer ${
                    breakdownFilter === 'after_sales'
                      ? 'bg-teal-50 border-teal-400 ring-2 ring-teal-200'
                      : 'bg-teal-50/40 border-teal-200/80 hover:bg-teal-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-900">
                      <PackageCheck className="w-4 h-4 text-teal-700" />
                      6. After Sales (Sampai)
                    </span>
                    <span className="text-3xs font-mono font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                      {formatPercent(b.paidToAfterSalesPct / 100, 1)} dr paid
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
                    {formatNumber(b.afterSalesCount)}{' '}
                    <span className="text-xs font-medium text-slate-500">paket diterima</span>
                  </div>
                  <div className="text-2xs font-semibold text-teal-800 mt-1 tabular-nums">
                    Nilai: {formatCurrencyIDR(b.afterSalesRevenue)}
                    {b.afterSalesChatCount > 0 && ` · Tag chat AFTER_SALES: ${b.afterSalesChatCount}`}
                  </div>
                  <p className="text-3xs text-slate-500 mt-1.5 pt-1.5 border-t border-teal-200/60">
                    Produk sudah sampai ke customer (order PAID ber-resi ≥ 5 hari kirim).
                  </p>
                </button>
              </div>

              {/* New Buyer vs Repeat Order Ratio Bar */}
              <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-2xs">
                  <span className="font-bold text-slate-800">
                    Komposisi Pembeli: New Buyer vs Repeat Order
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    Kontribusi Omzet Repeat Order:{' '}
                    <strong className="text-violet-800">
                      {formatPercent(repeatRevPct / 100, 1)}
                    </strong>{' '}
                    ({formatCurrencyIDR(b.repeatOrderRevenue)})
                  </span>
                </div>
                <div className="h-3 rounded-full bg-slate-200 overflow-hidden flex">
                  <div
                    style={{ width: `${Math.max(newBuyerPct, totalUniqueBuyers > 0 ? 2 : 0)}%` }}
                    className="bg-sky-500 transition-all"
                    title={`New Buyer: ${b.newBuyerCount} (${newBuyerPct.toFixed(1)}%)`}
                  />
                  <div
                    style={{ width: `${Math.max(repeatBuyerPct, b.repeatOrderCount > 0 ? 2 : 0)}%` }}
                    className="bg-violet-600 transition-all"
                    title={`Repeat Order: ${b.repeatOrderCount} (${repeatBuyerPct.toFixed(1)}%)`}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-3xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" />
                    New Buyer: <strong>{formatNumber(b.newBuyerCount)} orang</strong> ({formatPercent(newBuyerPct / 100, 1)})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-violet-600" />
                    Repeat Order: <strong>{formatNumber(b.repeatOrderCount)} orang</strong> ({formatPercent(repeatBuyerPct / 100, 1)})
                    {b.crossChannelRepeatCount > 0 && ` · ${b.crossChannelRepeatCount} dari Marketplace 348K`}
                  </span>
                </div>
              </div>
            </section>

            {/* Detail Breakdown Table */}
            <section className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/90 shadow-card space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `Semua (${formatNumber(b.items.length)})` },
                      { id: 'new_buyer', label: `New Buyer (${formatNumber(b.newBuyerOrders)})` },
                      { id: 'repeat_order', label: `Repeat Order (${formatNumber(b.repeatOrderOrders)})` },
                      {
                        id: 'closing_unpaid',
                        label: `Belum Bayar (${formatNumber(b.closingPendingCount + b.closingCancelCount)})`,
                      },
                      { id: 'paid', label: `Paid (${formatNumber(b.paidCount)})` },
                      { id: 'after_sales', label: `After Sales (${formatNumber(b.afterSalesCount)})` },
                    ] as { id: BreakdownFilterType; label: string }[]
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setBreakdownFilter(pill.id)}
                      className={`px-2.5 py-1 rounded-lg text-2xs font-semibold border transition cursor-pointer ${
                        breakdownFilter === pill.id
                          ? 'bg-[#127a60] text-white border-[#127a60]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={breakdownSearch}
                    onChange={(e) => setBreakdownSearch(e.target.value)}
                    placeholder="Cari nama, WA, channel, CS..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
                  />
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-[440px]">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 sticky top-0 text-2xs uppercase tracking-wider text-slate-600 font-semibold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Customer &amp; WA</th>
                      <th className="py-2.5 px-3">Kategori Pembeli</th>
                      <th className="py-2.5 px-3">Tahap Funnel</th>
                      <th className="py-2.5 px-3">Campaign &amp; CS</th>
                      <th className="py-2.5 px-3 text-right">Nominal</th>
                      <th className="py-2.5 px-3 text-center">Chat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBreakdownItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400">
                          Tidak ada data order pada filter ini untuk periode terpilih.
                        </td>
                      </tr>
                    ) : (
                      filteredBreakdownItems.slice(0, 80).map((item) => {
                        const stageBadge =
                          item.stage === 'after_sales'
                            ? {
                                label: 'After Sales · Sampai',
                                cls: 'bg-teal-50 text-teal-800 border-teal-200',
                              }
                            : item.stage === 'paid'
                            ? {
                                label: 'Paid (Valid Order)',
                                cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                              }
                            : item.stage === 'closing_cancel'
                            ? {
                                label: 'Closing · Cancel',
                                cls: 'bg-rose-50 text-rose-800 border-rose-200',
                              }
                            : {
                                label: 'Closing · Pending',
                                cls: 'bg-amber-50 text-amber-800 border-amber-200',
                              };

                        return (
                          <tr key={item.orderId} className="hover:bg-slate-50/80 transition">
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900">{item.customerName}</div>
                              <div className="text-3xs font-mono text-slate-500">
                                {item.phone} · {item.dateStr}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              {item.buyerType === 'repeat_order' ? (
                                <div className="flex flex-col items-start gap-0.5">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-3xs font-bold bg-violet-100 text-violet-800 border border-violet-200">
                                    <Repeat className="w-2.5 h-2.5" />
                                    Repeat Order
                                  </span>
                                  <span className="text-3xs text-violet-700 font-medium">
                                    {item.repeatOriginLabel}
                                  </span>
                                </div>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-3xs font-bold bg-sky-100 text-sky-800 border border-sky-200">
                                  <UserPlus className="w-2.5 h-2.5" />
                                  New Buyer
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-3xs font-semibold border ${stageBadge.cls}`}
                              >
                                {stageBadge.label}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="text-2xs font-medium text-slate-800 truncate max-w-[200px]">
                                {item.campaignName}
                              </div>
                              <div className="text-3xs text-slate-500">
                                CS: {item.handledBy} · {item.subChannel}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                              {formatCurrencyIDR(item.amount)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <a
                                href={item.wacommerceChatUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-3xs font-semibold transition"
                                title="Buka riwayat chat di WACommerce"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Chat</span>
                              </a>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {filteredBreakdownItems.length > 80 && (
                <p className="text-3xs text-slate-400 text-right">
                  Menampilkan 80 order terbaru dari {formatNumber(filteredBreakdownItems.length)} order. Gunakan kolom pencarian untuk mencari customer spesifik.
                </p>
              )}
            </section>
          </div>
        );
      })()}

      {/* VIEW 1B: FOLLOW-UP UNPAID PIPELINE (SOP TRI: 3 JAM, 12 JAM, <24 JAM -> CANCEL) */}
      {activeView === 'unpaid_sop' && (
        <section className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-600" />
                Antrean Follow-Up Pesanan Pending · SOP Reminder Tri (3 Jam / 12 Jam / &lt;24 Jam → Cancel)
              </h2>
              <p className="text-2xs text-slate-500 mt-0.5">
                Pantau umur pesanan Pending secara otomatis. Pesanan lewat 24 jam ditandai siap CANCEL sesuai SOP Team Dea.
              </p>
            </div>
            <div className="text-right">
              <span className="text-3xs text-slate-500 block">Total Potensi Omzet Pending</span>
              <strong className="text-sm font-bold text-amber-800 tabular-nums">
                {formatCurrencyIDR(liveDataset.unpaidPipeline.totalPotentialRevenue)} ({liveDataset.unpaidPipeline.totalUnpaid} Order)
              </strong>
            </div>
          </div>

          {/* 4 SOP Stage Filter Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setUnpaidStageFilter(unpaidStageFilter === 'under_3h' ? 'all' : 'under_3h')}
              className={`text-left rounded-xl p-3.5 border transition cursor-pointer ${
                unpaidStageFilter === 'under_3h'
                  ? 'bg-sky-50 border-sky-400 ring-2 ring-sky-200'
                  : 'bg-sky-50/40 border-sky-200/70 hover:bg-sky-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-2xs font-bold text-sky-800">Tahap 1: &lt; 3 Jam</span>
                <span className="text-3xs font-mono px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">Follow-Up 1</span>
              </div>
              <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {liveDataset.unpaidPipeline.under3hCount} Order
              </div>
              <p className="text-3xs text-slate-600 mt-0.5">Konfirmasi pesanan &amp; kirim rekening</p>
            </button>

            <button
              type="button"
              onClick={() => setUnpaidStageFilter(unpaidStageFilter === '3h_to_12h' ? 'all' : '3h_to_12h')}
              className={`text-left rounded-xl p-3.5 border transition cursor-pointer ${
                unpaidStageFilter === '3h_to_12h'
                  ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-200'
                  : 'bg-amber-50/40 border-amber-200/70 hover:bg-amber-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-2xs font-bold text-amber-800">Tahap 2: 3 – 12 Jam</span>
                <span className="text-3xs font-mono px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Follow-Up 2</span>
              </div>
              <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {liveDataset.unpaidPipeline.between3And12hCount} Order
              </div>
              <p className="text-3xs text-slate-600 mt-0.5">Reminder transfer &amp; info stok aman</p>
            </button>

            <button
              type="button"
              onClick={() => setUnpaidStageFilter(unpaidStageFilter === '12h_to_24h' ? 'all' : '12h_to_24h')}
              className={`text-left rounded-xl p-3.5 border transition cursor-pointer ${
                unpaidStageFilter === '12h_to_24h'
                  ? 'bg-orange-50 border-orange-400 ring-2 ring-orange-200'
                  : 'bg-orange-50/40 border-orange-200/70 hover:bg-orange-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-2xs font-bold text-orange-800">Tahap 3: 12 – 24 Jam</span>
                <span className="text-3xs font-mono px-1.5 py-0.5 rounded bg-orange-100 text-orange-800">Final Call</span>
              </div>
              <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                {liveDataset.unpaidPipeline.between12And24hCount} Order
              </div>
              <p className="text-3xs text-slate-600 mt-0.5">Peringatan terakhir sebelum 24 jam</p>
            </button>

            <button
              type="button"
              onClick={() => setUnpaidStageFilter(unpaidStageFilter === 'over_24h_cancel' ? 'all' : 'over_24h_cancel')}
              className={`text-left rounded-xl p-3.5 border transition cursor-pointer ${
                unpaidStageFilter === 'over_24h_cancel'
                  ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-200'
                  : 'bg-rose-50/40 border-rose-200/70 hover:bg-rose-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-2xs font-bold text-rose-800">Tahap 4: &gt; 24 Jam</span>
                <span className="text-3xs font-mono px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">Siap CANCEL</span>
              </div>
              <div className="text-xl font-bold text-rose-900 mt-1 tabular-nums">
                {liveDataset.unpaidPipeline.over24hCancelCount} Order
              </div>
              <p className="text-3xs text-rose-700 mt-0.5">Lewat batas 24 jam — rekomendasi cancel</p>
            </button>
          </div>

          {unpaidStageFilter !== 'all' && (
            <div className="flex items-center justify-between bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 text-2xs">
              <span>Menampilkan filter tahap: <strong>{unpaidStageFilter.replace(/_/g, ' ')}</strong> ({filteredUnpaidItems.length} order)</span>
              <button
                type="button"
                onClick={() => setUnpaidStageFilter('all')}
                className="text-emerald-700 font-semibold underline cursor-pointer"
              >
                Tampilkan Semua Tahap
              </button>
            </div>
          )}

          {/* Unpaid Orders Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-[420px]">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 sticky top-0 text-2xs uppercase tracking-wider text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Order &amp; Campaign</th>
                  <th className="py-2.5 px-3">Customer &amp; CS</th>
                  <th className="py-2.5 px-3">Status SOP &amp; Umur</th>
                  <th className="py-2.5 px-3 text-right">Nominal</th>
                  <th className="py-2.5 px-3 text-center">Aksi Cepat (WA / WACommerce)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUnpaidItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      Tidak ada pesanan Pending pada tahap filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredUnpaidItems.slice(0, 50).map((item) => {
                    const badgeColor =
                      item.stage === 'under_3h'
                        ? 'bg-sky-50 text-sky-800 border-sky-200'
                        : item.stage === '3h_to_12h'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : item.stage === '12h_to_24h'
                        ? 'bg-orange-50 text-orange-800 border-orange-200'
                        : 'bg-rose-100 text-rose-900 border-rose-300';
                    const ageLabel =
                      item.ageHours < 1
                        ? `${Math.round(item.ageHours * 60)} menit`
                        : item.ageHours < 48
                        ? `${item.ageHours.toFixed(1)} jam`
                        : `${Math.floor(item.ageHours / 24)} hari`;

                    return (
                      <tr key={item.orderId} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-semibold text-slate-900 text-2xs">{item.orderId}</div>
                          <div className="text-3xs text-emerald-700 font-medium truncate max-w-[200px]" title={item.campaignName}>
                            {item.campaignName}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-800">{item.customerName}</div>
                          <div className="text-3xs text-slate-500 font-mono">
                            {item.phone} · CS {item.handledBy}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-3xs font-bold border ${badgeColor}`}>
                            {item.stage === 'over_24h_cancel' && <AlertTriangle className="w-3 h-3" />}
                            {item.stageLabel}
                          </span>
                          <div className="text-3xs text-slate-500 mt-0.5">
                            Umur: <strong>{ageLabel}</strong> — {item.recommendedAction}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                          {formatCurrencyIDR(item.amount)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            {item.whatsappUrl && (
                              <a
                                href={item.whatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-3xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition"
                                title="Kirim pesan reminder otomatis sesuai SOP jam via WhatsApp"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>Follow-Up WA</span>
                              </a>
                            )}
                            <a
                              href={item.wacommerceChatUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-3xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition"
                              title="Buka inbox chat customer ini langsung di WACommerce"
                            >
                              <span>WACommerce</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* VIEW 2: TRAFFIC DAY BY DAY (REQ TRI) */}
      {activeView === 'daily' && (
        <section className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[#127a60]" />
                Traffic Day by Day ({formatDateWIB(startDate)} – {formatDateWIB(endDate)})
              </h2>
              <p className="text-2xs text-slate-500 mt-0.5">
                Dinamika harian penjualan, order masuk, dan status pending ({filteredDailyTraffic.length} hari aktif).
              </p>
            </div>

            {/* Metric Switcher */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setDailyMetric('revenue')}
                className={`px-2.5 py-1 text-2xs font-semibold rounded-md transition ${
                  dailyMetric === 'revenue' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Penjualan (Rp)
              </button>
              <button
                type="button"
                onClick={() => setDailyMetric('chats')}
                className={`px-2.5 py-1 text-2xs font-semibold rounded-md transition ${
                  dailyMetric === 'chats' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Order Masuk
              </button>
              <button
                type="button"
                onClick={() => setDailyMetric('leads')}
                className={`px-2.5 py-1 text-2xs font-semibold rounded-md transition ${
                  dailyMetric === 'leads' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pending
              </button>
              <button
                type="button"
                onClick={() => setDailyMetric('aov')}
                className={`px-2.5 py-1 text-2xs font-semibold rounded-md transition ${
                  dailyMetric === 'aov' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                AOV
              </button>
            </div>
          </div>

          {/* SVG Bar Chart Visualization */}
          <div className="bg-slate-50/70 rounded-xl p-4 border border-slate-200/80">
            {filteredDailyTraffic.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Tidak ada data traffic pada rentang tanggal yang dipilih. Silakan pilih rentang periode lain.
              </div>
            ) : (
              <div className="h-44 w-full flex items-end gap-1 sm:gap-1.5 pt-6 pb-2">
                {filteredDailyTraffic.map((d) => {
                  const val =
                    dailyMetric === 'revenue'
                      ? d.revenue
                      : dailyMetric === 'chats'
                      ? d.chats
                      : dailyMetric === 'leads'
                      ? d.leads
                      : d.aov;
                  const heightPct = dailyMaxVal > 0 ? (val / dailyMaxVal) * 100 : 0;
                  const isSpike = !!d.highlight;

                  return (
                    <div
                      key={d.date}
                      className="flex-1 h-full flex flex-col justify-end items-center group relative cursor-pointer"
                    >
                      {/* Tooltip on Hover */}
                      <div className="absolute bottom-full mb-2 hidden group-hover:flex flex-col items-center z-30 pointer-events-none w-44">
                        <div className="bg-slate-900 text-white text-3xs rounded-lg p-2 shadow-xl border border-slate-700 leading-tight">
                          <div className="font-bold text-amber-300 mb-0.5">{d.date}</div>
                          {d.highlight && <div className="text-emerald-300 font-semibold mb-1">{d.highlight}</div>}
                          <div>Omzet: <strong className="tabular-nums">{formatCurrencyIDR(d.revenue)}</strong></div>
                          <div>Order Masuk: <strong className="tabular-nums">{d.chats}</strong> · Pending: <strong className="tabular-nums">{d.leads}</strong></div>
                          <div>Paid: <strong className="tabular-nums">{d.paid}</strong> · AOV: <strong className="tabular-nums">{formatCurrencyIDR(d.aov)}</strong></div>
                        </div>
                        <div className="w-2 h-2 bg-slate-900 rotate-45 -mt-1" />
                      </div>

                      {/* Bar */}
                      <div
                        style={{ height: `${Math.max(heightPct, 6)}%` }}
                        className={`w-full rounded-t-sm transition-all ${
                          isSpike
                            ? 'bg-amber-500 hover:bg-amber-600'
                            : dailyMetric === 'revenue'
                            ? 'bg-[#127a60] hover:bg-emerald-700'
                            : dailyMetric === 'chats'
                            ? 'bg-sky-600 hover:bg-sky-700'
                            : dailyMetric === 'leads'
                            ? 'bg-purple-600 hover:bg-purple-700'
                            : 'bg-indigo-600 hover:bg-indigo-700'
                        }`}
                      />
                      <span className="text-[10px] text-slate-500 mt-1 font-mono">
                        {d.date.slice(8)}/{d.date.slice(5, 7)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between text-2xs text-slate-500 pt-2 border-t border-slate-200">
              <span className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#127a60]" /> Nilai Harian Reguler
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 ml-2" /> Puncak Kampanye / Spike Event
              </span>
              <span>Total Periode: {formatCurrencyIDR(grandTotals.revenue)} ({grandTotals.chats} Order Masuk · {grandTotals.leads} Pending · {grandTotals.paid} Paid)</span>
            </div>
          </div>

          {/* Daily Table Summary */}
          <div className="overflow-x-auto max-h-72 border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 sticky top-0 text-2xs uppercase tracking-wider text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Tanggal</th>
                  <th className="py-2.5 px-3">Highlight Kampanye</th>
                  <th className="py-2.5 px-3 text-right">Order Masuk</th>
                  <th className="py-2.5 px-3 text-right">Pending</th>
                  <th className="py-2.5 px-3 text-right">Paid Orders</th>
                  <th className="py-2.5 px-3 text-right">AOV</th>
                  <th className="py-2.5 px-3 text-right">Penjualan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDailyTraffic.map((d) => (
                  <tr key={d.date} className={`hover:bg-slate-50/80 transition ${d.highlight ? 'bg-amber-50/30' : ''}`}>
                    <td className="py-2 px-3 font-mono font-medium text-slate-800">{d.date}</td>
                    <td className="py-2 px-3">
                      {d.highlight ? (
                        <span className="inline-flex items-center gap-1 text-3xs font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                          {d.highlight}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-3xs">—</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums">{d.chats}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{d.leads}</td>
                    <td className="py-2 px-3 text-right tabular-nums font-semibold text-emerald-700">{d.paid}</td>
                    <td className="py-2 px-3 text-right tabular-nums">{formatCurrencyIDR(d.aov)}</td>
                    <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900">{formatCurrencyIDR(d.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* VIEW 3: AFTER-SALES & UPSELL WACOMMERCE (REQ TRI) */}
      {activeView === 'aftersales' && (
        <section className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <Package className="w-4 h-4 text-purple-700" />
                After-Sales Pipeline &amp; Upselling (WACommerce)
              </h2>
              <p className="text-2xs text-slate-500 mt-0.5">
                Maintain pesanan aktif via WACommerce: edukasi resi paket + penawaran promo repeat order.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-2xs text-slate-600 font-medium">Filter Paket:</span>
              <select
                aria-label="Filter Status Paket After-Sales"
                value={aftersalesFilter}
                onChange={(e) => setAftersalesFilter(e.target.value as any)}
                className="py-1 px-2.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60]"
              >
                <option value="all">Semua Status ({aftersalesData.totalTickets})</option>
                <option value="akan_dikirim">Akan Dikirim ({aftersalesData.akanDikirimCount})</option>
                <option value="sedang_dikirim">Sedang Dikirim ({aftersalesData.sedangDikirimCount})</option>
                <option value="sudah_diterima">Sudah Diterima ({aftersalesData.sudahDiterimaCount})</option>
              </select>
            </div>
          </div>

          {/* After-Sales Funnel Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-purple-50/60 rounded-xl p-3.5 border border-purple-100">
              <span className="text-2xs text-purple-800 font-semibold block">Total Paket Dimaintain</span>
              <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                {aftersalesData.totalTickets} Paket
              </div>
              <p className="text-3xs text-slate-600 mt-0.5">Pesanan aktif di sistem WACommerce</p>
            </div>

            <div className="bg-blue-50/60 rounded-xl p-3.5 border border-blue-100">
              <span className="text-2xs text-blue-800 font-semibold block">Ditawari Promo Baru</span>
              <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                {aftersalesData.offeredPromoCount} Cust
              </div>
              <p className="text-3xs text-slate-600 mt-0.5">
                {aftersalesData.totalTickets > 0
                  ? `${((aftersalesData.offeredPromoCount / aftersalesData.totalTickets) * 100).toFixed(1)}%`
                  : '0%'}{' '}
                tingkat follow-up penawaran
              </p>
            </div>

            <div className="bg-emerald-50/60 rounded-xl p-3.5 border border-emerald-100">
              <span className="text-2xs text-emerald-800 font-semibold block">Closing Repeat Won (Upsell)</span>
              <div className="text-lg font-bold text-emerald-800 mt-0.5 tabular-nums">
                {aftersalesData.upsellClosingCount} Closing
              </div>
              <p className="text-3xs text-emerald-700 mt-0.5">
                Konversi: <strong className="font-semibold">{formatPercent(aftersalesData.upsellConversionPct / 100, 1)}</strong>
              </p>
            </div>

            <div className="bg-amber-50/60 rounded-xl p-3.5 border border-amber-100">
              <span className="text-2xs text-amber-800 font-semibold block">Omzet Hasil Upsell</span>
              <div className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums">
                {formatCurrencyIDR(aftersalesData.totalUpsellRevenue)}
              </div>
              <p className="text-3xs text-slate-600 mt-0.5">AOV Repeat: {formatCurrencyIDR(aftersalesData.upsellAov)}</p>
            </div>
          </div>

          {/* Active Ticket Log Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-2xs uppercase tracking-wider text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">No. Order / Tiket</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Respon Upsell / Penawaran Promo</th>
                  <th className="py-2.5 px-3 text-right">Nilai Closing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTickets.map((t) => {
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{t.orderNumber}</div>
                        <span className="text-3xs text-slate-400 font-mono">{t.id} · {t.lastUpdated}</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-medium text-slate-800">{t.customerName}</span>
                        <div className="text-3xs text-slate-500">{t.channel}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        {t.upsellStatus === 'closing' ? (
                          <div>
                            <span className="inline-flex items-center gap-1 text-3xs font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Closing Promo Baru
                            </span>
                            <div className="text-3xs text-slate-600 mt-0.5">{t.upsellCampaign}</div>
                          </div>
                        ) : t.upsellStatus === 'followup' ? (
                          <span className="inline-flex items-center gap-1 text-3xs font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                            <Clock className="w-3 h-3 text-blue-600" /> Dalam Follow-up
                          </span>
                        ) : (
                          <span className="text-slate-400 text-3xs">Belum Berminat</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                        {t.upsellRevenue > 0 ? (
                          <span className="text-emerald-700">{formatCurrencyIDR(t.upsellRevenue)}</span>
                        ) : (
                          <span className="text-slate-400 font-normal">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* VIEW 4: RUBRIC & 10 INDIKATOR KPI */}
      {activeView === 'rubric' && (
        <section className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-[#127a60]" />
                Perbandingan &amp; Target KPI (10 Indikator)
              </h2>
              <p className="text-2xs text-slate-500 mt-0.5">
                Skema penilaian performa Tri Customer Happiness sesuai Brief Panduan Operasional.
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-2xs font-semibold bg-[#e6f4ee] text-[#127a60] border border-emerald-200">
              Skema November · Usulan
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-600 text-2xs uppercase tracking-wider font-semibold border-b border-slate-200">
                <tr>
                  <th scope="col" className="py-3 px-4">Komponen</th>
                  <th scope="col" className="py-3 px-3 text-right">Bobot</th>
                  <th scope="col" className="py-3 px-3">Baseline Oktober</th>
                  <th scope="col" className="py-3 px-3">Target November</th>
                  <th scope="col" className="py-3 px-3 text-right">Actual Nov</th>
                  <th scope="col" className="py-3 px-4 text-right">Skor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-3 px-4 font-bold text-slate-900">Revenue Attribution</td>
                  <td className="py-3 px-3 text-right font-medium tabular-nums">30%</td>
                  <td className="py-3 px-3 tabular-nums">{formatCurrencyIDR(53275260)}</td>
                  <td className="py-3 px-3 tabular-nums">{formatCurrencyIDR(53275260)}</td>
                  <td className="py-3 px-3 text-right font-bold text-[#127a60] tabular-nums">
                    {isLiveConnected ? formatCurrencyIDR(liveDataset.novemberActuals.revenue) : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-slate-700">
                    {isLiveConnected
                      ? `${Math.min(100, Math.round((liveDataset.novemberActuals.revenue / 53275260) * 100))}%`
                      : '—'}
                  </td>
                </tr>
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-3 px-4 font-bold text-slate-900">Traffic Acquisition</td>
                  <td className="py-3 px-3 text-right font-medium tabular-nums">20%</td>
                  <td className="py-3 px-3">448 chats*</td>
                  <td className="py-3 px-3">448 unique chats valid</td>
                  <td className="py-3 px-3 text-right font-bold text-[#127a60] tabular-nums">
                    {isLiveConnected ? `${liveDataset.novemberActuals.chats} order/chat` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-slate-700">
                    {isLiveConnected
                      ? `${Math.min(100, Math.round((liveDataset.novemberActuals.chats / 448) * 100))}%`
                      : '—'}
                  </td>
                </tr>
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-3 px-4 font-bold text-slate-900">Total Campaign</td>
                  <td className="py-3 px-3 text-right font-medium tabular-nums">20%</td>
                  <td className="py-3 px-3">28 entri*</td>
                  <td className="py-3 px-3">28 campaign valid</td>
                  <td className="py-3 px-3 text-right font-bold text-[#127a60] tabular-nums">
                    {isLiveConnected ? `${liveDataset.novemberActuals.campaignsCount} campaign` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-slate-700">
                    {isLiveConnected
                      ? `${Math.min(100, Math.round((liveDataset.novemberActuals.campaignsCount / 28) * 100))}%`
                      : '—'}
                  </td>
                </tr>
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-3 px-4 font-bold text-slate-900">Paid Promote</td>
                  <td className="py-3 px-3 text-right font-medium tabular-nums">20%</td>
                  <td className="py-3 px-3 text-slate-500">Belum terpisah</td>
                  <td className="py-3 px-3 font-semibold text-[#127a60]">ROAS 1,5×</td>
                  <td className="py-3 px-3 text-right text-slate-400 font-mono">—</td>
                  <td className="py-3 px-4 text-right text-slate-400 font-mono">—</td>
                </tr>
                <tr className="hover:bg-slate-50/60 transition">
                  <td className="py-3 px-4 font-bold text-slate-900">Engagement &amp; Activation</td>
                  <td className="py-3 px-3 text-right font-medium tabular-nums">10%</td>
                  <td className="py-3 px-3 text-slate-500">Belum tersedia</td>
                  <td className="py-3 px-3">100% rencana disetujui</td>
                  <td className="py-3 px-3 text-right text-slate-400 font-mono">—</td>
                  <td className="py-3 px-4 text-right text-slate-400 font-mono">—</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* 10 Detailed Rubric Table */}
          <div className="bg-slate-50/70 rounded-xl border border-slate-200/80 p-3.5 mt-3">
            <h3 className="text-xs font-bold text-slate-900 mb-2">Rincian Kebutuhan Data 10 Indikator</h3>
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="text-2xs uppercase tracking-wider text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th scope="col" className="py-2 px-3">Indikator</th>
                  <th scope="col" className="py-2 px-3 text-right">Bobot</th>
                  <th scope="col" className="py-2 px-3">Data Penilaian yang Dibutuhkan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60">
                {HAPPINESS_10_INDICATORS.map((ind, i) => (
                  <tr key={i} className="hover:bg-white/80 transition">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{ind.name}</td>
                    <td className="py-2.5 px-3 text-right font-medium tabular-nums">{ind.bobotPct}%</td>
                    <td className="py-2.5 px-3 text-slate-600 text-xs">{ind.dataRequirements}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 5. Performa Campaign Table Panel with Sub-Channel Filter, AOV, Pager & Detail Drawer */}
      <section className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-card" id="hp-campaign-section">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">Performa Seluruh Campaign</h2>
            <p className="text-2xs text-slate-500 mt-0.5">
              Menampilkan {filteredRows.length} campaign · Termasuk metrik AOV &amp; Sub-Channel
            </p>
          </div>

          {/* Sub-Channel Filter */}
          <div className="flex items-center gap-2">
            <label htmlFor="hp-channel-filter" className="text-xs text-slate-600 font-medium">
              Sub-Channel:
            </label>
            <select
              id="hp-channel-filter"
              value={selectedSubChannel}
              onChange={(e) => {
                setSelectedSubChannel(e.target.value as any);
                setPage(0);
                setSelectedCampaignId(null);
              }}
              className="py-1.5 px-3 text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
            >
              <option value="all">Semua Sub-Channel ({periodCampaigns.length})</option>
              <option value="ScentplusClub">
                ScentplusClub / SC ({periodCampaigns.filter((r) => r.subChannel === 'ScentplusClub').length})
              </option>
              <option value="Instagram">
                Instagram ({periodCampaigns.filter((r) => r.subChannel === 'Instagram').length})
              </option>
              <option value="Threads">
                Threads ({periodCampaigns.filter((r) => r.subChannel === 'Threads').length})
              </option>
              <option value="TikTok">
                TikTok ({periodCampaigns.filter((r) => r.subChannel === 'TikTok').length})
              </option>
              <option value="StoryWA">
                Story WA ({periodCampaigns.filter((r) => r.subChannel === 'StoryWA').length})
              </option>
            </select>
          </div>
        </div>

        {/* Keterangan Transparansi Data WACommerce vs Dashboard (Poin 4 & 7 Meeting Team Dea) */}
        <div className="mb-3.5 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-2xs text-slate-600">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-[#127a60] shrink-0 mt-0.5" />
            <div>
              <strong className="text-slate-800">Keterangan Sinkronisasi WACommerce:</strong> Data ditarik live dari server WACommerce (Gross, cutoff 23:59 WIB). Baris <em>Meta Ads</em> ({liveDataset.excludedNote.metaAdsCount} order) dan <em>Tanpa Attribution</em> ({liveDataset.excludedNote.tanpaAttrCount} order) disembunyikan dari tabel ini sesuai SOP agar fokus pada campaign resmi. Selisih tipis 1–2 order dengan layar atribusi WACommerce wajar terjadi karena perbedaan cutoff tanggal klik bot vs tanggal pembuatan invoice CS.
            </div>
          </div>
        </div>

        {/* Campaign Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50/90 text-slate-600 text-2xs uppercase tracking-wider font-semibold border-b border-slate-200/90">
              <tr>
                <th scope="col" className="py-3 px-3">ID</th>
                <th scope="col" className="py-3 px-4">Nama Campaign</th>
                <th scope="col" className="py-3 px-3">Sub-Channel</th>
                <th scope="col" className="py-3 px-3">Jadwal</th>
                <th scope="col" className="py-3 px-3 text-right" title="Jumlah order/invoice yang dibuat CS di WACommerce (Paid + Unpaid). Bukan jumlah chat masuk.">Order Masuk</th>
                <th scope="col" className="py-3 px-3 text-right" title="Order berstatus PENDING (belum closing).">Pending</th>
                <th scope="col" className="py-3 px-3 text-right">Paid</th>
                <th scope="col" className="py-3 px-3 text-right">AOV</th>
                <th scope="col" className="py-3 px-4 text-right" title="Gross: total pembayaran termasuk ongkir, sama dengan WACommerce.">Revenue (Gross)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRows.map((r) => {
                const isSelected = selectedCampaignId === r.id;
                return (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedCampaignId(isSelected ? null : r.id)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? 'bg-emerald-50/80 font-medium'
                        : 'hover:bg-slate-50/60'
                    }`}
                  >
                    <td className="py-3 px-3 font-mono text-slate-400 text-3xs">#{r.id}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900 max-w-[220px] truncate" title={r.name}>
                      {r.name}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded text-3xs font-semibold border ${getSubChannelBadge(r.subChannel)}`}>
                        {r.subChannel}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-500 text-3xs">
                      {r.schedule ? r.schedule : <span className="text-slate-400">Berkelanjutan</span>}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">{r.chats}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{r.leads}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-emerald-700">{r.paid}</td>
                    <td className="py-3 px-3 text-right tabular-nums text-indigo-700 font-medium">
                      {r.aov > 0 ? formatCurrencyIDR(r.aov) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                      {formatCurrencyIDR(r.revenue)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-slate-50/80 text-slate-900 font-bold text-xs border-t border-slate-200">
              <tr>
                <td colSpan={4} className="py-3 px-4 text-left">
                  Total {selectedSubChannel === 'all' ? 'Seluruh Campaign' : selectedSubChannel}
                </td>
                <td className="py-3 px-3 text-right tabular-nums">{filteredTotals.chats}</td>
                <td className="py-3 px-3 text-right tabular-nums">{filteredTotals.leads}</td>
                <td className="py-3 px-3 text-right tabular-nums text-emerald-800">{filteredTotals.paid}</td>
                <td className="py-3 px-3 text-right tabular-nums text-indigo-800">{formatCurrencyIDR(filteredTotals.aov)}</td>
                <td className="py-3 px-4 text-right tabular-nums text-[#127a60]">{formatCurrencyIDR(filteredTotals.revenue)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Pager */}
        <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-100 text-xs text-slate-600">
          <span>
            Halaman {currentPage + 1} dari {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="px-2.5 py-1 text-xs font-semibold rounded bg-slate-50 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-200"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="px-2.5 py-1 text-xs font-semibold rounded bg-slate-50 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-200"
            >
              Selanjutnya
            </button>
          </div>
        </div>

        {/* Selected Campaign Drawer Detail */}
        {selectedCampaign && (
          <div className="mt-4 p-4 bg-emerald-50/50 rounded-xl border border-emerald-200/80 relative">
            <button
              type="button"
              aria-label="Tutup detail campaign"
              onClick={() => setSelectedCampaignId(null)}
              className="absolute top-3 right-3 text-slate-400 hover:text-slate-700 p-1 rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 mb-2">
              <span className={`px-2 py-0.5 rounded text-3xs font-bold border ${getSubChannelBadge(selectedCampaign.subChannel)}`}>
                {selectedCampaign.subChannel}
              </span>
              <h3 className="text-sm font-bold text-slate-900">{selectedCampaign.name}</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs mt-3 pt-3 border-t border-emerald-200/60">
              <div>
                <span className="text-slate-500 text-3xs block">Revenue:</span>
                <strong className="text-slate-900 font-bold">{formatCurrencyIDR(selectedCampaign.revenue)}</strong>
              </div>
              <div>
                <span className="text-slate-500 text-3xs block">AOV:</span>
                <strong className="text-indigo-700 font-bold">{selectedCampaign.aov > 0 ? formatCurrencyIDR(selectedCampaign.aov) : '—'}</strong>
              </div>
              <div>
                <span className="text-slate-500 text-3xs block">Paid Orders:</span>
                <strong className="text-emerald-700 font-bold">{selectedCampaign.paid}</strong>
              </div>
              <div>
                <span className="text-slate-500 text-3xs block">Order Masuk / Pending:</span>
                <strong className="text-slate-900 font-bold">{selectedCampaign.chats} / {selectedCampaign.leads}</strong>
              </div>
              <div>
                <span className="text-slate-500 text-3xs block">Jadwal:</span>
                <span className="text-slate-700 font-mono text-3xs">{selectedCampaign.schedule || 'Berkelanjutan'}</span>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
