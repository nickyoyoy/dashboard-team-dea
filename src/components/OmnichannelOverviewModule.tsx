import React, { useState } from 'react';
import { CustomerProfileRecord } from '../types';
import channelAuditData from '../data/channelAuditSummary.json';
import {
  Globe,
  Users,
  ShoppingBag,
  ExternalLink,
  ShieldCheck,
  TrendingUp,
  Award,
  Search,
} from 'lucide-react';

interface OmnichannelOverviewModuleProps {
  onNavigateTab: (tab: 'customer-profiling' | 'crm-cs' | 'customer-happiness') => void;
  customerProfiles: CustomerProfileRecord[];
}

export const OmnichannelOverviewModule: React.FC<OmnichannelOverviewModuleProps> = ({
  onNavigateTab,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const crossData = channelAuditData.crossChannel;

  // Filter cross-channel list
  const filteredCrossList = crossData.overlapSamples.filter((c) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      c.tiktokCust.nama.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      c.tiktokCust.kota.toLowerCase().includes(q) ||
      c.handledBy.some((h: string) => h.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4">
      {/* Executive Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-[#0d4f3e] rounded-2xl p-5 text-white shadow-card relative overflow-hidden">
        <div className="relative z-10 max-w-4xl">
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
      </div>

      {/* 4 Konsolidasi Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Total Deduplicated Customers */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-violet-50 border border-violet-100 text-violet-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-400 block">
              Total Customer Unik (Deduplikasi)
            </span>
            <div className="text-xl font-extrabold text-slate-900 font-mono">
              4.210 <span className="text-xs font-normal text-slate-500">Orang</span>
            </div>
            <span className="text-3xs text-emerald-600 font-semibold">
              Dari 5.671 Total Transaksi (Normalisasi 628...)
            </span>
          </div>
        </div>

        {/* Card 2: WA Commerce Revenue */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-400 block">
              Revenue WA Commerce (PAID)
            </span>
            <div className="text-xl font-extrabold text-[#127a60] font-mono">
              Rp 1,06 Miliar
            </div>
            <span className="text-3xs text-slate-500">
              3.113 Order Paid Net Shipping (Dasar Komisi CS)
            </span>
          </div>
        </div>

        {/* Card 3: E-Commerce TikTok Volume */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-400 block">
              E-Commerce TikTok Orders
            </span>
            <div className="text-xl font-extrabold text-blue-600 font-mono">
              1.832 <span className="text-xs font-normal text-slate-500">Botol</span>
            </div>
            <span className="text-3xs text-slate-500">
              1.525 Pembeli Unik di NocoDB
            </span>
          </div>
        </div>

        {/* Card 4: Cross-Channel Overlap */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/90 shadow-card flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-400 block">
              Cross-Channel (Omnichannel VIP)
            </span>
            <div className="text-xl font-extrabold text-amber-600 font-mono">
              {crossData.overlapCount} <span className="text-xs font-normal text-slate-500">Customer</span>
            </div>
            <span className="text-3xs text-amber-700 font-semibold">
              Beli di TikTok + Repeat Order di WA CS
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
          {/* Pilar 1 */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <span className="font-bold text-slate-900 block mb-1">1. Definisi Kanal</span>
            <p className="text-2xs text-slate-600 leading-relaxed">
              <strong>WA Commerce:</strong> Penjualan direct closing CS via chat WhatsApp.<br />
              <strong>E-Commerce:</strong> Penjualan direct marketplace (TikTok/Shopee).<br />
              <strong>Omnichannel:</strong> Konsolidasi lintas kanal.
            </p>
          </div>

          {/* Pilar 2 */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <span className="font-bold text-slate-900 block mb-1">2. Definisi Order</span>
            <p className="text-2xs text-slate-600 leading-relaxed">
              <strong>WA:</strong> Transaksi berstatus <code>PAID</code> di WACOMMERCE.<br />
              <strong>E-Commerce:</strong> Pesanan <code>Completed / Shipped</code> dengan <code>External_id</code> marketplace.
            </p>
          </div>

          {/* Pilar 3 */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <span className="font-bold text-slate-900 block mb-1">3. Definisi Customer</span>
            <p className="text-2xs text-slate-600 leading-relaxed">
              <strong>Unique ID:</strong> Normalisasi No. HP (<code>628...</code>).<br />
              Customer yang order di TikTok dan WA disatukan identitasnya (deduplikasi), menghasilkan <strong>4.210 Unique Humans</strong>.
            </p>
          </div>

          {/* Pilar 4 */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <span className="font-bold text-slate-900 block mb-1">4. Definisi Revenue</span>
            <p className="text-2xs text-slate-600 leading-relaxed">
              <strong>WA:</strong> Net Shipping (dasar hitungan komisi &amp; bonus CS).<br />
              <strong>TikTok:</strong> GMV produk botol terjual.<br />
              <strong>Konsolidasi:</strong> Total omzet gabungan brand Scentplus.
            </p>
          </div>

          {/* Pilar 5 */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <span className="font-bold text-slate-900 block mb-1">5. Definisi Conversion</span>
            <p className="text-2xs text-slate-600 leading-relaxed">
              <strong>WA Conversion:</strong> Closing Won / Leads Baru CS.<br />
              <strong>Marketplace Callback:</strong> % Customer TikTok yang berhasil di-closing kembali oleh tim CS.
            </p>
          </div>
        </div>
      </div>

      {/* Tabel 18 Customer Cross-Channel (Omnichannel VIP Overlap) */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-card overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>⭐ Daftar 18 Customer Cross-Channel (Omnichannel Overlap)</span>
              <span className="text-3xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-300">
                Beli di TikTok + Belanja di WA CS
              </span>
            </h3>
            <p className="text-2xs text-slate-500 mt-0.5">
              Bukti validasi deduplikasi: Customer yang terdaftar di TikTok dan memiliki riwayat pesanan PAID di WA Commerce.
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
              <span>Buka Modul Profiling Lengkap</span>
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
              {filteredCrossList.map((item, idx) => (
                <tr key={item.phone} className="hover:bg-slate-50/70 transition">
                  <td className="py-2.5 px-3.5 text-center font-mono text-2xs text-slate-400">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3.5">
                    <span className="font-bold text-slate-900">{item.tiktokCust.nama}</span>
                  </td>
                  <td className="py-2.5 px-3.5 font-mono text-2xs text-slate-600">
                    {item.phone}
                  </td>
                  <td className="py-2.5 px-3.5">
                    <span className="inline-flex px-2 py-0.5 rounded-md text-2xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                      {item.tiktokCust.varianFavorit}
                    </span>
                  </td>
                  <td className="py-2.5 px-3.5 text-2xs text-slate-600">
                    {item.tiktokCust.kota}, {item.tiktokCust.provinsi}
                  </td>
                  <td className="py-2.5 px-3.5 text-center font-bold font-mono text-slate-800">
                    {item.waPaidOrders}x Order
                  </td>
                  <td className="py-2.5 px-3.5 font-bold font-mono text-[#127a60]">
                    Rp {item.waSpend.toLocaleString('id-ID')}
                  </td>
                  <td className="py-2.5 px-3.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      CS {item.handledBy.join(', ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
