import React, { useEffect, useState, useCallback } from 'react';
import {
  Fingerprint,
  RefreshCw,
  CloudDownload,
  Layers,
  Database,
  ShoppingBag,
  Building2,
  CalendarClock,
  MessageCircle,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  X,
  Users,
  Repeat,
  Check,
  Copy,
  Server,
} from 'lucide-react';
import {
  CdpOverviewResponse,
  fetchCdpOverview,
  triggerCdpSync,
} from '../services/cdpService';
import {
  WacommerceSyncStatus,
  fetchWacommerceSyncStatus,
  triggerWacommercePaidSync,
  TierFilter,
  BuyerTypeFilter,
  LifecycleFilter,
} from '../services/marketplaceService';
import { Customer360Drawer } from './Customer360Drawer';
import { LiveChatIntent } from '../types';
import { formatCurrencyIDR, formatNumber, formatDateWIB } from '../utils/formatters';

export interface ProfilingFilterPreset {
  tier?: TierFilter;
  buyerType?: BuyerTypeFilter;
  lifecycle?: LifecycleFilter;
}

interface CdpIntelligenceModuleProps {
  onOpenInLiveChat?: (intent: LiveChatIntent) => void;
  onNavigateToProfiling?: (preset: ProfilingFilterPreset) => void;
}

