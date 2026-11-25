import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  ShieldCheck,
  Sparkles,
  Download,
  RefreshCw,
  CheckCircle2,
  MessageCircle,
  Users,
  Copy,
  Check,
  AlertTriangle,
  Filter,
  Send,
  ListChecks,
  Square,
  AlertCircle,
} from 'lucide-react';
import {
  MarketplaceCustomerRecord,
  TahunFilter,
  TierFilter,
  SortOption,
  INDONESIA_PROVINCES,
  POPULAR_VARIANTS,
  MARKETPLACE_OPTIONS,
  queryMarketplaceCustomers,
  getSpendTierBadge,
} from '../services/marketplaceService';
import { LiveChatIntent } from '../types';
import { formatCurrencyIDR, formatNumber } from '../utils/formatters';

interface BroadcastStudioModuleProps {
  onOpenInLiveChat?: (intent: LiveChatIntent) => void;
}

interface BroadcastTemplate {
  id: string;
  name: string;
  tag: string;
  body: string;
}

const PRESET_TEMPLATES: BroadcastTemplate[] = [
  {
    id: 'repeat-varian',
    name: 'Repeat Order Varian Favorit',
    tag: 'Aktif 2025 / Loyal',
    body: 'Halo Kak {nama} 👋\n\nTerima kasih sudah jadi bagian dari Scentplus! Kami lihat Kakak suka varian *{varian}* nih. Khusus minggu ini ada *Promo Repeat Order + Bonus Voucher* untuk pelanggan setia {marketplace}.\n\nMau aku kirimkan katalog promo spesialnya hari ini, Kak?',
  },
  {
    id: 'vip-top-spender',
    name: 'VIP Top & High Spender Exclusive',
    tag: 'Belanja ≥ Rp 3 Jt',
    body: 'Halo Kak {nama} ✨\n\nSebagai salah satu *VIP Top Spender Scentplus*, Kakak berhak dapat akses *Prioritas Bundling Eksklusif + Potongan Khusus Member* sebelum rilis umum.\n\nVarian favorit Kakak (*{varian}*) juga sedang ready stok terbatas. Boleh aku share detail VIP Offer-nya ya Kak?',
  },
  {
    id: 'winback-2024',
    name: 'Win-Back Customer 2024',
    tag: 'Reaktivasi 2024',
    body: 'Halo Kak {nama}, apa kabar? 😊\n\nSudah cukup lama nih sejak order terakhir Kakak di Scentplus (*{varian}*). Kami baru saja merilis koleksi baru yang wanginya makin tahan lama!\n\nKhusus untuk Kakak, ada *Voucher Kembali Belanja* khusus hari ini. Boleh aku spill promonya Kak?',
  },
  {
    id: 'regional-promo',
    name: 'Promo Gratis Ongkir Regional',
    tag: 'Filter Provinsi',
    body: 'Halo Kak {nama} 👋\n\nKabar baik buat pengiriman ke area *{provinsi}*! Minggu ini ada promo *Subsidi Ongkir + Paket Bundling Hemat* untuk varian favorit Kakak (*{varian}*).\n\nKalau mau cek pilihan paketnya, balas *MAU* ya Kak!',
  },
];

function renderTemplate(template: string, rec?: MarketplaceCustomerRecord): string {
  const firstName = rec?.nama ? rec.nama.split(' ')[0] : 'Andi';
  const varian = rec?.produkFavorit || 'HRNY-SID-EFF-35ML';
  const marketplace = rec?.sumberMarketplace || 'Shopee';
  const provinsi = rec?.provinsi || 'JAWA BARAT';

  return template
    .replace(/\{nama\}/gi, firstName)
    .replace(/\{varian\}/gi, varian)
    .replace(/\{marketplace\}/gi, marketplace)
    .replace(/\{provinsi\}/gi, provinsi);
}

