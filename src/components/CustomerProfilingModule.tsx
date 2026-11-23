import React, { useState, useMemo } from 'react';
import { CustomerProfileRecord } from '../types';
import { formatNumber } from '../utils/formatters';
import {
  parseOrderDate,
  formatMonthKeyLabel,
  getCallbackRecency,
  CallbackRecencyBucket,
} from '../utils/dateHelpers';
import { updateCustomerStatusInNocoDB } from '../services/nocodbService';
import {
  Users,
  Search,
  RefreshCw,
  Flame,
  MessageCircle,
  ExternalLink,
  Copy,
  Check,
  MapPin,
  Sparkles,
  Calendar,
  ShoppingBag,
  Award,
  ChevronLeft,
  ChevronRight,
  Send,
  Download,
  X,
  CheckSquare,
} from 'lucide-react';

interface CustomerProfilingModuleProps {
  records: CustomerProfileRecord[];
  totalRows: number;
  dataSource: 'live' | 'snapshot';
  syncedAt: string;
  isSyncing: boolean;
  onRefresh: () => void;
  onRecordStatusChange?: (id: number, newStatus: string) => void;
}

export const CustomerProfilingModule: React.FC<CustomerProfilingModuleProps> = ({
  records,
  totalRows,
  dataSource,
  syncedAt,
  isSyncing,
  onRefresh,
  onRecordStatusChange,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVariant, setSelectedVariant] = useState('all');
  const [selectedTier, setSelectedTier] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedProvinsi, setSelectedProvinsi] = useState('all');
  const [selectedSegment, setSelectedSegment] = useState<
    'all' | 'omnichannel_paid' | 'omnichannel_unpaid' | 'tiktok_only'
  >('all');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
  const [selectedRecency, setSelectedRecency] = useState<'all' | CallbackRecencyBucket>('all');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(15);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  // Broadcast & Multi-Select State (Poin 5 & 6 Meeting Team Dea)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
  const [bcVariant, setBcVariant] = useState<string>('all');
  const [bcProvinsi, setBcProvinsi] = useState<string>('all');
  const [bcTier, setBcTier] = useState<string>('all');
  const [bcSearch, setBcSearch] = useState<string>('');
  const [broadcastTemplate, setBroadcastTemplate] = useState(
    'Halo Kak {nama}, terima kasih sudah pernah order parfum Scentplus varian {varian}! Spesial bulan ini ada promo eksklusif buat Kakak. Boleh saya kirimkan katalog promonya Kak?'
  );
  const [sentQueueIds, setSentQueueIds] = useState<Set<number>>(new Set());

  // Extract unique filter options
  const variantOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    records.forEach((r) => {
      counts[r.varianFavorit] = (counts[r.varianFavorit] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
  }, [records]);

  const provinsiOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    records.forEach((r) => {
      if (r.provinsi && r.provinsi !== '-') {
        counts[r.provinsi] = (counts[r.provinsi] || 0) + 1;
      }
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
  }, [records]);

  const periodOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    records.forEach((r) => {
      const { monthKey } = parseOrderDate(r.terakhirBelanja);
      if (monthKey) {
        counts[monthKey] = (counts[monthKey] || 0) + 1;
      }
    });
    return Object.entries(counts)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([key, count]) => ({
        key,
        label: formatMonthKeyLabel(key),
        count,
      }));
  }, [records]);

  // Compute KPI metrics
  const totalCustomers = records.length;
  const topSpendersCount = useMemo(
    () => records.filter((r) => r.totalBelanjaQty >= 3).length,
    [records]
  );
  const readyCallbackCount = useMemo(
    () => records.filter((r) => r.statusFollowUp === 'Siap Ditawari Promo').length,
    [records]
  );
  const omnichannelCount = useMemo(
    () => records.filter((r) => r.isOmnichannel).length,
    [records]
  );
  const omnichannelPaidCount = useMemo(
    () => records.filter((r) => r.isOmnichannel && (r.waCommerceOrders || 0) > 0).length,
    [records]
  );
  const omnichannelUnpaidCount = useMemo(
    () => records.filter((r) => r.isOmnichannel && (!r.waCommerceOrders || r.waCommerceOrders === 0)).length,
    [records]
  );
  const topVariant = variantOptions[0]?.name || 'Dominant (Pro Player)';

  // Filtering
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      // Search text (Name, Phone, City)
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchName = r.nama.toLowerCase().includes(q);
        const matchPhone = r.kontak.includes(q);
        const matchCity = r.kota.toLowerCase().includes(q);
        const matchVariant = r.varianFavorit.toLowerCase().includes(q);
        if (!matchName && !matchPhone && !matchCity && !matchVariant) return false;
      }

      // Segment filter (Omnichannel Paid vs Leads WA Belum Closing vs TikTok Only)
      if (
        selectedSegment === 'omnichannel_paid' &&
        (!r.isOmnichannel || (r.waCommerceOrders || 0) === 0)
      ) {
        return false;
      }
      if (
        selectedSegment === 'omnichannel_unpaid' &&
        (!r.isOmnichannel || (r.waCommerceOrders || 0) > 0)
      ) {
        return false;
      }
      if (selectedSegment === 'tiktok_only' && r.isOmnichannel) {
        return false;
      }

      // Variant filter
      if (selectedVariant !== 'all' && r.varianFavorit !== selectedVariant) {
        return false;
      }

      // Tier filter
      if (selectedTier !== 'all') {
        if (selectedTier === 'top' && r.totalBelanjaQty < 5) return false;
        if (selectedTier === 'high' && (r.totalBelanjaQty < 3 || r.totalBelanjaQty >= 5)) return false;
        if (selectedTier === 'repeat' && r.totalBelanjaQty !== 2) return false;
        if (selectedTier === 'new' && r.totalBelanjaQty !== 1) return false;
      }

      // Status filter
      if (selectedStatus !== 'all' && r.statusFollowUp !== selectedStatus) {
        return false;
      }

      // Provinsi filter
      if (selectedProvinsi !== 'all' && r.provinsi !== selectedProvinsi) {
        return false;
      }

      // Period (Month) & Callback Recency filter
      if (selectedPeriod !== 'all' || selectedRecency !== 'all') {
        const parsed = parseOrderDate(r.terakhirBelanja);
        if (selectedPeriod !== 'all' && parsed.monthKey !== selectedPeriod) {
          return false;
        }
        if (selectedRecency !== 'all') {
          const recency = getCallbackRecency(parsed.daysAgo);
          if (recency.bucket !== selectedRecency) {
            return false;
          }
        }
      }

      return true;
    });
  }, [
    records,
    searchTerm,
    selectedSegment,
    selectedVariant,
    selectedTier,
    selectedStatus,
    selectedProvinsi,
    selectedPeriod,
    selectedRecency,
  ]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const currentPage = Math.min(page, totalPages - 1);
  const paginatedRecords = useMemo(() => {
    const start = currentPage * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  const handleCopyPhone = (phone: string) => {
    navigator.clipboard.writeText(phone);
    setCopiedPhone(phone);
    setTimeout(() => setCopiedPhone(null), 2000);
  };

  const handleStatusChange = async (id: number, newStatus: string) => {
    setUpdatingId(id);
    const ok = await updateCustomerStatusInNocoDB(id, newStatus);
    if (ok && onRecordStatusChange) {
      onRecordStatusChange(id, newStatus);
    }
    setUpdatingId(null);
  };

  // Helpers for Broadcast & WACommerce Quick Chat (Poin 5 & 6)
  const normalizePhoneForWa = (phone: string): string => {
    const digits = (phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return '62' + digits.slice(1);
    if (digits.startsWith('8')) return '62' + digits;
    return digits;
  };

  const renderBroadcastMessage = (customer: CustomerProfileRecord) => {
    return broadcastTemplate
      .replace(/\{nama\}/gi, customer.nama || 'Kak')
      .replace(/\{varian\}/gi, customer.varianFavorit || 'Scentplus')
      .replace(/\{provinsi\}/gi, customer.provinsi || customer.kota || '');
  };

  const getTierLabelText = (qty: number): string => {
    if (qty >= 5) return 'Top Spender';
    if (qty >= 3) return 'High Spender';
    if (qty === 2) return 'Repeat Buyer';
    return 'New Buyer';
  };

  // Daftar kandidat yang cocok dengan Matriks Filter di dalam Modal Broadcast
  const modalFilteredCandidates = useMemo(() => {
    return records.filter((r) => {
      if (!normalizePhoneForWa(r.kontak)) return false;
      if (bcVariant !== 'all' && r.varianFavorit !== bcVariant) return false;
      if (bcProvinsi !== 'all' && r.provinsi !== bcProvinsi) return false;
      if (bcTier !== 'all') {
        if (bcTier === 'top' && r.totalBelanjaQty < 5) return false;
        if (bcTier === 'high' && (r.totalBelanjaQty < 3 || r.totalBelanjaQty >= 5)) return false;
        if (bcTier === 'repeat' && r.totalBelanjaQty !== 2) return false;
        if (bcTier === 'new' && r.totalBelanjaQty !== 1) return false;
      }
      if (bcSearch.trim()) {
        const q = bcSearch.toLowerCase();
        const match =
          r.nama.toLowerCase().includes(q) ||
          r.kontak.includes(q) ||
          (r.kota || '').toLowerCase().includes(q) ||
          (r.provinsi || '').toLowerCase().includes(q) ||
          r.varianFavorit.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [records, bcVariant, bcProvinsi, bcTier, bcSearch]);

  // Target final untuk tombol luar (tabel utama)
  const broadcastTargets = useMemo(() => {
    if (selectedIds.size > 0) {
      return records.filter((r) => selectedIds.has(r.id) && normalizePhoneForWa(r.kontak));
    }
    return filteredRecords.filter((r) => Boolean(normalizePhoneForWa(r.kontak)));
  }, [records, filteredRecords, selectedIds]);

  // Target final aktif di dalam modal (jika ada centang manual -> pakai yang dicentang, jika tidak -> pakai semua hasil matriks filter)
  const activeModalBroadcastTargets = useMemo(() => {
    if (selectedIds.size > 0) {
      return records.filter((r) => selectedIds.has(r.id) && normalizePhoneForWa(r.kontak));
    }
    return modalFilteredCandidates;
  }, [records, selectedIds, modalFilteredCandidates]);

  const handleOpenBroadcastModal = () => {
    setBcVariant(selectedVariant);
    setBcProvinsi(selectedProvinsi);
    setBcTier(selectedTier);
    setBcSearch(searchTerm);
    setIsBroadcastModalOpen(true);
  };

  const handleSelectAllModalCandidates = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      modalFilteredCandidates.forEach((c) => next.add(c.id));
      return next;
    });
  };

  const toggleSelectRow = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    const pageIds = paginatedRecords.map((r) => r.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds(new Set(filteredRecords.map((r) => r.id)));
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleExportBroadcastCsv = () => {
    const headers = ['name', 'phone', 'tier_belanja', 'total_botol', 'varian_favorit', 'provinsi', 'kota', 'pesan_promo'];
    const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = activeModalBroadcastTargets.map((c) => [
      escapeCsv(c.nama),
      escapeCsv(normalizePhoneForWa(c.kontak)),
      escapeCsv(getTierLabelText(c.totalBelanjaQty)),
      escapeCsv(String(c.totalBelanjaQty || 0)),
      escapeCsv(c.varianFavorit),
      escapeCsv(c.provinsi || ''),
      escapeCsv(c.kota || ''),
      escapeCsv(renderBroadcastMessage(c)),
    ]);
    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `broadcast_wacommerce_tiktok_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendQueueItem = (customer: CustomerProfileRecord) => {
    const phone = normalizePhoneForWa(customer.kontak);
    if (!phone) return;
    const msg = renderBroadcastMessage(customer);
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    setSentQueueIds((prev) => new Set(prev).add(customer.id));
  };

  // Helper for variant badge styling
  const getVariantBadgeStyle = (variant: string) => {
    const v = variant.toLowerCase();
    if (v.includes('dominant')) {
      return 'bg-purple-50 text-purple-700 border-purple-200';
    }
    if (v.includes('925')) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (v.includes('side effect') || v.includes('h12ny')) {
      return 'bg-blue-50 text-blue-700 border-blue-200';
    }
    if (v.includes('warm greatness')) {
      return 'bg-amber-50 text-amber-700 border-amber-200';
    }
    if (v.includes('505') || v.includes('place') || v.includes('black')) {
      return 'bg-slate-100 text-slate-800 border-slate-300';
    }
    return 'bg-rose-50 text-rose-700 border-rose-200';
  };

  const getTierBadge = (qty: number) => {
    if (qty >= 5) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
          <Award className="w-3 h-3 text-amber-600" /> Top Spender
        </span>
      );
    }
    if (qty >= 3) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-semibold bg-orange-50 text-orange-700 border border-orange-200">
          <Flame className="w-3 h-3 text-orange-500" /> High Spender
        </span>
      );
    }
    if (qty === 2) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
          <Sparkles className="w-3 h-3 text-blue-500" /> Repeat Buyer
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-2xs text-slate-600 bg-slate-100 border border-slate-200">
        New Buyer
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="bg-white rounded-xl px-4 py-3 border border-slate-200/80 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-10 h-10 rounded-xl bg-violet-50 border border-violet-100 text-violet-600 flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
                Customer Profiling &amp; Promo · TikTok Marketplace
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 text-2xs px-2.5 py-0.5 rounded-full font-semibold border ${
                  dataSource === 'live'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    dataSource === 'live' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                  aria-hidden="true"
                />
                {dataSource === 'live'
                  ? 'NocoDB Live Connected (Dokploy)'
                  : 'NocoDB Local Snapshot'}
              </span>
              {syncedAt && (
                <span className="text-2xs text-slate-400 font-mono">Sync: {syncedAt}</span>
              )}
            </div>
            <p className="text-2xs text-slate-500 mt-0.5 truncate">
              Profiling 4 data utama CS: Varian Parfum Favorit, Terakhir Belanja (Callback), Total Belanja (Top Spender), dan Domisili.
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/90 rounded-lg transition disabled:opacity-50 cursor-pointer"
            title="Sinkronisasi data terbaru dari NocoDB"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-emerald-600' : ''}`} />
            <span>{isSyncing ? 'Menyinkronkan...' : 'Sync Live'}</span>
          </button>
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Total Customer Profiling */}
        <div className="bg-gradient-to-br from-violet-50/60 via-white to-white rounded-xl p-3.5 border border-violet-100/90 shadow-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-100/80 border border-violet-200 text-violet-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-500 block">
              Total Customer Database
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-slate-900 font-mono">
              {formatNumber(totalRows || totalCustomers)}
              <span className="text-xs font-normal text-slate-500 ml-1">Customer</span>
            </div>
            <span className="text-2xs text-violet-600 font-medium">100% Terprofiling</span>
          </div>
        </div>

        {/* Card 2: Top Spenders Club */}
        <div className="bg-gradient-to-br from-amber-50/60 via-white to-white rounded-xl p-3.5 border border-amber-100/90 shadow-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100/80 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-500 block">
              Top Spenders (3+ Botol)
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-amber-600 font-mono">
              {formatNumber(topSpendersCount)}
              <span className="text-xs font-normal text-slate-500 ml-1">VIP Buyers</span>
            </div>
            <span className="text-2xs text-slate-500">Prioritas Promo Bundling</span>
          </div>
        </div>

        {/* Card 3: Top Variant */}
        <div className="bg-gradient-to-br from-emerald-50/60 via-white to-white rounded-xl p-3.5 border border-emerald-100/90 shadow-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100/80 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-500 block">
              Varian Paling Favorit
            </span>
            <div className="text-sm sm:text-base font-extrabold text-slate-900 truncate" title={topVariant}>
              {topVariant}
            </div>
            <span className="text-2xs text-emerald-600 font-medium">Paling Banyak Dibeli Ulang</span>
          </div>
        </div>

        {/* Card 4: Siap Callback / Promo */}
        <div className="bg-gradient-to-br from-blue-50/60 via-white to-white rounded-xl p-3.5 border border-blue-100/90 shadow-card flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100/80 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="text-2xs font-semibold uppercase tracking-wider text-slate-500 block">
              Siap Ditawari Promo
            </span>
            <div className="text-lg sm:text-xl font-extrabold text-blue-600 font-mono">
              {formatNumber(readyCallbackCount)}
              <span className="text-xs font-normal text-slate-500 ml-1">Kontak WA</span>
            </div>
            <span className="text-2xs text-slate-500">1-Click Direct Chat</span>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-xl p-3.5 border border-slate-200/80 shadow-card space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(0);
              }}
              placeholder="Cari nama customer, nomor WhatsApp (628...), kota domisili..."
              className="w-full pl-9 pr-3 py-2 text-xs text-slate-800 bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] transition"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-2xs text-slate-400 hover:text-slate-600 px-1.5 py-0.5 rounded bg-slate-200"
              >
                Clear
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Segment (Omnichannel / TikTok Only) */}
            <div className="relative">
              <select
                aria-label="Filter Segment Kanal"
                value={selectedSegment}
                onChange={(e) => {
                  setSelectedSegment(
                    e.target.value as 'all' | 'omnichannel_paid' | 'omnichannel_unpaid' | 'tiktok_only'
                  );
                  setPage(0);
                }}
                className="py-1.5 px-3 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100/80 border border-amber-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
              >
                <option value="all">Semua Segment ({records.length})</option>
                <option value="omnichannel_paid">Omnichannel Paid ({omnichannelPaidCount})</option>
                <option value="omnichannel_unpaid">Leads WA (Belum Closing) ({omnichannelUnpaidCount})</option>
                <option value="tiktok_only">TikTok Only ({records.length - omnichannelCount})</option>
              </select>
            </div>

            {/* Filter Varian */}
            <div className="relative">
              <select
                aria-label="Filter Varian Favorit"
                value={selectedVariant}
                onChange={(e) => {
                  setSelectedVariant(e.target.value);
                  setPage(0);
                }}
                className="py-1.5 px-3 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
              >
                <option value="all">Semua Varian ({variantOptions.length})</option>
                {variantOptions.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.count})
                  </option>
                ))}
              </select>
            </div>

            {/* Filter Tier Spender */}
            <div className="relative">
              <select
                aria-label="Filter Tier Spender"
                value={selectedTier}
                onChange={(e) => {
                  setSelectedTier(e.target.value);
                  setPage(0);
                }}
                className="py-1.5 px-3 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
              >
                <option value="all">Semua Tier Belanja</option>
                <option value="top">Top Spender (5+ Botol)</option>
                <option value="high">High Spender (3-4 Botol)</option>
                <option value="repeat">Repeat Buyer (2 Botol)</option>
                <option value="new">New Buyer (1 Botol)</option>
              </select>
            </div>

            {/* Filter Status Follow Up */}
            <div className="relative">
              <select
                aria-label="Filter Status Follow Up"
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setPage(0);
                }}
                className="py-1.5 px-3 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
              >
                <option value="all">Semua Status CS</option>
                <option value="Siap Ditawari Promo">Siap Ditawari Promo</option>
                <option value="Sudah Dihubungi">Sudah Dihubungi</option>
                <option value="Tertarik / Tanya-Tanya">Tertarik / Tanya-Tanya</option>
                <option value="Closing Beli">Closing Beli</option>
                <option value="Tidak Merespon">Tidak Merespon</option>
              </select>
            </div>

            {/* Filter Provinsi */}
            <div className="relative">
              <select
                aria-label="Filter Provinsi Domisili"
                value={selectedProvinsi}
                onChange={(e) => {
                  setSelectedProvinsi(e.target.value);
                  setPage(0);
                }}
                className="py-1.5 px-3 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
              >
                <option value="all">Semua Provinsi</option>
                {provinsiOptions.slice(0, 15).map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} ({p.count})
                  </option>
                ))}
              </select>
            </div>

            {/* Filter Periode (Bulan Belanja Terakhir) */}
            <div className="relative">
              <select
                aria-label="Filter Periode Belanja"
                value={selectedPeriod}
                onChange={(e) => {
                  setSelectedPeriod(e.target.value);
                  setPage(0);
                }}
                className="py-1.5 px-3 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
              >
                <option value="all">Semua Periode</option>
                {periodOptions.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label} ({p.count})
                  </option>
                ))}
              </select>
            </div>

            {/* Filter Timing Callback (Recency) */}
            <div className="relative">
              <select
                aria-label="Filter Timing Callback"
                value={selectedRecency}
                onChange={(e) => {
                  setSelectedRecency(e.target.value as 'all' | CallbackRecencyBucket);
                  setPage(0);
                }}
                className="py-1.5 px-3 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
              >
                <option value="all">Semua Timing Callback</option>
                <option value="recent">Baru Beli (&lt;30 Hari)</option>
                <option value="ideal">Ideal Callback (30–90 Hari)</option>
                <option value="followup">Follow-Up (90–180 Hari)</option>
                <option value="winback">Winback (&gt;180 Hari)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Filter results info & Broadcast Action Bar (Poin 5 Meeting Team Dea) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-2xs text-slate-500 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Menampilkan <span className="font-bold text-slate-800">{filteredRecords.length}</span> dari{' '}
              <span className="font-bold text-slate-800">{records.length}</span> customer terdaftar.
            </span>
            {selectedIds.size > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                <CheckSquare className="w-3 h-3" />
                {selectedIds.size} dipilih
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="text-emerald-700 hover:text-emerald-950 underline ml-1 cursor-pointer"
                >
                  Batal
                </button>
              </span>
            ) : (
              filteredRecords.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  className="text-slate-600 hover:text-emerald-700 font-semibold underline cursor-pointer"
                >
                  Pilih Semua ({filteredRecords.length})
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2">
            {(selectedVariant !== 'all' ||
              selectedTier !== 'all' ||
              selectedStatus !== 'all' ||
              selectedProvinsi !== 'all' ||
              selectedSegment !== 'all' ||
              selectedPeriod !== 'all' ||
              selectedRecency !== 'all' ||
              searchTerm) && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedVariant('all');
                  setSelectedTier('all');
                  setSelectedStatus('all');
                  setSelectedProvinsi('all');
                  setSelectedSegment('all');
                  setSelectedPeriod('all');
                  setSelectedRecency('all');
                  setPage(0);
                }}
                className="text-emerald-700 hover:text-emerald-800 font-semibold cursor-pointer underline"
              >
                Reset Filter
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenBroadcastModal}
              disabled={records.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-2xs font-bold text-white bg-[#127a60] hover:bg-emerald-800 shadow-xs transition disabled:opacity-40 cursor-pointer"
              title="Broadcast promo berdasarkan matriks Varian Parfum, Provinsi, Nama, atau pilih manual"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                Broadcast Promo ({selectedIds.size > 0 ? `${selectedIds.size} Dipilih` : `${broadcastTargets.length} Target`})
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Profiling Table */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700 border-collapse">
            <thead className="bg-slate-50/90 text-2xs uppercase tracking-wider text-slate-500 border-b border-slate-200/80 font-bold">
              <tr>
                <th className="py-3 px-2.5 text-center w-10">
                  <input
                    type="checkbox"
                    aria-label="Pilih semua baris di halaman ini"
                    checked={
                      paginatedRecords.length > 0 &&
                      paginatedRecords.every((r) => selectedIds.has(r.id))
                    }
                    onChange={toggleSelectPage}
                    className="rounded border-slate-300 text-[#127a60] focus:ring-[#127a60] cursor-pointer"
                  />
                </th>
                <th className="py-3 px-2 text-center w-10">#</th>
                <th className="py-3 px-3.5">Customer &amp; Kontak</th>
                <th className="py-3 px-3.5">Varian Parfum Favorit</th>
                <th className="py-3 px-3.5">Terakhir Belanja (Callback)</th>
                <th className="py-3 px-3.5 text-center">Total Belanja (Top Spender)</th>
                <th className="py-3 px-3.5">Domisili</th>
                <th className="py-3 px-3.5">Status Follow Up CS</th>
                <th className="py-3 px-3.5 text-center">Aksi Chat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">
                    Tidak ada data customer yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((c, index) => {
                  const globalIndex = currentPage * pageSize + index + 1;
                  const isCopied = copiedPhone === c.kontak;
                  const isUpdating = updatingId === c.id;
                  const isChecked = selectedIds.has(c.id);

                  return (
                    <tr
                      key={c.id || globalIndex}
                      className={`hover:bg-slate-50/70 transition-colors group ${
                        isChecked ? 'bg-emerald-50/40' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-2.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${c.nama}`}
                          checked={isChecked}
                          onChange={() => toggleSelectRow(c.id)}
                          className="rounded border-slate-300 text-[#127a60] focus:ring-[#127a60] cursor-pointer"
                        />
                      </td>

                      {/* # Number */}
                      <td className="py-3 px-2 text-center font-mono text-2xs text-slate-400">
                        {globalIndex}
                      </td>

                      {/* Customer & Kontak */}
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-900 group-hover:text-[#127a60] transition truncate max-w-[170px]">
                            {c.nama}
                          </span>
                          {c.isOmnichannel && (
                            (c.waCommerceOrders || 0) > 0 ? (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-3xs font-extrabold bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-2xs cursor-help"
                                title={`Omnichannel Paid: Beli di TikTok & ${c.waCommerceOrders}x order PAID di WA Commerce (CS: ${c.waHandledBy?.join(', ') || 'Team CS'}) Total: Rp ${(c.waCommerceSpend || 0).toLocaleString('id-ID')}`}
                              >
                                Omnichannel Paid
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-3xs font-bold bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs cursor-help"
                                title={`Leads WA (Belum Closing): Customer ini pernah tercatat di WA Commerce tapi status pesanan UNPAID (CS: ${c.waHandledBy?.join(', ') || 'Team CS'}), lalu belanja di TikTok.`}
                              >
                                Leads WA
                              </span>
                            )
                          )}
                        </div>
                        {c.isOmnichannel && (
                          (c.waCommerceOrders || 0) > 0 ? (
                            <div className="text-3xs text-amber-700 font-semibold mt-0.5">
                              Repeat di WA: Rp {((c.waCommerceSpend || 0) / 1000).toFixed(0)}k ({c.waCommerceOrders}x Paid · CS {c.waHandledBy?.join(', ')})
                            </div>
                          ) : (
                            <div className="text-3xs text-amber-800 font-semibold mt-0.5 flex items-center gap-1">
                              <span>Pernah di WA (CS {c.waHandledBy?.join(', ')}):</span>
                              <span className="px-1 py-0.5 rounded bg-amber-200/90 text-amber-950 font-bold border border-amber-300 text-3xs">
                                Belum Closing (Unpaid)
                              </span>
                            </div>
                          )
                        )}
                        <div className="flex items-center gap-1.5 mt-0.5 text-2xs font-mono text-slate-500">
                          <span>{c.kontak || '-'}</span>
                          {c.kontak && (
                            <button
                              type="button"
                              onClick={() => handleCopyPhone(c.kontak)}
                              className="text-slate-400 hover:text-slate-600 transition p-0.5 rounded cursor-pointer"
                              title="Salin No WhatsApp"
                            >
                              {isCopied ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Varian Favorit */}
                      <td className="py-3 px-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-2xs font-semibold border ${getVariantBadgeStyle(
                            c.varianFavorit
                          )}`}
                        >
                          {c.varianFavorit}
                        </span>
                      </td>

                      {/* Terakhir Belanja (Callback) */}
                      <td className="py-3 px-3.5">
                        {(() => {
                          const parsed = parseOrderDate(c.terakhirBelanja);
                          const recency = getCallbackRecency(parsed.daysAgo);
                          return (
                            <>
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                                <span>{c.terakhirBelanja}</span>
                              </div>
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 mt-1 rounded-md text-3xs font-semibold border ${recency.badgeClass}`}
                              >
                                {recency.label}
                              </span>
                            </>
                          );
                        })()}
                      </td>

                      {/* Total Belanja (Top Spender) */}
                      <td className="py-3 px-3.5 text-center">
                        <div className="text-sm font-extrabold text-slate-900 font-mono">
                          {c.totalBelanjaQty}{' '}
                          <span className="text-2xs font-normal text-slate-500">Botol</span>
                        </div>
                        <div className="mt-1">{getTierBadge(c.totalBelanjaQty)}</div>
                      </td>

                      {/* Domisili */}
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-1 text-xs font-semibold text-slate-800 truncate max-w-[150px]">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{c.kota || '-'}</span>
                        </div>
                        <div className="text-2xs text-slate-400 truncate max-w-[150px]">
                          {c.provinsi || '-'}
                        </div>
                      </td>

                      {/* Status Follow Up CS */}
                      <td className="py-3 px-3.5">
                        <div className="relative">
                          <select
                            aria-label={`Status Follow Up ${c.nama}`}
                            disabled={isUpdating}
                            value={c.statusFollowUp || 'Siap Ditawari Promo'}
                            onChange={(e) => handleStatusChange(c.id, e.target.value)}
                            className="text-2xs font-semibold py-1 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
                          >
                            <option value="Siap Ditawari Promo">Siap Ditawari Promo</option>
                            <option value="Sudah Dihubungi">Sudah Dihubungi</option>
                            <option value="Tertarik / Tanya-Tanya">Tertarik / Chat</option>
                            <option value="Closing Beli">Closing Beli</option>
                            <option value="Tidak Merespon">Tidak Merespon</option>
                          </select>
                          {isUpdating && (
                            <span className="text-2xs text-slate-400 ml-1">Menyimpan...</span>
                          )}
                        </div>
                      </td>

                      {/* Aksi Callback (WhatsApp 1-Click & Quick Chat WACommerce - Poin 6) */}
                      <td className="py-3 px-3.5 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          {c.templateChatWa ? (
                            <a
                              href={c.templateChatWa}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-2xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition cursor-pointer"
                              title="Buka Chat WhatsApp dengan draft penawaran promo varian favorit"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Chat WA</span>
                            </a>
                          ) : (
                            <span className="text-2xs text-slate-400">-</span>
                          )}
                          {normalizePhoneForWa(c.kontak) && (
                            <a
                              href={`https://dashboard.wacommerce.id/chats?search=${normalizePhoneForWa(c.kontak)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-2xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition cursor-pointer"
                              title="Buka langsung obrolan nomor ini di Inbox WACommerce"
                            >
                              <span>WACom</span>
                              <ExternalLink className="w-2.5 h-2.5 opacity-70" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="bg-slate-50/80 px-4 py-3 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>Baris per halaman:</span>
            <select
              aria-label="Pilih baris per halaman"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(0);
              }}
              className="py-1 px-2 text-xs font-semibold bg-white border border-slate-200 rounded-md cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={15}>15</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className="text-slate-400">|</span>
            <span>
              Halaman <span className="font-bold">{currentPage + 1}</span> dari{' '}
              <span className="font-bold">{totalPages}</span>
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={currentPage === 0}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              title="Halaman Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Page Buttons */}
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let pageNum = currentPage;
              if (totalPages <= 5) {
                pageNum = i;
              } else if (currentPage < 3) {
                pageNum = i;
              } else if (currentPage > totalPages - 4) {
                pageNum = totalPages - 5 + i;
              } else {
                pageNum = currentPage - 2 + i;
              }

              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setPage(pageNum)}
                  className={`w-7 h-7 text-xs font-semibold rounded-lg transition cursor-pointer ${
                    currentPage === pageNum
                      ? 'bg-[#127a60] text-white shadow-xs'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  {pageNum + 1}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={currentPage >= totalPages - 1}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
              title="Halaman Selanjutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Broadcast Promo Modal dengan Matriks Target (Varian Parfum, Provinsi, Nama, Select Manual) */}
      {isBroadcastModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Broadcast Promo Customer TikTok"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Send className="w-4 h-4 text-[#127a60]" />
                  Broadcast Promo Matriks ({activeModalBroadcastTargets.length} Target Aktif)
                </h3>
                <p className="text-2xs text-slate-500 mt-0.5">
                  Saring target berdasarkan <strong>Varian Parfum</strong>, <strong>Provinsi</strong>, <strong>Tier Belanja</strong>, <strong>Nama</strong>, atau <strong>centang manual</strong> di bawah.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBroadcastModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
                aria-label="Tutup modal broadcast"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* SECTION 1: MATRIKS FILTER TARGET (Varian, Provinsi, Nama) */}
              <div className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/90 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-2xs font-bold uppercase tracking-wider text-slate-700">
                    Matriks Target Broadcast
                  </span>
                  <div className="flex flex-wrap items-center gap-2 text-3xs">
                    <span className="text-slate-600">
                      Hasil Filter: <strong className="text-slate-900">{modalFilteredCandidates.length}</strong>
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="text-emerald-700 font-semibold">
                      Dipilih Manual: <strong>{selectedIds.size}</strong>
                    </span>
                    {(bcVariant !== 'all' || bcProvinsi !== 'all' || bcTier !== 'all' || bcSearch.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          setBcVariant('all');
                          setBcProvinsi('all');
                          setBcTier('all');
                          setBcSearch('');
                        }}
                        className="text-slate-600 hover:text-slate-900 underline font-semibold cursor-pointer ml-1"
                      >
                        Reset Filter
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {/* Filter Varian Parfum */}
                  <div>
                    <label htmlFor="bc-variant-filter" className="block text-3xs font-semibold text-slate-600 mb-1">
                      Varian Parfum
                    </label>
                    <select
                      id="bc-variant-filter"
                      value={bcVariant}
                      onChange={(e) => setBcVariant(e.target.value)}
                      className="w-full py-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
                    >
                      <option value="all">Semua Varian ({records.length})</option>
                      {variantOptions.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name} ({v.count})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Filter Provinsi */}
                  <div>
                    <label htmlFor="bc-provinsi-filter" className="block text-3xs font-semibold text-slate-600 mb-1">
                      Provinsi
                    </label>
                    <select
                      id="bc-provinsi-filter"
                      value={bcProvinsi}
                      onChange={(e) => setBcProvinsi(e.target.value)}
                      className="w-full py-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
                    >
                      <option value="all">Semua Provinsi</option>
                      {provinsiOptions.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.name} ({p.count})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Filter Tier Belanja */}
                  <div>
                    <label htmlFor="bc-tier-filter" className="block text-3xs font-semibold text-slate-600 mb-1">
                      Tier Belanja
                    </label>
                    <select
                      id="bc-tier-filter"
                      value={bcTier}
                      onChange={(e) => setBcTier(e.target.value)}
                      className="w-full py-1.5 px-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60] cursor-pointer"
                    >
                      <option value="all">Semua Tier</option>
                      <option value="top">Top Spender (≥5 Botol)</option>
                      <option value="high">High Spender (3–4 Botol)</option>
                      <option value="repeat">Repeat Buyer (2 Botol)</option>
                      <option value="new">New Buyer (1 Botol)</option>
                    </select>
                  </div>

                  {/* Cari Nama / No WA */}
                  <div>
                    <label htmlFor="bc-search-input" className="block text-3xs font-semibold text-slate-600 mb-1">
                      Cari Nama / No WA
                    </label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        id="bc-search-input"
                        type="text"
                        placeholder="Ketik nama customer..."
                        value={bcSearch}
                        onChange={(e) => setBcSearch(e.target.value)}
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#127a60]"
                      />
                    </div>
                  </div>
                </div>

                {/* Quick Manual Selection Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 text-3xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSelectAllModalCandidates}
                      disabled={modalFilteredCandidates.length === 0}
                      className="px-2.5 py-1 rounded-md bg-white hover:bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200 transition cursor-pointer disabled:opacity-40"
                    >
                      Centang Semua Hasil Filter ({modalFilteredCandidates.length})
                    </button>
                    {selectedIds.size > 0 && (
                      <button
                        type="button"
                        onClick={handleClearSelection}
                        className="px-2.5 py-1 rounded-md bg-white hover:bg-rose-50 text-rose-700 font-semibold border border-rose-200 transition cursor-pointer"
                      >
                        Hapus Centang Manual ({selectedIds.size})
                      </button>
                    )}
                  </div>
                  <span className="text-slate-500">
                    Mode aktif:{' '}
                    <strong className="text-slate-800">
                      {selectedIds.size > 0
                        ? `Pilihan Manual (${activeModalBroadcastTargets.length} org)`
                        : `Semua Hasil Matriks (${activeModalBroadcastTargets.length} org)`}
                    </strong>
                  </span>
                </div>
              </div>

              {/* SECTION 2: TEMPLATE EDITOR */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="broadcast-template-input" className="font-bold text-slate-800">
                    Template Pesan Promo
                  </label>
                  <span className="text-3xs text-slate-500 font-mono">
                    Variabel: <strong>{'{nama}'}</strong> · <strong>{'{varian}'}</strong> · <strong>{'{provinsi}'}</strong>
                  </span>
                </div>
                <textarea
                  id="broadcast-template-input"
                  rows={2}
                  value={broadcastTemplate}
                  onChange={(e) => setBroadcastTemplate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#127a60]"
                />
                {activeModalBroadcastTargets[0] && (
                  <div className="mt-1.5 p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-2xs text-emerald-950">
                    <span className="font-bold text-emerald-800 block mb-0.5">
                      Preview Pesan ({activeModalBroadcastTargets[0].nama}):
                    </span>
                    {renderBroadcastMessage(activeModalBroadcastTargets[0])}
                  </div>
                )}
              </div>

              {/* SECTION 3: OPSI 1 EXPORT CSV WACOMMERCE */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded text-3xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 mb-1">
                    Rekomendasi Aman Anti-Banned
                  </span>
                  <h4 className="font-bold text-slate-900 text-xs">
                    1. Export CSV Siap Upload ke Menu Broadcast WACommerce
                  </h4>
                  <p className="text-2xs text-slate-600 mt-0.5">
                    Berisi {activeModalBroadcastTargets.length} nomor format 628xx + nama + varian + provinsi + pesan personal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportBroadcastCsv}
                  disabled={activeModalBroadcastTargets.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-white bg-[#127a60] hover:bg-emerald-800 transition shrink-0 cursor-pointer disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download CSV ({activeModalBroadcastTargets.length})</span>
                </button>
              </div>

              {/* SECTION 4: DAFTAR TARGET & SELECT MANUAL + QUEUE SENDER */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs">
                      2. Daftar Target (Select Manual &amp; Antrean Kirim Cepat)
                    </h4>
                    <p className="text-3xs text-slate-500">
                      Centang baris untuk pilih manual · Terkirim sesi ini: <strong>{sentQueueIds.size}</strong> / {activeModalBroadcastTargets.length}
                    </p>
                  </div>
                  {(() => {
                    const nextTarget = activeModalBroadcastTargets.find((c) => !sentQueueIds.has(c.id));
                    return nextTarget ? (
                      <button
                        type="button"
                        onClick={() => handleSendQueueItem(nextTarget)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-2xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>Kirim Berikutnya ({nextTarget.nama.split(' ')[0]})</span>
                      </button>
                    ) : (
                      <span className="text-2xs font-bold text-emerald-700">
                        {activeModalBroadcastTargets.length === 0 ? 'Belum ada target' : 'Semua antrean terkirim'}
                      </span>
                    );
                  })()}
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                  {modalFilteredCandidates.length === 0 ? (
                    <div className="py-6 text-center text-2xs text-slate-400">
                      Tidak ada customer yang cocok dengan kombinasi filter Varian, Provinsi, dan Nama di atas.
                    </div>
                  ) : (
                    modalFilteredCandidates.slice(0, 80).map((c) => {
                      const isSent = sentQueueIds.has(c.id);
                      const isChecked = selectedIds.has(c.id);
                      const phone = normalizePhoneForWa(c.kontak);
                      return (
                        <div
                          key={c.id}
                          className={`px-3.5 py-2 flex items-center justify-between gap-2 ${
                            isChecked
                              ? 'bg-emerald-50/60'
                              : isSent
                              ? 'bg-slate-50/70'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              aria-label={`Pilih manual ${c.nama}`}
                              checked={isChecked}
                              onChange={() => toggleSelectRow(c.id)}
                              className="rounded border-slate-300 text-[#127a60] focus:ring-[#127a60] cursor-pointer shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 truncate flex items-center gap-1.5">
                                <span className="truncate">{c.nama}</span>
                                <span className="text-3xs font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                                  {getTierLabelText(c.totalBelanjaQty)} ({c.totalBelanjaQty} btl)
                                </span>
                                <span className="text-3xs font-normal px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                                  {c.varianFavorit}
                                </span>
                              </div>
                              <div className="text-3xs text-slate-500 font-mono truncate">
                                {phone} · {c.provinsi || c.kota || '-'}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSendQueueItem(c)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-3xs font-bold transition cursor-pointer ${
                                isSent
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              {isSent ? <Check className="w-3 h-3" /> : <MessageCircle className="w-3 h-3" />}
                              <span>{isSent ? 'Terkirim' : 'Kirim WA'}</span>
                            </button>
                            <a
                              href={`https://dashboard.wacommerce.id/chats?search=${phone}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-3xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition"
                              title="Buka di Inbox WACommerce"
                            >
                              <span>WACom</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        </div>
                      );
                    })
                  )}
                  {modalFilteredCandidates.length > 80 && (
                    <div className="px-3.5 py-2 text-center text-3xs text-slate-500 bg-slate-50">
                      Menampilkan 80 teratas. Gunakan filter <strong>Varian / Provinsi / Nama</strong> atau klik <strong>Download CSV</strong> untuk memproses seluruh {activeModalBroadcastTargets.length} target.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