export const CdpIntelligenceModule: React.FC<CdpIntelligenceModuleProps> = ({
  onOpenInLiveChat,
  onNavigateToProfiling,
}) => {
  const [overview, setOverview] = useState<CdpOverviewResponse | null>(null);
  const [syncStatus, setSyncStatus] = useState<WacommerceSyncStatus | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<{
    tone: 'emerald' | 'rose';
    text: string;
  } | null>(null);
  const [selected360, setSelected360] = useState<{ phone: string; name: string } | null>(null);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [cdp, st] = await Promise.all([
        fetchCdpOverview(),
        fetchWacommerceSyncStatus().catch(() => null),
      ]);
      if (cdp?.ok) setOverview(cdp);
      if (st?.ok) setSyncStatus(st);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat data CDP Intelligence.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleSyncAll = async () => {
    setIsSyncing(true);
    setSyncNotice(null);
    try {
      const [waRes] = await Promise.all([
        triggerWacommercePaidSync(),
        triggerCdpSync().catch(() => null),
      ]);
      const newOrders = Number(waRes?.newOrders || 0);
      setSyncNotice({
        tone: 'emerald',
        text:
          newOrders > 0
            ? `Sync Engine CDP & WA Commerce selesai (+${formatNumber(newOrders)} order PAID baru tersinkron).`
            : 'Engine CDP & WA Commerce sudah up-to-date (0 order baru).',
      });
      await loadOverview();
    } catch (err: unknown) {
      setSyncNotice({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Gagal sinkronisasi CDP Engine.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCopyPhone = (phone: string) => {
    navigator.clipboard.writeText(phone);
    setCopiedPhone(phone);
    setTimeout(() => setCopiedPhone(null), 1500);
  };

  const spenderRows = overview?.spenderBreakdown
    ? [
        {
          key: 'top' as TierFilter,
          label: 'Top Spender',
          range: '≥ Rp 5 Juta',
          count: overview.spenderBreakdown.top.count,
          pct: overview.spenderBreakdown.top.pct,
          barClass: 'bg-amber-500',
          badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        },
        {
          key: 'high' as TierFilter,
          label: 'High Spender',
          range: 'Rp 3 – 5 Juta',
          count: overview.spenderBreakdown.high.count,
          pct: overview.spenderBreakdown.high.pct,
          barClass: 'bg-violet-500',
          badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
        },
        {
          key: 'mid' as TierFilter,
          label: 'Mid Spender',
          range: 'Rp 1 – 3 Juta',
          count: overview.spenderBreakdown.mid.count,
          pct: overview.spenderBreakdown.mid.pct,
          barClass: 'bg-emerald-500',
          badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        },
        {
          key: 'regular' as TierFilter,
          label: 'Regular Buyer',
          range: '< Rp 1 Juta',
          count: overview.spenderBreakdown.regular.count,
          pct: overview.spenderBreakdown.regular.pct,
          barClass: 'bg-slate-400',
          badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      {/* Executive Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[#127a60] flex items-center justify-center shrink-0">
            <Fingerprint className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                CDP Intelligence
              </h2>
              <span className="inline-flex items-center gap-1.5 text-3xs px-2 py-0.5 rounded-full bg-emerald-50 text-[#127a60] font-semibold border border-emerald-200/80">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>OneID Engine · Live</span>
              </span>
              {overview?.todayWib && (
                <span className="text-3xs text-slate-400 font-mono hidden sm:inline">
                  Snapshot {overview.todayWib}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Pusat arsitektur data pelanggan Scentplus: OneID Golden Records, porsi spender, B2B Reseller &amp; radar prediksi isi ulang parfum.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSyncAll}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#127a60] hover:bg-[#0D5C48] text-white text-xs font-semibold transition shadow-2xs disabled:opacity-60"
          >
            <CloudDownload className={`w-3.5 h-3.5 ${isSyncing ? 'animate-bounce' : ''}`} />
            <span>{isSyncing ? 'Menyinkronkan...' : 'Sync CDP & WA'}</span>
          </button>

          <button
            type="button"
            onClick={loadOverview}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold transition disabled:opacity-60"
            title="Muat ulang metrik CDP"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#127a60] ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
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

      {errorMsg && (
        <div className="rounded-xl px-4 py-3 border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 4 Core CDP Engine Health Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>OneID Golden Records</span>
            <Database className="w-4 h-4 text-[#127a60]" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5 font-mono">
            {isLoading && !overview ? '—' : formatNumber(overview?.counts.goldenRecords || 0)}
          </div>
          <div className="text-3xs text-slate-500 mt-1">100% PAID · Anti-duplikat nomor WA</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Itemized Orders (CDP)</span>
            <ShoppingBag className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-[#127a60] mt-1.5 font-mono">
            {isLoading && !overview ? '—' : formatNumber(overview?.counts.itemizedOrders || 0)}
          </div>
          <div className="text-3xs text-slate-500 mt-1">Invoice rinci WA Commerce &amp; Firebase</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>SKU &amp; Scent Items</span>
            <Layers className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-bold text-sky-700 mt-1.5 font-mono">
            {isLoading && !overview ? '—' : formatNumber(overview?.counts.skuOrderItems || 0)}
          </div>
          <div className="text-3xs text-slate-500 mt-1">Baris botol parfum &amp; keluarga aroma</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Resolved Identities</span>
            <Fingerprint className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1.5 font-mono">
            {isLoading && !overview ? '—' : formatNumber(overview?.counts.resolvedIdentities || 0)}
          </div>
          <div className="text-3xs text-slate-500 mt-1">Simpul identitas lintas channel</div>
        </div>
      </div>

      {/* 2-Column Strategic Segmentation Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Spender Tier Distribution (%) */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Distribusi Spender (%)</h3>
              <p className="text-2xs text-slate-500">
                Proporsi nilai belanja kumulatif (CLV) · Klik segmen untuk buka di Customer Profiling
              </p>
            </div>
          </div>

          {isLoading && spenderRows.length === 0 ? (
            <div className="space-y-2.5 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-11 bg-slate-100 rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="space-y-2.5">
              {spenderRows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => onNavigateToProfiling?.({ tier: row.key })}
                  className="w-full text-left p-2.5 rounded-xl border border-slate-200/70 hover:border-[#127a60]/50 hover:bg-slate-50/70 transition group"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`text-3xs px-2 py-0.5 rounded-md border font-semibold ${row.badgeClass}`}
                      >
                        {row.label}
                      </span>
                      <span className="text-2xs text-slate-500">{row.range}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-slate-900">
                        {formatNumber(row.count)}
                      </span>
                      <span className="font-mono text-2xs font-bold text-[#127a60] w-14 text-right">
                        {row.pct.toFixed(2)}%
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-[#127a60] transition" />
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${row.barClass}`}
                      style={{ width: `${Math.max(row.pct, row.count > 0 ? 1.5 : 0)}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: B2B Reseller vs B2C Retail + Lifecycle */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between gap-4">
          {/* Buyer Type Section */}
          <div className="space-y-2.5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Segmen Tipe Buyer (B2B vs B2C)</h3>
              <p className="text-2xs text-slate-500">
                Pemisahan otomatis Reseller (≥ 10 pcs/order) dan konsumen Retail harian
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateToProfiling?.({ buyerType: 'reseller' })}
                className="text-left p-3.5 rounded-xl border border-indigo-200/80 bg-indigo-50/40 hover:bg-indigo-50 transition group"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                    <Building2 className="w-4 h-4 text-indigo-600" />
                    <span>B2B Reseller</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-indigo-400 group-hover:text-indigo-700 transition" />
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-xl font-bold font-mono text-indigo-900">
                    {formatNumber(overview?.buyerTypeBreakdown?.reseller.count || 0)}
                  </span>
                  <span className="text-2xs font-mono font-bold text-indigo-700">
                    {(overview?.buyerTypeBreakdown?.reseller.pct || 0).toFixed(2)}%
                  </span>
                </div>
                <div className="text-3xs text-indigo-700/80 mt-1">
                  Baru (1x):{' '}
                  <strong>{formatNumber(overview?.buyerTypeBreakdown?.resellerNewBuyer || 0)}</strong>{' '}
                  · Top Spender:{' '}
                  <strong>
                    {formatNumber(overview?.buyerTypeBreakdown?.resellerTopSpender || 0)}
                  </strong>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateToProfiling?.({ buyerType: 'retail' })}
                className="text-left p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-slate-100/70 transition group"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <Users className="w-4 h-4 text-[#127a60]" />
                    <span>B2C Retail</span>
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#127a60] transition" />
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-xl font-bold font-mono text-slate-900">
                    {formatNumber(overview?.buyerTypeBreakdown?.retail.count || 0)}
                  </span>
                  <span className="text-2xs font-mono font-bold text-[#127a60]">
                    {(overview?.buyerTypeBreakdown?.retail.pct || 0).toFixed(2)}%
                  </span>
                </div>
                <div className="text-3xs text-slate-500 mt-1">
                  Pembeli personal lintas Shopee, TikTok &amp; WA
                </div>
              </button>
            </div>
          </div>

          {/* Lifecycle Split Section */}
          {overview?.lifecycleBreakdown && (
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Repeat className="w-3.5 h-3.5 text-[#127a60]" />
                  <span>Lifecycle Pelanggan (New vs Repeat)</span>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigateToProfiling?.({ lifecycle: 'new_buyer' })}
                  className="text-left px-3 py-2.5 rounded-xl border border-slate-200/80 hover:border-slate-300 bg-white transition flex items-center justify-between"
                >
                  <div>
                    <div className="text-3xs text-slate-500 font-medium">New Buyer (1x Order)</div>
                    <div className="text-sm font-bold font-mono text-slate-900 mt-0.5">
                      {formatNumber(overview.lifecycleBreakdown.newBuyer.count)}
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-600">
                    {overview.lifecycleBreakdown.newBuyer.pct.toFixed(1)}%
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateToProfiling?.({ lifecycle: 'repeat_buyer' })}
                  className="text-left px-3 py-2.5 rounded-xl border border-emerald-200/80 hover:border-[#127a60] bg-emerald-50/40 transition flex items-center justify-between"
                >
                  <div>
                    <div className="text-3xs text-emerald-800 font-medium">Repeat Buyer (≥2x)</div>
                    <div className="text-sm font-bold font-mono text-[#127a60] mt-0.5">
                      {formatNumber(overview.lifecycleBreakdown.repeatBuyer.count)}
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#127a60]">
                    {overview.lifecycleBreakdown.repeatBuyer.pct.toFixed(1)}%
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Refill Radar (±14 Hari) Actionable Panel */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-amber-50/40">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-amber-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Refill Radar (±14 Hari Prediksi Habis Parfum)
              </h3>
              <p className="text-2xs text-slate-500">
                Prioritas customer yang estimasi botol parfumnya segera habis — siap disapa ulang via WA
              </p>
            </div>
          </div>
          <span className="text-2xs font-mono font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
            {formatNumber(overview?.counts.refillRadarCount || 0)} order terdeteksi
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/50 text-3xs uppercase tracking-wider text-slate-500 font-semibold">
                <th className="py-2.5 px-4">Customer &amp; WhatsApp</th>
                <th className="py-2.5 px-4">Produk Terakhir</th>
                <th className="py-2.5 px-4">Total Order</th>
                <th className="py-2.5 px-4">Est. Habis Parfum</th>
                <th className="py-2.5 px-4">Domisili</th>
                <th className="py-2.5 px-4 text-right">Aksi Cepat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {!overview || overview.refillRadarSample.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    {isLoading
                      ? 'Memuat daftar Refill Radar...'
                      : 'Belum ada order yang masuk jendela ±14 hari estimasi isi ulang hari ini.'}
                  </td>
                </tr>
              ) : (
                overview.refillRadarSample.map((rf) => (
                  <tr key={rf.OrderId} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() =>
                          setSelected360({ phone: rf.CustomerPhone, name: rf.CustomerName })
                        }
                        className="font-semibold text-slate-900 hover:text-[#127a60] hover:underline text-left block"
                      >
                        {rf.CustomerName}
                      </button>
                      <div className="flex items-center gap-1.5 text-2xs text-slate-500 font-mono mt-0.5">
                        <span>{rf.CustomerPhone}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyPhone(rf.CustomerPhone)}
                          className="text-slate-400 hover:text-[#127a60]"
                          title="Salin nomor WA"
                        >
                          {copiedPhone === rf.CustomerPhone ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="text-slate-700 font-medium truncate max-w-[240px]" title={rf.ItemsSummary}>
                        {rf.ItemsSummary || '-'}
                      </div>
                      <div className="text-3xs text-slate-400">
                        Order: {formatDateWIB(rf.OrderDate)}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {formatCurrencyIDR(rf.TotalAmountRp)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-2xs font-mono font-semibold">
                        {formatDateWIB(rf.PredictedRefillDate)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-2xs text-slate-600">
                      {rf.ShippingProvince || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSelected360({ phone: rf.CustomerPhone, name: rf.CustomerName })
                          }
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-800 text-slate-700 hover:text-white border border-slate-200 text-2xs font-semibold transition"
                        >
                          <Fingerprint className="w-3 h-3" />
                          <span>360°</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenInLiveChat?.({
                              waId: rf.CustomerPhone,
                              name: rf.CustomerName,
                              draftMessage: `Halo Kak ${rf.CustomerName}, semoga parfum Scentplus (${rf.ItemsSummary || 'favorit Kakak'}) masih wangi ya! Kalau sudah mulai menipis, lagi ada promo restock spesial buat Kakak bulan ini. Mau saya kirimkan katalognya Kak?`,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-[#127a60] text-[#127a60] hover:text-white border border-emerald-200/80 text-2xs font-semibold transition"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>Sapa Refill</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Connected Data Pipelines Footer */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
          <Server className="w-4 h-4 text-[#127a60]" />
          <span>Status Sumber Data &amp; Pipeline CDP</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-2xs">
          <div className="p-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40">
            <div className="flex items-center justify-between font-bold text-emerald-900">
              <span>WA Commerce API (2026)</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-3xs">
                Auto-Sync 15m
              </span>
            </div>
            <p className="text-slate-600 mt-1">
              {syncStatus?.syncedOrderCount
                ? `${formatNumber(syncStatus.syncedOrderCount)} order PAID tersinkron`
                : 'Sinkronisasi otomatis order PAID aktif'}
              {syncStatus?.lastSyncAt
                ? ` · Cek terakhir ${new Date(syncStatus.lastSyncAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })} WIB`
                : ''}
            </p>
          </div>

          <div className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/60">
            <div className="flex items-center justify-between font-bold text-slate-800">
              <span>Firebase Cirebon (2025–2026)</span>
              <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-3xs">
                Migrated
              </span>
            </div>
            <p className="text-slate-600 mt-1">
              905 order terkonfirmasi resi (AWB) masuk CDP · 5.511 arsip mentah tersimpan aman.
            </p>
          </div>

          <div className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/60">
            <div className="flex items-center justify-between font-bold text-slate-800">
              <span>Marketplace (Shopee &amp; TikTok)</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-3xs">
                Golden Records
              </span>
            </div>
            <p className="text-slate-600 mt-1">
              Data profil agregat aktif (2022–2025) · Ingestor faktur rinci per-SKU menyusul di fase berikutnya.
            </p>
          </div>
        </div>
      </div>

      {/* Customer 360° Unified CDP Drawer */}
      <Customer360Drawer
        phone={selected360?.phone || null}
        fallbackName={selected360?.name}
        onClose={() => setSelected360(null)}
        onOpenInLiveChat={onOpenInLiveChat}
        onBuyerTypeChanged={loadOverview}
      />
    </div>
  );
};