export const BroadcastStudioModule: React.FC<BroadcastStudioModuleProps> = ({
  onOpenInLiveChat,
}) => {
  // Target Audience Matrix state
  const [tahun, setTahun] = useState<TahunFilter>('loyal');
  const [tier, setTier] = useState<TierFilter>('all');
  const [marketplace, setMarketplace] = useState<string>('all');
  const [provinsi, setProvinsi] = useState<string>('all');
  const [varian, setVarian] = useState<string>('all');
  const [sort, setSort] = useState<SortOption>('-Total Belanja Rp');
  const [batchLimit, setBatchLimit] = useState<number>(50);

  // Live target queue
  const [targets, setTargets] = useState<MarketplaceCustomerRecord[]>([]);
  const [totalMatched, setTotalMatched] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Template Studio state
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(PRESET_TEMPLATES[0].id);
  const [messageTemplate, setMessageTemplate] = useState<string>(PRESET_TEMPLATES[0].body);
  const [copiedTemplate, setCopiedTemplate] = useState<boolean>(false);

  // Batch Live-Send state
  const [sentIds, setSentIds] = useState<Set<number>>(new Set());
  const [isSendingBatch, setIsSendingBatch] = useState<boolean>(false);
  const [batchStatusMsg, setBatchStatusMsg] = useState<{
    tone: 'emerald' | 'amber' | 'rose';
    text: string;
  } | null>(null);
  const stopBatchRef = useRef<boolean>(false);

  const loadTargets = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await queryMarketplaceCustomers({
        page: 0,
        pageSize: batchLimit,
        sort,
        tahun,
        tier,
        marketplace,
        provinsi,
        varian,
        q: '',
      });
      setTargets(res.records);
      setTotalMatched(res.totalRows);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat target broadcast');
    } finally {
      setIsLoading(false);
    }
  }, [batchLimit, sort, tahun, tier, marketplace, provinsi, varian]);

  useEffect(() => {
    loadTargets();
  }, [loadTargets]);

  const handleSelectPreset = (tpl: BroadcastTemplate) => {
    setSelectedTemplateId(tpl.id);
    setMessageTemplate(tpl.body);
  };

  // Open single contact directly in Live Chats & Inbox (never personal WhatsApp!)
  const handleOpenSingleInLiveChat = (rec: MarketplaceCustomerRecord, idx: number) => {
    const queue = targets.map((t) => ({
      waId: t.kontak,
      name: t.nama,
      draftMessage: renderTemplate(messageTemplate, t),
    }));
    onOpenInLiveChat?.({
      waId: rec.kontak,
      name: rec.nama,
      draftMessage: renderTemplate(messageTemplate, rec),
      queue,
      queueIndex: idx,
    });
  };

  // Open entire batch queue inside Live Chats & Inbox
  const handleOpenBatchQueueInLiveChat = () => {
    if (targets.length === 0) return;
    handleOpenSingleInLiveChat(targets[0], 0);
  };

  // Direct sequential batch send via WACommerce Live Chat API (with safe 2s delay)
  const handleSendBatchDirectly = async () => {
    if (targets.length === 0 || isSendingBatch) return;
    setIsSendingBatch(true);
    stopBatchRef.current = false;
    setBatchStatusMsg({
      tone: 'emerald',
      text: `Memulai pengiriman batch ke Live Chat WACommerce (jeda aman 2 detik/pesan)...`,
    });

    let successCount = 0;
    for (let i = 0; i < targets.length; i++) {
      if (stopBatchRef.current) {
        setBatchStatusMsg({
          tone: 'amber',
          text: `Pengiriman dihentikan manual. Berhasil terkirim: ${successCount} dari ${targets.length}.`,
        });
        break;
      }

      const rec = targets[i];
      if (sentIds.has(rec.id)) continue;

      try {
        const res = await fetch('/api/wacommerce/send-message', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            waId: rec.kontak,
            body: renderTemplate(messageTemplate, rec),
          }),
        });
        const data = await res.json();

        if (!res.ok) {
          if (data?.needsScope) {
            setBatchStatusMsg({
              tone: 'amber',
              text:
                data.error ||
                'API Key WACommerce masih read-only (butuh izin messages:write). Sementara itu kamu bisa klik "Buka Antrean di Live Chat" untuk meluncur ke tiap kontak.',
            });
            break;
          }
          setBatchStatusMsg({
            tone: 'rose',
            text: `Gagal mengirim ke ${rec.nama}: ${data?.error || `HTTP ${res.status}`}`,
          });
          break;
        }

        successCount++;
        setSentIds((prev) => {
          const next = new Set(prev);
          next.add(rec.id);
          return next;
        });
        setBatchStatusMsg({
          tone: 'emerald',
          text: `Mengirim ke Live Chat WACommerce: ${successCount}/${targets.length} terkirim...`,
        });

        // Safe anti-banned spacing (2 seconds between messages)
        if (i < targets.length - 1) {
          await new Promise((r) => setTimeout(r, 2000));
        }
      } catch (err: unknown) {
        setBatchStatusMsg({
          tone: 'rose',
          text: err instanceof Error ? err.message : 'Koneksi ke WACommerce terputus.',
        });
        break;
      }
    }

    setIsSendingBatch(false);
  };

  const handleExportBroadcastCsv = () => {
    const headers = [
      'Nama Customer',
      'Kontak WhatsApp',
      'Provinsi',
      'Sumber Marketplace',
      'Produk Favorit',
      'Total Belanja Rp',
      'Pesan Broadcast Personal',
    ];
    const lines = [
      headers.join(','),
      ...targets.map((r) => {
        const msg = renderTemplate(messageTemplate, r);
        return [
          `"${r.nama.replace(/"/g, '""')}"`,
          r.kontak,
          `"${r.provinsi.replace(/"/g, '""')}"`,
          `"${r.sumberMarketplace.replace(/"/g, '""')}"`,
          `"${r.produkFavorit.replace(/"/g, '""')}"`,
          r.totalBelanjaRp,
          `"${msg.replace(/"/g, '""').replace(/\n/g, ' ')}"`,
        ].join(',');
      }),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `broadcast_batch_${targets.length}_siap_kirim.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewRecord = targets[0];
  const sentInCurrentBatch = targets.filter((t) => sentIds.has(t.id)).length;

  return (
    <div className="space-y-4">
      {/* SOP Anti-Banned Top Banner */}
      <div className="bg-emerald-50/90 border border-emerald-200/80 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#127a60] shrink-0 mt-0.5" />
          <div>
            <div className="text-xs font-bold text-emerald-950">
              Terhubung Langsung ke Live Chats &amp; WACommerce (Tanpa WA Pribadi)
            </div>
            <p className="text-2xs text-emerald-800 mt-0.5">
              Setelah Target Audience &amp; Template siap, kamu bisa <strong>Buka Antrean di Live Chat</strong>{' '}
              atau <strong>Kirim Batch Langsung ke Live Chat WACommerce</strong> dengan jeda aman otomatis.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-2xs px-2.5 py-1 rounded-xl bg-white border border-emerald-200 font-mono font-bold text-[#127a60]">
            Terkirim Sesi Ini: {sentInCurrentBatch}/{targets.length}
          </span>
        </div>
      </div>

      {/* Batch Status Feedback Banner */}
      {batchStatusMsg && (
        <div
          className={`rounded-2xl p-3.5 text-xs border flex items-center justify-between gap-3 ${
            batchStatusMsg.tone === 'emerald'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : batchStatusMsg.tone === 'amber'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{batchStatusMsg.text}</span>
          </div>
          {isSendingBatch && (
            <button
              type="button"
              onClick={() => {
                stopBatchRef.current = true;
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-2xs font-semibold shrink-0"
            >
              <Square className="w-3 h-3" />
              <span>Stop</span>
            </button>
          )}
        </div>
      )}

      {/* Main 2-Column Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Step 1 + Step 2: Audience & Template */}
        <div className="lg:col-span-7 space-y-4">
          {/* Step 1: Audience Target Matrix */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#127a60]" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  1. Target Audience Matrix (252K Master DB)
                </h3>
              </div>
              <span className="text-2xs font-mono font-bold text-[#127a60] bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200/80">
                {isLoading ? 'Menghitung...' : `${formatNumber(totalMatched)} customer cocok`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={tahun}
                onChange={(e) => setTahun(e.target.value as TahunFilter)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
              >
                <option value="loyal">Prioritas 1: Loyal 2024 &amp; 2025 (2.905)</option>
                <option value="2025">Prioritas 2: Aktif 2025 (22.631)</option>
                <option value="2025_only">Baru di 2025 Saja (19.726)</option>
                <option value="2024_only">Prioritas 3: Win-Back 2024 (229.684)</option>
                <option value="all">Semua Tahun (252.315)</option>
              </select>

              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as TierFilter)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
              >
                <option value="all">Semua Tier Belanja</option>
                <option value="top">Top Spender (≥ Rp 5 Juta)</option>
                <option value="high">High Spender (Rp 3 – 5 Juta)</option>
                <option value="mid">Mid Spender (Rp 1 – 3 Juta)</option>
                <option value="repeat">Repeat Buyer (≥ 2 Order)</option>
              </select>

              <select
                value={marketplace}
                onChange={(e) => setMarketplace(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
              >
                <option value="all">Semua Marketplace</option>
                {MARKETPLACE_OPTIONS.map((mp) => (
                  <option key={mp} value={mp}>
                    {mp}
                  </option>
                ))}
              </select>

              <select
                value={provinsi}
                onChange={(e) => setProvinsi(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
              >
                <option value="all">Semua Provinsi (33)</option>
                {INDONESIA_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                value={varian}
                onChange={(e) => setVarian(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
              >
                <option value="all">Semua Varian Parfum</option>
                {POPULAR_VARIANTS.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2">
                <select
                  value={batchLimit}
                  onChange={(e) => setBatchLimit(Number(e.target.value))}
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
                >
                  <option value={25}>Batch: 25 Kontak (Sangat Aman)</option>
                  <option value={50}>Batch: 50 Kontak (Aman)</option>
                  <option value={100}>Batch: 100 Kontak (Standar Harian)</option>
                  <option value={200}>Batch: 200 Kontak (Split 2 CS)</option>
                </select>
                <button
                  type="button"
                  onClick={loadTargets}
                  disabled={isLoading}
                  className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
                  title="Muat ulang daftar target"
                >
                  <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {batchLimit > 100 && (
              <div className="text-2xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>
                  Batch 200 kontak sebaiknya dibagi ke minimal <strong>2 nomor WA CS</strong> agar
                  tetap aman.
                </span>
              </div>
            )}
          </div>

          {/* Step 2: Copywriting Template Studio */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#127a60]" />
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  2. Template Copywriting Personal
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(messageTemplate);
                  setCopiedTemplate(true);
                  setTimeout(() => setCopiedTemplate(false), 1500);
                }}
                className="inline-flex items-center gap-1 text-2xs text-slate-500 hover:text-[#127a60] font-semibold"
              >
                {copiedTemplate ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedTemplate ? 'Disalin' : 'Salin Template'}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PRESET_TEMPLATES.map((tpl) => {
                const active = selectedTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectPreset(tpl)}
                    className={`px-2.5 py-1.5 rounded-xl text-2xs font-semibold border transition ${
                      active
                        ? 'bg-[#127a60] text-white border-[#127a60]'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tpl.name}
                  </button>
                );
              })}
            </div>

            <textarea
              rows={6}
              value={messageTemplate}
              onChange={(e) => setMessageTemplate(e.target.value)}
              className="w-full p-3 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60] leading-relaxed"
            />

            <div className="flex flex-wrap items-center gap-1.5 text-3xs text-slate-500">
              <span>Variabel otomatis:</span>
              {['{nama}', '{varian}', '{marketplace}', '{provinsi}'].map((v) => (
                <code
                  key={v}
                  className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono"
                >
                  {v}
                </code>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Live WhatsApp Preview + Direct Live Chat Launch Actions */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
              Preview &amp; Eksekusi ke Live Chat
            </h3>
            <span className="text-3xs text-slate-400">
              Contoh: {previewRecord ? previewRecord.nama : 'Andi (Sample)'}
            </span>
          </div>

          <div className="flex-1 rounded-2xl bg-[#EFEAE2] border border-slate-200/80 p-4 flex flex-col justify-between min-h-[280px]">
            <div className="bg-[#D9FDD3] text-slate-900 rounded-2xl rounded-tr-sm p-3.5 text-xs shadow-2xs whitespace-pre-wrap leading-relaxed self-end max-w-[92%] border border-emerald-200/60">
              {renderTemplate(messageTemplate, previewRecord)}
              <div className="text-right text-3xs text-emerald-700/70 mt-1.5">09:45 ✓✓</div>
            </div>

            <div className="mt-4 pt-3 border-t border-black/5 space-y-2">
              <button
                type="button"
                onClick={handleSendBatchDirectly}
                disabled={targets.length === 0 || isSendingBatch}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#127a60] hover:bg-[#0D5C48] text-white text-xs font-semibold transition shadow-2xs disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {isSendingBatch
                    ? 'Sedang Mengirim ke Live Chat...'
                    : `Kirim Batch ke Live Chat (${targets.length} Kontak)`}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleOpenBatchQueueInLiveChat}
                  disabled={targets.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-emerald-50 text-[#127a60] border border-emerald-200 text-2xs font-semibold transition disabled:opacity-50"
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>Antrean di Live Chat</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportBroadcastCsv}
                  disabled={targets.length === 0}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-2xs font-semibold transition disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV ({targets.length})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Step 3: Interactive Batch Queue */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#127a60]" />
            <h3 className="text-xs font-bold text-slate-900">
              3. Antrean Batch Siap Kirim ({targets.length} Customer Teratas)
            </h3>
          </div>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
            className="px-2.5 py-1 text-2xs rounded-lg border border-slate-200 bg-white text-slate-700 font-medium"
          >
            <option value="-Total Belanja Rp">Prioritas: Belanja Tertinggi</option>
            <option value="-Total Order">Prioritas: Order Terbanyak</option>
            <option value="-Terakhir Belanja">Prioritas: Paling Baru Belanja</option>
          </select>
        </div>

        {errorMsg && <div className="p-3 text-xs text-rose-700 bg-rose-50">{errorMsg}</div>}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/40 text-3xs uppercase tracking-wider text-slate-500 font-semibold">
                <th className="py-2.5 px-4">Customer &amp; WA</th>
                <th className="py-2.5 px-3">Belanja &amp; Tier</th>
                <th className="py-2.5 px-3">Varian Favorit</th>
                <th className="py-2.5 px-3">Marketplace</th>
                <th className="py-2.5 px-3">Provinsi</th>
                <th className="py-2.5 px-4 text-right">Aksi Live Chat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Memuat antrean target dari Master Database...
                  </td>
                </tr>
              ) : targets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    Tidak ada customer yang cocok dengan filter target ini.
                  </td>
                </tr>
              ) : (
                targets.map((rec, idx) => {
                  const isSent = sentIds.has(rec.id);
                  const badge = getSpendTierBadge(rec.totalBelanjaRp, rec.totalOrder);
                  return (
                    <tr
                      key={rec.id}
                      className={`hover:bg-slate-50/80 transition ${
                        isSent ? 'bg-emerald-50/40' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{rec.nama}</div>
                        <div className="text-2xs text-slate-500 font-mono">{rec.kontak}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold font-mono text-slate-900">
                          {formatCurrencyIDR(rec.totalBelanjaRp)}
                        </div>
                        <span
                          className={`inline-block mt-0.5 text-3xs px-1.5 py-0.5 rounded border font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="text-slate-700 font-medium truncate block max-w-[190px]">
                          {rec.produkFavorit || '-'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-2xs text-slate-600">
                        {rec.sumberMarketplace || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-2xs text-slate-600">
                        {rec.provinsi || '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenSingleInLiveChat(rec, idx)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-2xs font-semibold transition border ${
                            isSent
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-emerald-50 hover:bg-[#127a60] text-[#127a60] hover:text-white border-emerald-200/80'
                          }`}
                        >
                          {isSent ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Terkirim</span>
                            </>
                          ) : (
                            <>
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Buka di Live Chat</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
