import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Database,
  Search,
  RefreshCw,
  Award,
  Flame,
  Users,
  Calendar,
  MapPin,
  Sparkles,
  ShoppingBag,
  Copy,
  Check,
  MessageCircle,
  Download,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  AlertCircle,
  CloudDownload,
  CheckCircle2,
  X,
  Fingerprint,
  Layers,
  CalendarClock,
} from 'lucide-react';
import {
  MarketplaceCustomerRecord,
  TahunFilter,
  TierFilter,
  BuyerTypeFilter,
  LifecycleFilter,
  SortOption,
  MASTER_DB_STATS,
  INDONESIA_PROVINCES,
  POPULAR_VARIANTS,
  MARKETPLACE_OPTIONS,
  WacommerceSyncStatus,
  queryMarketplaceCustomers,
  fetchWacommerceSyncStatus,
  triggerWacommercePaidSync,
  getCustomerStatusTags,
  buildWaDraftMessage,
} from '../services/marketplaceService';
import {
  CdpOverviewResponse,
  fetchCdpOverview,
  triggerCdpSync,
} from '../services/cdpService';
import { Customer360Drawer } from './Customer360Drawer';
import { LiveChatIntent } from '../types';
import { formatCurrencyIDR, formatNumber, formatDateWIB } from '../utils/formatters';

interface MasterDatabaseModuleProps {
  onOpenInLiveChat?: (intent: LiveChatIntent) => void;
}

