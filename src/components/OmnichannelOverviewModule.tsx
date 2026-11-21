import React, { useMemo, useState } from 'react';
import { CustomerProfileRecord } from '../types';
import { WacommerceOrderRecord } from '../services/crmDataSource';
import { formatCurrencyIDR, formatNumber } from '../utils/formatters';
import {
  formatMonthKeyLabel,
  normalizePhone,
  parseOrderDate,
} from '../utils/dateHelpers';
import {
  Globe,
  Users,
  ShoppingBag,
  ExternalLink,
  ShieldCheck,
  TrendingUp,
  Award,
  Search,
  Calendar,
} from 'lucide-react';

interface OmnichannelOverviewModuleProps {
  onNavigateTab: (tab: 'customer-profiling' | 'crm-cs' | 'customer-happiness') => void;
  customerProfiles: CustomerProfileRecord[];
  crmOrders: WacommerceOrderRecord[];
}

interface CrossChannelRow {
  phone: string;
  nama: string;
  varianFavorit: string;
  kota: string;
  provinsi: string;
  tiktokQty: number;
  tiktokLastOrder: string;
  waPaidOrders: number;
  waSpend: number;
  handledBy: string[];
}

export const OmnichannelOverviewModule: React.FC<OmnichannelOverviewModuleProps> = ({
  onNavigateTab,
  customerProfiles,
  crmOrders,
}) => {
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Build available period options dynamically from both WA Commerce & TikTok data
  const periodOptions = useMemo(() => {
    const counts: Record<string, { wa: number; tiktok: number }> = {};

    crmOrders.forEach((o) => {
      const { monthKey } = parseOrderDate(o.createdAt);
      if (monthKey) {
        if (!counts[monthKey]) counts[monthKey] = { wa: 0, tiktok: 0 };
        counts[monthKey].wa += 1;
      }
    });

    customerProfiles.forEach((c) => {
      const { monthKey } = parseOrderDate(c.terakhirBelanja);
      if (monthKey) {
        if (!counts[monthKey]) counts[monthKey] = { wa: 0, tiktok: 0 };
        counts[monthKey].tiktok += 1;
      }
    });

    return Object.entries(counts)
      .sort((a, b) => b[0].localeCompare(a[0])) // newest month first
      .map(([key, c]) => {
        const tags: string[] = [];
        if (c.wa > 0) tags.push(`WA: ${c.wa}`);
        if (c.tiktok > 0) tags.push(`TikTok: ${c.tiktok}`);
        return {
          key,
          label: `${formatMonthKeyLabel(key)} (${tags.join(' · ')})`,
        };
      });
  }, [crmOrders, customerProfiles]);

  // Compute dynamic multi-channel metrics & deduplication for selectedPeriod
  const metrics = useMemo(() => {
    const filteredWa =
      selectedPeriod === 'all'
        ? crmOrders
        : crmOrders.filter((o) => parseOrderDate(o.createdAt).monthKey === selectedPeriod);

    const filteredTikTok =
      selectedPeriod === 'all'
        ? customerProfiles
        : customerProfiles.filter(
            (c) => parseOrderDate(c.terakhirBelanja).monthKey === selectedPeriod
          );

    // WA Commerce aggregation
    const waCustomerMap: Record<
      string,
      { paidOrders: number; totalSpend: number; handledBy: Set<string> }
    > = {};
    let waPaidOrders = 0;
    let waPaidRevenue = 0;

    filteredWa.forEach((o) => {
      const isPaid = o.paymentStatus === 'PAID';
      const netRev = Math.max(0, (o.totalPayment || 0) - (o.shipping || 0));
      if (isPaid) {
        waPaidOrders += 1;
        waPaidRevenue += netRev;
      }
      const phone = normalizePhone(o.phone);
      if (phone) {
        if (!waCustomerMap[phone]) {
          waCustomerMap[phone] = { paidOrders: 0, totalSpend: 0, handledBy: new Set() };
        }
        if (isPaid) {
          waCustomerMap[phone].paidOrders += 1;
          waCustomerMap[phone].totalSpend += netRev;
        }
        if (o.handledByName) {
          waCustomerMap[phone].handledBy.add(o.handledByName);
        }
      }
    });

    // TikTok aggregation
    const tiktokPhoneSet = new Set<string>();
    let tiktokTotalQty = 0;
    const crossChannelRows: CrossChannelRow[] = [];

    filteredTikTok.forEach((tc) => {
      const phone = normalizePhone(tc.kontak);
      tiktokTotalQty += tc.totalBelanjaQty || 1;
      if (phone) {
        tiktokPhoneSet.add(phone);
        if (waCustomerMap[phone]) {
          const waInfo = waCustomerMap[phone];
          crossChannelRows.push({
            phone,
            nama: tc.nama,
            varianFavorit: tc.varianFavorit,
            kota: tc.kota,
            provinsi: tc.provinsi,
            tiktokQty: tc.totalBelanjaQty,
            tiktokLastOrder: tc.terakhirBelanja,
            waPaidOrders: waInfo.paidOrders,
            waSpend: waInfo.totalSpend,
            handledBy: Array.from(waInfo.handledBy),
          });
        }
      }
    });

    // Sort cross-channel rows by WA spend descending
    crossChannelRows.sort((a, b) => b.waSpend - a.waSpend || b.waPaidOrders - a.waPaidOrders);

    // Deduplicated unique customer phones across both channels
    const allPhones = new Set<string>([
      ...Object.keys(waCustomerMap),
      ...Array.from(tiktokPhoneSet),
    ]);

    return {
      totalUniqueCustomers: allPhones.size,
      totalCombinedOrders: filteredWa.length + filteredTikTok.length,
      waTotalOrders: filteredWa.length,
      waPaidOrders,
      waPaidRevenue,
      waUniqueCustomers: Object.keys(waCustomerMap).length,
      tiktokUniqueCustomers: filteredTikTok.length,
      tiktokTotalQty,
      crossChannelRows,
    };
  }, [crmOrders, customerProfiles, selectedPeriod]);

  // Filter cross-channel list by search term
  const filteredCrossList = useMemo(() => {
    if (!searchTerm.trim()) return metrics.crossChannelRows;
    const q = searchTerm.toLowerCase();
    return metrics.crossChannelRows.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.kota.toLowerCase().includes(q) ||
        c.varianFavorit.toLowerCase().includes(q) ||
        c.handledBy.some((h) => h.toLowerCase().includes(q))
    );
  }, [metrics.crossChannelRows, searchTerm]);

  const activePeriodLabel =
    selectedPeriod === 'all' ? 'Semua Periode (All-Time)' : formatMonthKeyLabel(selectedPeriod);

  return (
    <div className="space-y-4">
      {/* Executive Header Banner + Period Selector */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-[#0d4f3e] rounded-2xl p-5 text-white shadow-card relative overflow-hidden">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-2xs font-semibold uppercase tracking-wider">
                <Globe className="w-3.5 h-3.5" />
                <span>Executive Overview · Target CTDO 25 Nov 2026</span>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-slate-200 border border-white/15 text-2xs font-medium">
                Siap Integrasi Data Gurita Market
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Ringkasan Multi-Kanal &amp; Deduplikasi Data
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
              Ringkasan eksekutif lintas kanal dari <strong>WA Commerce</strong> dan{' '}
              <strong>E-Commerce Marketplace (TikTok / Gurita Market)</strong> dengan standarisasi 5
              pilar CTDO: Pemisahan Kanal, Definisi Order, Deduplikasi Customer, Revenue, dan
              Conversion.
            </p>
          </div>

          {/* Period Selector */}
          <div className="shrink-0 bg-white/10 backdrop-blur-md border border-white/15 rounded-xl p-3 min-w-[240px]">
            <label
              htmlFor="multi-channel-period"
              className="flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-emerald-200 mb-1.5"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Filter Periode Data</span>
            </label>
            <select
              id="multi-channel-period"
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="w-full py-2 px-3 text-xs font-bold text-slate-900 bg-white rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400 cursor-pointer"
            >
              <option value="all">Semua Periode (All-Time)</option>
              {periodOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="text-3xs text-slate-300 mt-1.5">
              Aktif: <strong className="text-white">{activePeriodLabel}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Konsolidasi Metrics Cards (Dynamic by Period) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Total Deduplicated Customers */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-violet-50 border border-violet-100 text-violet-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-400 block">
              Customer Unik (Deduplikasi)
            </span>
            <div className="text-xl font-extrabold text-slate-900 font-mono">
              {formatNumber(metrics.totalUniqueCustomers)}{' '}
              <span className="text-xs font-normal text-slate-500">Orang</span>
            </div>
            <span className="text-3xs text-emerald-600 font-semibold block truncate">
              WA: {formatNumber(metrics.waUniqueCustomers)} · TikTok:{' '}
              {formatNumber(metrics.tiktokUniqueCustomers)}
            </span>
          </div>
        </div>

        {/* Card 2: WA Commerce Revenue */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-400 block">
              Revenue WA Commerce (PAID)
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-[#127a60] font-mono truncate">
              {formatCurrencyIDR(metrics.waPaidRevenue)}
            </div>
            <span className="text-3xs text-slate-500 block truncate">
              {formatNumber(metrics.waPaidOrders)} PAID / {formatNumber(metrics.waTotalOrders)} Total Order
            </span>
          </div>
        </div>

        {/* Card 3: E-Commerce TikTok Volume */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-400 block">
              E-Commerce TikTok Volume
            </span>
            <div className="text-xl font-extrabold text-blue-600 font-mono">
              {formatNumber(metrics.tiktokTotalQty)}{' '}
              <span className="text-xs font-normal text-slate-500">Botol</span>
            </div>
            <span className="text-3xs text-slate-500 block truncate">
              {formatNumber(metrics.tiktokUniqueCustomers)} Pembeli Unik di NocoDB
            </span>
          </div>
        </div>

        {/* Card 4: Cross-Channel Overlap */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-400 block">
              Cross-Channel (Overlap VIP)
            </span>
            <div className="text-xl font-extrabold text-amber-600 font-mono">
              {formatNumber(metrics.crossChannelRows.length)}{' '}
              <span className="text-xs font-normal text-slate-500">Customer</span>
            </div>
            <span className="text-3xs text-amber-700 font-semibold block truncate">
              {selectedPeriod === 'all'
                ? 'Beli di TikTok + Repeat di WA CS'
                : 'Overlap aktif di periode ini'}
            </span>
          </div>
        </div>
      </div>

      {/* 5 Pilar Standarisasi CTDO Info Box */}
      <div className="bg-white rounded-xl p-4 sm:p-5 border border-slate-200/80 shadow-card space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#127a60]" />
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Standarisasi 5 Definisi Kanal &amp; Data (CTDO Specification)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <span className="font-bold text-slate-900 block mb-1">1. Definisi Kanal</span>
            <p className="text-2xs text-slate-600 leading-relaxed">
              <strong>WA Commerce:</strong> Penjualan direct closing CS via chat WhatsApp.<br />
              <strong>E-Commerce:</strong> Penjualan direct marketplace (TikTok / Gurita).<br />
              <strong>Multi-Kanal:</strong> Konsolidasi lintas kanal.
            </p>
          </div>

          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <span className="font-bold text-slate-900 block mb-1">2. Definisi Order</span>
            <p className="text-2xs text-slate-600 leading-relaxed">
              <strong>WA:</strong> Transaksi berstatus <code>PAID</code> di WACOMMERCE.<br />
              <strong>E-Commerce:</strong> Pesanan <code>Completed / Shipped</code> dengan{' '}
              <code>External_id</code> marketplace.
            </p>
          </div>

          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <span className="font-bold text-slate-900 block mb-1">3. Definisi Customer</span>
            <p className="text-2xs text-slate-600 leading-relaxed">
              <strong>Unique ID:</strong> Normalisasi No. HP (<code>628...</code>).<br />
              Customer yang order di TikTok dan WA disatukan identitasnya (deduplikasi), menghasilkan{' '}
              <strong>{formatNumber(metrics.totalUniqueCustomers)} Unique Humans</strong>.
            </p>
          </div>

          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <span className="font-bold text-slate-900 block mb-1">4. Definisi Revenue</span>
            <p className="text-2xs text-slate-600 leading-relaxed">
              <strong>WA:</strong> Net Shipping (dasar hitungan komisi &amp; bonus CS).<br />
              <strong>TikTok:</strong> GMV produk botol terjual.<br />
              <strong>Konsolidasi:</strong> Total omzet gabungan brand Scentplus.
            </p>
          </div>

          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <span className="font-bold text-slate-900 block mb-1">5. Definisi Conversion</span>
            <p className="text-2xs text-slate-600 leading-relaxed">
              <strong>WA Conversion:</strong> Closing Won / Leads Baru CS.<br />
              <strong>Marketplace Callback:</strong> % Customer TikTok yang berhasil di-closing kembali
              oleh tim CS.
            </p>
          </div>
        </div>
      </div>

      {/* Tabel Lengkap Customer Cross-Channel (Full Overlap) */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-card overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex flex-wrap items-center gap-2">
              <span>
                ⭐ Daftar {metrics.crossChannelRows.length} Customer Cross-Channel (Overlap Lintas Kanal)
              </span>
              <span className="text-3xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-300">
                15 Paid · 3 Leads WA (Belum Closing)
              </span>
            </h3>
            <p className="text-2xs text-slate-500 mt-0.5">
              Bukti validasi deduplikasi ({activePeriodLabel}): Customer yang terdaftar di TikTok dan
              memiliki riwayat pesanan/interaksi di WA Commerce.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama, WA, CS..."
                className="pl-7 pr-2.5 py-1 text-2xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#127a60]"
              />
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('customer-profiling')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#127a60] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition cursor-pointer"
            >
              <span>Buka Modul Profiling</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 border-collapse">
            <thead className="bg-slate-50/70 text-2xs uppercase tracking-wider text-slate-500 border-b border-slate-200 font-bold">
              <tr>
                <th className="py-2.5 px-3.5 text-center w-12">#</th>
                <th className="py-2.5 px-3.5">Customer</th>
                <th className="py-2.5 px-3.5">No WhatsApp</th>
                <th className="py-2.5 px-3.5">Varian Favorit (TikTok)</th>
                <th className="py-2.5 px-3.5">Domisili</th>
                <th className="py-2.5 px-3.5 text-center">Order WA Commerce</th>
                <th className="py-2.5 px-3.5">Total Belanja WA CS</th>
                <th className="py-2.5 px-3.5">CS yang Menangani</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCrossList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 text-xs">
                    {selectedPeriod !== 'all'
                      ? `Tidak ada overlap di bulan ${activePeriodLabel} (pilih "Semua Periode (All-Time)" untuk melihat seluruh 18 customer lintas kanal).`
                      : 'Tidak ada customer cross-channel yang cocok dengan pencarian.'}
                  </td>
                </tr>
              ) : (
                filteredCrossList.map((item, idx) => (
                  <tr key={item.phone} className="hover:bg-slate-50/70 transition">
                    <td className="py-2.5 px-3.5 text-center font-mono text-2xs text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <span className="font-bold text-slate-900">{item.nama}</span>
                      <div className="text-3xs text-slate-400">
                        TikTok: {item.tiktokQty} botol ({item.tiktokLastOrder})
                      </div>
                    </td>
                    <td className="py-2.5 px-3.5 font-mono text-2xs text-slate-600">
                      {item.phone}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <span className="inline-flex px-2 py-0.5 rounded-md text-2xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                        {item.varianFavorit}
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 text-2xs text-slate-600">
                      {item.kota}, {item.provinsi}
                    </td>
                    <td className="py-2.5 px-3.5 text-center font-bold font-mono text-slate-800">
                      {item.waPaidOrders > 0 ? (
                        <span>{item.waPaidOrders}x Paid</span>
                      ) : (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-3xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          Belum Closing
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 font-bold font-mono text-[#127a60]">
                      {item.waPaidOrders > 0 ? (
                        formatCurrencyIDR(item.waSpend)
                      ) : (
                        <span className="text-slate-400 font-normal text-2xs italic">
                          Rp 0 (Unpaid)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        CS {item.handledBy.length > 0 ? item.handledBy.join(', ') : '-'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