export const MasterDatabaseModule: React.FC<MasterDatabaseModuleProps> = ({
  onOpenInLiveChat,
}) => {
  // Server-side query state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [tahun, setTahun] = useState<TahunFilter>('all');
  const [tier, setTier] = useState<TierFilter>('all');
  const [buyerType, setBuyerType] = useState<BuyerTypeFilter>('all');
  const [lifecycle, setLifecycle] = useState<LifecycleFilter>('all');
  const [marketplace, setMarketplace] = useState<string>('all');
  const [provinsi, setProvinsi] = useState<string>('all');
  const [varian, setVarian] = useState<string>('all');
  const [customVarian, setCustomVarian] = useState<string>('');
  const [sort, setSort] = useState<SortOption>('-Total Belanja Rp');
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(25);

  // Live response state
  const [records, setRecords] = useState<MarketplaceCustomerRecord[]>([]);
  const [totalRows, setTotalRows] = useState<number>(MASTER_DB_STATS.totalUniqueCustomers);
  const [syncedAt, setSyncedAt] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Selection & UI helpers
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // WA Commerce PAID Auto-Sync state
  const [syncStatus, setSyncStatus] = useState<WacommerceSyncStatus | null>(null);
  const [isSyncingWa, setIsSyncingWa] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<{
    tone: 'emerald' | 'rose';
    text: string;
  } | null>(null);

  // CDP Sprint 1 Foundation & Customer 360° Drawer state
  const [cdpOverview, setCdpOverview] = useState<CdpOverviewResponse | null>(null);
  const [showRefillRadar, setShowRefillRadar] = useState<boolean>(false);
  const [selected360, setSelected360] = useState<{ phone: string; name: string } | null>(null);

  const liveTotalCustomers =
    syncStatus?.liveTotals?.totalCustomers || MASTER_DB_STATS.totalUniqueCustomers;
  const liveActive2026 =
    syncStatus?.liveTotals?.active2026 || MASTER_DB_STATS.active2026;

  const loadSyncStatus = useCallback(async () => {
    try {
      const [st, cdp] = await Promise.all([
        fetchWacommerceSyncStatus().catch(() => null),
        fetchCdpOverview().catch(() => null),
      ]);
      if (st?.ok) setSyncStatus(st);
      if (cdp?.ok) setCdpOverview(cdp);
    } catch {
      // Non-fatal background check
    }
  }, []);

  useEffect(() => {
    loadSyncStatus();
  }, [loadSyncStatus]);

  const handleSyncWacommerce = async () => {
    setIsSyncingWa(true);
    setSyncNotice(null);
    try {
      const [res] = await Promise.all([
        triggerWacommercePaidSync(),
        triggerCdpSync().catch(() => null),
      ]);
      fetchCdpOverview()
        .then((cdp) => {
          if (cdp?.ok) setCdpOverview(cdp);
        })
        .catch(() => {});
      const newOrders = Number(res.newOrders || 0);
      const newCust = Number(res.newCustomers || 0);
      const updCust = Number(res.updatedCustomers || 0);

      if (newOrders > 0) {
        setSyncNotice({
          tone: 'emerald',
          text: `Sync WA Commerce (PAID) selesai! +${formatNumber(newOrders)} order baru masuk (+${formatNumber(newCust)} customer baru, ${formatNumber(updCust)} customer diperbarui).`,
        });
      } else {
        setSyncNotice({
          tone: 'emerald',
          text: 'Semua order PAID WA Commerce sudah up-to-date di Customer Profiling (0 order baru).',
        });
      }

      setSyncStatus((prev) => ({
        ok: true,
        configured: true,
        lastSyncAt: res.lastSyncAt || res.syncedAt || new Date().toISOString(),
        syncedOrderCount: Number(res.totalSyncedOrders ?? res.syncedOrderCount ?? prev?.syncedOrderCount ?? 0),
        lastSummary: prev?.lastSummary || null,
        liveTotals: res.liveTotals || prev?.liveTotals,
      }));
      await loadData();
    } catch (err: unknown) {
      setSyncNotice({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Gagal sinkronisasi WA Commerce.',
      });
    } finally {
      setIsSyncingWa(false);
    }
  };

  const abortRef = useRef<AbortController | null>(null);

  // Debounce search input (400ms)
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(0);
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const effectiveVarian = customVarian.trim() ? customVarian.trim() : varian;

  const loadData = useCallback(async () => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await queryMarketplaceCustomers(
        {
          page,
          pageSize,
          sort,
          tahun,
          tier,
          buyerType,
          lifecycle,
          marketplace,
          provinsi,
          varian: effectiveVarian,
          q: debouncedQuery,
        },
        controller.signal
      );
      setRecords(res.records);
      setTotalRows(res.totalRows);
      setSyncedAt(res.syncedAt);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memuat data dari Master Database NocoDB'
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, sort, tahun, tier, buyerType, lifecycle, marketplace, provinsi, effectiveVarian, debouncedQuery]);

  useEffect(() => {
    loadData();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [loadData]);

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedQuery('');
    setTahun('all');
    setTier('all');
    setBuyerType('all');
    setLifecycle('all');
    setMarketplace('all');
    setProvinsi('all');
    setVarian('all');
    setCustomVarian('');
    setSort('-Total Belanja Rp');
    setPage(0);
    setSelectedIds(new Set());
  };

  const hasActiveFilters =
    tahun !== 'all' ||
    tier !== 'all' ||
    buyerType !== 'all' ||
    lifecycle !== 'all' ||
    marketplace !== 'all' ||
    provinsi !== 'all' ||
    effectiveVarian !== 'all' ||
    debouncedQuery !== '';

  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const startRow = totalRows === 0 ? 0 : page * pageSize + 1;
  const endRow = Math.min((page + 1) * pageSize, totalRows);

  const toggleSelectAllOnPage = () => {
    const allSelected =
      records.length > 0 && records.every((r) => selectedIds.has(r.id));
    if (allSelected) {
      const next = new Set(selectedIds);
      records.forEach((r) => next.delete(r.id));
      setSelectedIds(next);
    } else {
      const next = new Set(selectedIds);
      records.forEach((r) => next.add(r.id));
      setSelectedIds(next);
    }
  };

  const toggleSelectRow = (id: number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const handleCopyPhone = (phone: string) => {
    navigator.clipboard.writeText(phone);
    setCopiedPhone(phone);
    setTimeout(() => setCopiedPhone(null), 1500);
  };

  const handleExportCsvBatch = async () => {
    setIsExporting(true);
    try {
      let rowsToExport: MarketplaceCustomerRecord[] = [];
      if (selectedIds.size > 0) {
        rowsToExport = records.filter((r) => selectedIds.has(r.id));
      } else {
        // Export up to 200 filtered rows (safe WA daily broadcast batch size)
        const res = await queryMarketplaceCustomers({
          page: 0,
          pageSize: 200,
          sort,
          tahun,
          tier,
          marketplace,
          provinsi,
          varian: effectiveVarian,
          q: debouncedQuery,
        });
        rowsToExport = res.records;
      }

      const headers = [
        'Nama Customer',
        'Kontak WhatsApp',
        'Provinsi',
        'Total Order',
        'Total Qty',
        'Total Belanja Rp',
        'Produk Favorit',
        'Sumber Marketplace',
        'Tahun Aktif',
        'Order Pertama',
        'Terakhir Belanja',
      ];
      const csvLines = [
        headers.join(','),
        ...rowsToExport.map((r) =>
          [
            `"${r.nama.replace(/"/g, '""')}"`,
            r.kontak,
            `"${r.provinsi.replace(/"/g, '""')}"`,
            r.totalOrder,
            r.totalQty,
            r.totalBelanjaRp,
            `"${r.produkFavorit.replace(/"/g, '""')}"`,
            `"${r.sumberMarketplace.replace(/"/g, '""')}"`,
            `"${r.tahunAktif.replace(/"/g, '""')}"`,
            r.orderPertama,
            r.terakhirBelanja,
          ].join(',')
        ),
      ];

      const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
        type: 'text/csv;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `scentplus_broadcast_batch_${rowsToExport.length}_cust.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[#127a60] flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Customer Profiling
              </h2>
              <span
                className="text-3xs px-2 py-0.5 rounded-full bg-emerald-50 text-[#127a60] font-semibold border border-emerald-200/80"
                title={
                  syncStatus?.lastSyncAt
                    ? `Auto-Sync WA Commerce (PAID only) aktif tiap 15 menit · Terakhir cek: ${new Date(syncStatus.lastSyncAt).toLocaleString('id-ID')} · ${formatNumber(syncStatus.syncedOrderCount)} order PAID tersinkron`
                    : 'Auto-Sync WA Commerce (PAID only) aktif tiap 15 menit'
                }
              >
                Auto-Sync WA Commerce (PAID) · Tiap 15 Menit
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatNumber(liveTotalCustomers)} customer unik (100% PAID) lintas Shopee, TikTok, Tokopedia, Lazada &amp; WA Commerce.
              {syncStatus?.lastSyncAt && (
                <span className="text-slate-400">
                  {' '}· Sync WA terakhir:{' '}
                  {new Date(syncStatus.lastSyncAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  WIB
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncWacommerce}
            disabled={isSyncingWa}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#127a60] border border-emerald-200 text-xs font-semibold transition disabled:opacity-60"
            title="Tarik order WA Commerce berstatus PAID terbaru dari API ke NocoDB sekarang (otomatis anti-duplikat)"
          >
            <CloudDownload className={`w-3.5 h-3.5 ${isSyncingWa ? 'animate-bounce' : ''}`} />
            <span>{isSyncingWa ? 'Menyinkronkan...' : 'Sync WA Commerce'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsvBatch}
            disabled={isExporting || totalRows === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#127a60] hover:bg-[#0D5C48] text-white text-xs font-semibold transition shadow-2xs disabled:opacity-50"
            title="Export maksimal 200 kontak terfilter per batch agar aman untuk broadcast WA"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isExporting
                ? 'Menyiapkan CSV...'
                : selectedIds.size > 0
                ? `Export ${selectedIds.size} Terpilih`
                : 'Export Batch WA (Max 200)'}
            </span>
          </button>

          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#127a60] ${isLoading ? 'animate-spin' : ''}`} />
            <span>{syncedAt ? `Refresh ${syncedAt}` : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {syncNotice && (
        <div
          className={`rounded-xl px-3.5 py-2.5 border text-xs flex items-center justify-between gap-3 ${
            syncNotice.tone === 'emerald'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {syncNotice.tone === 'emerald' ? (
              <CheckCircle2 className="w-4 h-4 text-[#127a60] shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="font-medium">{syncNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setSyncNotice(null)}
            className="p-0.5 rounded hover:bg-black/5 transition shrink-0"
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Enterprise CDP Sprint 1 Foundation Bar */}
      {cdpOverview && (
        <div className="bg-gradient-to-r from-emerald-50/90 via-white to-amber-50/60 rounded-2xl border border-emerald-200/80 p-3.5 shadow-2xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#127a60] text-white text-3xs font-bold tracking-wide">
                <Fingerprint className="w-3 h-3" />
                <span>CDP SPRINT 2 · LIVE</span>
              </span>
              <span className="text-xs font-bold text-slate-900">
                OneID, B2B/B2C Segmentation &amp; Spender Share (%)
              </span>
              <span className="text-3xs text-slate-500">
                (Klik nama customer atau <strong>360°</strong> untuk profil lengkap)
              </span>
            </div>

            {cdpOverview.counts.refillRadarCount > 0 && (
              <button
                type="button"
                onClick={() => setShowRefillRadar((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-2xs font-semibold border transition ${
                  showRefillRadar
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>
                  Refill Radar (±14 hr): {formatNumber(cdpOverview.counts.refillRadarCount)} order
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="bg-white/90 rounded-xl px-3 py-2 border border-slate-200/70">
              <div className="text-3xs text-slate-500 font-medium">OneID Golden Records</div>
              <div className="text-sm font-bold font-mono text-slate-900">
                {formatNumber(cdpOverview.counts.goldenRecords)}
              </div>
            </div>
            <div className="bg-white/90 rounded-xl px-3 py-2 border border-slate-200/70">
              <div className="text-3xs text-slate-500 font-medium">Itemized Orders (CDP)</div>
              <div className="text-sm font-bold font-mono text-[#127a60]">
                {formatNumber(cdpOverview.counts.itemizedOrders)}
              </div>
            </div>
            <div className="bg-white/90 rounded-xl px-3 py-2 border border-slate-200/70">
              <div className="text-3xs text-slate-500 font-medium">SKU &amp; Scent Items</div>
              <div className="text-sm font-bold font-mono text-sky-700 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                <span>{formatNumber(cdpOverview.counts.skuOrderItems)}</span>
              </div>
            </div>
            <div className="bg-white/90 rounded-xl px-3 py-2 border border-slate-200/70">
              <div className="text-3xs text-slate-500 font-medium">Resolved Identities</div>
              <div className="text-sm font-bold font-mono text-amber-700">
                {formatNumber(cdpOverview.counts.resolvedIdentities)}
              </div>
            </div>
          </div>

          {/* Spender % Share & B2B Reseller vs B2C Retail Breakdown */}
          {cdpOverview.spenderBreakdown && cdpOverview.buyerTypeBreakdown && (
            <div className="pt-2 border-t border-emerald-200/60 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-3xs">
                <span className="font-bold text-slate-700 uppercase tracking-wide">
                  Distribusi Spender (%) &amp; Tipe Buyer (Klik untuk Filter):
                </span>
                <span className="text-slate-500">
                  Reseller Baru (1x):{' '}
                  <strong className="text-indigo-700">
                    {formatNumber(cdpOverview.buyerTypeBreakdown.resellerNewBuyer)}
                  </strong>{' '}
                  · Reseller Top Spender:{' '}
                  <strong className="text-amber-700">
                    {formatNumber(cdpOverview.buyerTypeBreakdown.resellerTopSpender)}
                  </strong>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                {[
                  {
                    label: 'Top (≥5 Jt)',
                    count: cdpOverview.spenderBreakdown.top.count,
                    pct: cdpOverview.spenderBreakdown.top.pct,
                    active: tier === 'top',
                    tone: 'amber',
                    onClick: () => {
                      setTier(tier === 'top' ? 'all' : 'top');
                      setPage(0);
                    },
                  },
                  {
                    label: 'High (3–5 Jt)',
                    count: cdpOverview.spenderBreakdown.high.count,
                    pct: cdpOverview.spenderBreakdown.high.pct,
                    active: tier === 'high',
                    tone: 'violet',
                    onClick: () => {
                      setTier(tier === 'high' ? 'all' : 'high');
                      setPage(0);
                    },
                  },
                  {
                    label: 'Mid (1–3 Jt)',
                    count: cdpOverview.spenderBreakdown.mid.count,
                    pct: cdpOverview.spenderBreakdown.mid.pct,
                    active: tier === 'mid',
                    tone: 'emerald',
                    onClick: () => {
                      setTier(tier === 'mid' ? 'all' : 'mid');
                      setPage(0);
                    },
                  },
                  {
                    label: 'Regular (<1 Jt)',
                    count: cdpOverview.spenderBreakdown.regular.count,
                    pct: cdpOverview.spenderBreakdown.regular.pct,
                    active: tier === 'regular',
                    tone: 'slate',
                    onClick: () => {
                      setTier(tier === 'regular' ? 'all' : 'regular');
                      setPage(0);
                    },
                  },
                  {
                    label: 'B2B Reseller (≥10/ord)',
                    count: cdpOverview.buyerTypeBreakdown.reseller.count,
                    pct: cdpOverview.buyerTypeBreakdown.reseller.pct,
                    active: buyerType === 'reseller',
                    tone: 'indigo',
                    onClick: () => {
                      setBuyerType(buyerType === 'reseller' ? 'all' : 'reseller');
                      setPage(0);
                    },
                  },
                  {
                    label: 'B2C Retail',
                    count: cdpOverview.buyerTypeBreakdown.retail.count,
                    pct: cdpOverview.buyerTypeBreakdown.retail.pct,
                    active: buyerType === 'retail',
                    tone: 'teal',
                    onClick: () => {
                      setBuyerType(buyerType === 'retail' ? 'all' : 'retail');
                      setPage(0);
                    },
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className={`text-left px-2.5 py-1.5 rounded-xl border transition ${
                      item.active
                        ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                        : 'bg-white/95 hover:bg-slate-50 text-slate-800 border-slate-200/80'
                    }`}
                  >
                    <div
                      className={`text-3xs font-medium truncate ${
                        item.active ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {item.label}
                    </div>
                    <div className="flex items-baseline justify-between gap-1 mt-0.5">
                      <span className="text-xs font-bold font-mono">
                        {formatNumber(item.count)}
                      </span>
                      <span
                        className={`text-3xs font-mono font-bold ${
                          item.active ? 'text-emerald-300' : 'text-[#127a60]'
                        }`}
                      >
                        {item.pct.toFixed(2)}%
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {showRefillRadar && cdpOverview.refillRadarSample.length > 0 && (
            <div className="pt-2 border-t border-emerald-200/60 space-y-1.5">
              <div className="text-3xs font-bold text-amber-900 uppercase tracking-wide">
                Prioritas Prediksi Habis Parfum (±14 Hari dari Hari Ini · Klik untuk 360°):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {cdpOverview.refillRadarSample.map((rf) => (
                  <button
                    key={rf.OrderId}
                    type="button"
                    onClick={() =>
                      setSelected360({ phone: rf.CustomerPhone, name: rf.CustomerName })
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-amber-50 border border-amber-200/80 text-3xs text-slate-800 transition"
                    title={`${rf.ItemsSummary} · Est. Refill: ${rf.PredictedRefillDate}`}
                  >
                    <span className="font-semibold">{rf.CustomerName}</span>
                    <span className="font-mono text-amber-700">
                      {formatDateWIB(rf.PredictedRefillDate)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick-Filter KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => {
            setTahun('all');
            setTier('all');
            setPage(0);
          }}
          className={`text-left p-3.5 rounded-2xl border transition ${
            tahun === 'all' && tier === 'all'
              ? 'bg-emerald-50/70 border-[#127a60] ring-1 ring-[#127a60]/20'
              : 'bg-white border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Master Unik</span>
            <Users className="w-4 h-4 text-[#127a60]" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1 font-mono">
            {formatNumber(liveTotalCustomers)}
          </div>
          <div className="text-3xs text-slate-500 mt-0.5">1 baris = 1 nomor WA valid</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTier(tier === 'top' ? 'all' : 'top');
            setPage(0);
          }}
          className={`text-left p-3.5 rounded-2xl border transition ${
            tier === 'top'
              ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-400/30'
              : 'bg-white border-slate-200/80 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Top Spender</span>
            <Award className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-amber-700 mt-1 font-mono">
            {formatNumber(MASTER_DB_STATS.topSpenders)}
          </div>
          <div className="text-3xs text-slate-500 mt-0.5">Belanja ≥ Rp 5 juta</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTier(tier === 'high' ? 'all' : 'high');
            setPage(0);
          }}
          className={`text-left p-3.5 rounded-2xl border transition ${
            tier === 'high'
              ? 'bg-violet-50 border-violet-400 ring-1 ring-violet-400/30'
              : 'bg-white border-slate-200/80 hover:border-violet-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>High Spender</span>
            <Sparkles className="w-4 h-4 text-violet-600" />
          </div>
          <div className="text-xl font-bold text-violet-700 mt-1 font-mono">
            {formatNumber(MASTER_DB_STATS.highSpenders)}
          </div>
          <div className="text-3xs text-slate-500 mt-0.5">Belanja Rp 3 – 5 juta</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTahun(tahun === 'loyal' ? 'all' : 'loyal');
            setPage(0);
          }}
          className={`text-left p-3.5 rounded-2xl border transition ${
            tahun === 'loyal'
              ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-400/30'
              : 'bg-white border-slate-200/80 hover:border-sky-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Loyal Lintas Tahun</span>
            <Flame className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-bold text-sky-700 mt-1 font-mono">
            {formatNumber(MASTER_DB_STATS.loyalMultiYear)}
          </div>
          <div className="text-3xs text-slate-500 mt-0.5">Belanja 2+ tahun (2022–2025)</div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTahun(tahun === '2025' ? 'all' : '2025');
            setPage(0);
          }}
          className={`text-left p-3.5 rounded-2xl border transition ${
            tahun === '2025'
              ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500/30'
              : 'bg-white border-slate-200/80 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Aktif 2025</span>
            <Calendar className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-700 mt-1 font-mono">
            {formatNumber(MASTER_DB_STATS.active2025)}
          </div>
          <div className="text-3xs text-slate-500 mt-0.5">Prioritas broadcast hangat</div>
        </button>
      </div>

      {/* Server-Side Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Search Nama / WA */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari Nama atau No. WA (628...)"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
            />
          </div>

          {/* Tahun Aktif */}
          <select
            aria-label="Filter Tahun Aktif"
            value={tahun}
            onChange={(e) => {
              setTahun(e.target.value as TahunFilter);
              setPage(0);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
          >
            <option value="all">Tahun Aktif: Semua (2022–2026 · {formatNumber(liveTotalCustomers)})</option>
            <option value="2026">Aktif 2026 — WA Commerce ({formatNumber(liveActive2026)})</option>
            <option value="loyal">Loyal Lintas Tahun 2022–2026 (8.980)</option>
            <option value="2025">Aktif 2025 (22.631)</option>
            <option value="2025_only">Baru di 2025 Saja (19.726)</option>
            <option value="2024_only">Win-Back 2024 Saja (224.287)</option>
            <option value="2023">Aktif 2023 (89.001)</option>
            <option value="2023_only">Ultra Win-Back 2023 Saja (83.877)</option>
            <option value="2022">Aktif 2022 (11.376)</option>
            <option value="2022_only">Ultra Win-Back 2022 Saja (10.095)</option>
          </select>

          {/* Tier Spender */}
          <select
            aria-label="Filter Tier Spender"
            value={tier}
            onChange={(e) => {
              setTier(e.target.value as TierFilter);
              setPage(0);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
          >
            <option value="all">Tier Belanja: Semua</option>
            <option value="top">Top Spender (≥ Rp 5 Juta)</option>
            <option value="high">High Spender (Rp 3 – 5 Juta)</option>
            <option value="mid">Mid Spender (Rp 1 – 3 Juta)</option>
            <option value="repeat">Repeat Buyer (≥ 2 Order)</option>
            <option value="new_buyer">New Buyer (1 Order)</option>
            <option value="regular">Regular (&lt; Rp 1 Juta)</option>
          </select>

          {/* Marketplace / Channel */}
          <select
            aria-label="Filter Channel & Marketplace"
            value={marketplace}
            onChange={(e) => {
              setMarketplace(e.target.value);
              setPage(0);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
          >
            <option value="all">Channel: Semua (Marketplace + WA Commerce)</option>
            <option value="__MARKETPLACE_ONLY__">Semua Marketplace (Non-WA Commerce)</option>
            {MARKETPLACE_OPTIONS.map((mp) => (
              <option key={mp} value={mp}>
                {mp}
              </option>
            ))}
          </select>
        </div>

        {/* Row 2: Tipe Buyer, Lifecycle, Provinsi, Varian */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Tipe Buyer (B2B Reseller vs B2C Retail) */}
          <select
            aria-label="Filter Tipe Buyer"
            value={buyerType}
            onChange={(e) => {
              setBuyerType(e.target.value as BuyerTypeFilter);
              setPage(0);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
          >
            <option value="all">Tipe Buyer: Semua (Retail + Reseller)</option>
            <option value="retail">B2C Retail (End-User &lt; 10 pcs/ord)</option>
            <option value="reseller">B2B Reseller (≥ 10 pcs/order)</option>
          </select>

          {/* Lifecycle Status */}
          <select
            aria-label="Filter Status Order Lifecycle"
            value={lifecycle}
            onChange={(e) => {
              setLifecycle(e.target.value as LifecycleFilter);
              setPage(0);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
          >
            <option value="all">Lifecycle: Semua Status Order</option>
            <option value="new_buyer">New Buyer (1x Order)</option>
            <option value="repeat_buyer">Repeat Buyer (2–3x Order)</option>
            <option value="loyal_buyer">Loyal / Power Buyer (≥ 4x Order)</option>
          </select>

          {/* Provinsi */}
          <select
            aria-label="Filter Provinsi"
            value={provinsi}
            onChange={(e) => {
              setProvinsi(e.target.value);
              setPage(0);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
          >
            <option value="all">Provinsi: Semua (33 Provinsi)</option>
            <option value="__EMPTY__">Tanpa Provinsi / Belum Terisi</option>
            {INDONESIA_PROVINCES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          {/* Varian Populer */}
          <select
            aria-label="Filter Varian Parfum"
            value={varian}
            onChange={(e) => {
              setVarian(e.target.value);
              setCustomVarian('');
              setPage(0);
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
          >
            <option value="all">Varian Parfum: Semua</option>
            {POPULAR_VARIANTS.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>

          {/* Custom SKU / Varian keyword */}
          <input
            type="text"
            value={customVarian}
            onChange={(e) => {
              setCustomVarian(e.target.value);
              if (e.target.value.trim()) setVarian('all');
              setPage(0);
            }}
            placeholder="Atau ketik SKU/Varian lain (cth: 100ML)"
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
          />

          {/* Sort + Reset */}
          <div className="flex items-center gap-2">
            <select
              aria-label="Urutkan Data"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as SortOption);
                setPage(0);
              }}
              className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
            >
              <option value="-Total Belanja Rp">Urut: Belanja Tertinggi</option>
              <option value="-Total Order">Urut: Order Terbanyak</option>
              <option value="-Terakhir Belanja">Urut: Terbaru Belanja</option>
              <option value="Terakhir Belanja">Urut: Terlama (Win-Back)</option>
              <option value="Nama Customer">Urut: Nama (A–Z)</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Reset semua filter"
                className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-3.5 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
          <div className="text-xs text-slate-600 font-medium">
            {isLoading ? (
              <span>Memuat data dari NocoDB...</span>
            ) : (
              <span>
                Menampilkan{' '}
                <strong className="text-slate-900 font-mono">
                  {formatNumber(startRow)}–{formatNumber(endRow)}
                </strong>{' '}
                dari{' '}
                <strong className="text-[#127a60] font-mono">
                  {formatNumber(totalRows)}
                </strong>{' '}
                customer cocok
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Baris per halaman:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-mono text-xs"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/40 text-3xs uppercase tracking-wider text-slate-500 font-semibold">
                <th className="py-2.5 px-3 w-8">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua di halaman ini"
                    checked={
                      records.length > 0 && records.every((r) => selectedIds.has(r.id))
                    }
                    onChange={toggleSelectAllOnPage}
                    className="rounded border-slate-300 text-[#127a60] focus:ring-[#127a60]"
                  />
                </th>
                <th className="py-2.5 px-3">Customer &amp; WhatsApp</th>
                <th className="py-2.5 px-3">Total Belanja &amp; Tier</th>
                <th className="py-2.5 px-3 text-center">Order / Qty</th>
                <th className="py-2.5 px-3">Produk Favorit</th>
                <th className="py-2.5 px-3">Channel &amp; Tahun</th>
                <th className="py-2.5 px-3">Provinsi</th>
                <th className="py-2.5 px-3">Terakhir Belanja</th>
                <th className="py-2.5 px-3 text-right">Aksi WA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {isLoading && records.length === 0 ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={9} className="py-3.5 px-4">
                      <div className="h-4 bg-slate-100 rounded w-full" />
                    </td>
                  </tr>
                ))
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Tidak ada customer yang cocok dengan filter ini.
                  </td>
                </tr>
              ) : (
                records.map((rec) => {
                  const statusTags = getCustomerStatusTags(rec);
                  const isLoyal =
                    rec.tahunAktif.includes('2024') && rec.tahunAktif.includes('2025');
                  return (
                    <tr
                      key={rec.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        selectedIds.has(rec.id) ? 'bg-emerald-50/40' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(rec.id)}
                          onChange={() => toggleSelectRow(rec.id)}
                          className="rounded border-slate-300 text-[#127a60] focus:ring-[#127a60]"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => setSelected360({ phone: rec.kontak, name: rec.nama })}
                          className="font-semibold text-slate-900 hover:text-[#127a60] hover:underline text-left truncate max-w-[180px] block transition"
                          title="Buka Profil Customer 360° (OneID, RFM, Riwayat Item & Refill)"
                        >
                          {rec.nama}
                        </button>
                        <div className="flex items-center gap-1.5 text-2xs text-slate-500 font-mono mt-0.5">
                          <span>{rec.kontak}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyPhone(rec.kontak)}
                            className="text-slate-400 hover:text-[#127a60] transition"
                            title="Salin nomor WA"
                          >
                            {copiedPhone === rec.kontak ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900 font-mono whitespace-nowrap">
                          {formatCurrencyIDR(rec.totalBelanjaRp)}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-0.5">
                          <span
                            className={`inline-block text-3xs px-1.5 py-0.5 rounded-md border font-semibold ${statusTags.spendTag.className}`}
                          >
                            {statusTags.spendTag.label}
                          </span>
                          <span
                            className={`inline-block text-3xs px-1.5 py-0.5 rounded-md border font-semibold ${statusTags.lifecycleTag.className}`}
                          >
                            {statusTags.lifecycleTag.label}
                          </span>
                          {statusTags.isReseller && (
                            <span
                              className={`inline-block text-3xs px-1.5 py-0.5 rounded-md border font-bold ${statusTags.buyerTag.className}`}
                            >
                              B2B Reseller
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono">
                        <span className="font-bold text-slate-900">{rec.totalOrder}x</span>
                        <span className="text-slate-400 text-2xs block">
                          {rec.totalQty} pcs
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div
                          className="text-slate-700 font-medium truncate max-w-[200px]"
                          title={rec.produkFavorit}
                        >
                          {rec.produkFavorit || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1 text-2xs font-medium text-slate-700">
                          <ShoppingBag className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[130px]">
                            {rec.sumberMarketplace || '-'}
                          </span>
                        </div>
                        <span
                          className={`inline-block mt-0.5 text-3xs px-1.5 py-0.5 rounded-md font-semibold ${
                            isLoyal
                              ? 'bg-sky-50 text-sky-700 border border-sky-200'
                              : rec.tahunAktif.includes('2025')
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isLoyal ? '2024 & 2025' : rec.tahunAktif || '-'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1 text-2xs text-slate-600">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[120px]">
                            {rec.provinsi || '-'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="text-slate-800 font-medium">
                          {formatDateWIB(rec.terakhirBelanja)}
                        </div>
                        {rec.orderPertama && rec.orderPertama !== rec.terakhirBelanja && (
                          <div className="text-3xs text-slate-400">
                            1st: {formatDateWIB(rec.orderPertama)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelected360({ phone: rec.kontak, name: rec.nama })}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-800 text-slate-700 hover:text-white border border-slate-200 text-2xs font-semibold transition"
                            title="Lihat Profil Customer 360° (OneID, RFM & Riwayat Detail)"
                          >
                            <Fingerprint className="w-3 h-3" />
                            <span>360°</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenInLiveChat?.({
                                waId: rec.kontak,
                                name: rec.nama,
                                draftMessage: buildWaDraftMessage(rec),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-[#127a60] text-[#127a60] hover:text-white border border-emerald-200/80 text-2xs font-semibold transition"
                            title="Buka percakapan customer ini langsung di Live Chats & Inbox"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>Live Chat</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Server-Side Pagination Footer */}
        <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Halaman <strong className="text-slate-900 font-mono">{page + 1}</strong> dari{' '}
            <strong className="text-slate-900 font-mono">{formatNumber(totalPages)}</strong>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page === 0 || isLoading}
              onClick={() => setPage(0)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              Awal
            </button>
            <button
              type="button"
              disabled={page === 0 || isLoading}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages || isLoading}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
      {/* Customer 360° Unified CDP Drawer */}
      <Customer360Drawer
        phone={selected360?.phone || null}
        fallbackName={selected360?.name}
        onClose={() => setSelected360(null)}
        onOpenInLiveChat={onOpenInLiveChat}
        onBuyerTypeChanged={() => {
          loadData();
          loadSyncStatus();
        }}
      />
    </div>
  );
};
