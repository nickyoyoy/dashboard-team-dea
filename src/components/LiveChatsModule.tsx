import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  MessageSquare,
  Search,
  RefreshCw,
  ExternalLink,
  Copy,
  Check,
  Database,
  ShoppingBag,
  Sparkles,
  Paperclip,
  UserCheck,
  Clock,
  ArrowLeft,
  AlertCircle,
  Tag,
  Send,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { LiveChatIntent, LiveChatQueueItem } from '../types';
import { formatCurrencyIDR, formatNumber } from '../utils/formatters';

interface LiveChatsModuleProps {
  initialIntent?: LiveChatIntent | null;
  onClearIntent?: () => void;
}

interface ChatListItem {
  waId: string;
  name: string;
  status: string;
  updatedAt: number;
  msgCount: number;
  unreadCount: number;
}

interface ChatStatusCounts {
  ALL: number;
  UNREAD: number;
  HOT_LEAD: number;
  WAITING_PAYMENT: number;
  PAID: number;
  NEEDS_REPLY: number;
}

interface ChatMessage {
  id: string;
  direction: 'in' | 'out';
  createdAt: string;
  body?: string;
  sentBy?: { name?: string };
  statuses?: { latest?: string };
  attachment?: { name?: string; type?: string };
}

interface ChatDetailMeta {
  phoneNumber: string;
  name: string;
  label?: { name?: string };
  attribution?: {
    source?: string;
    sourceLabel?: string;
    campaignName?: string;
  };
  orderAccumulation?: {
    orderCount?: number;
    orderAmount?: number;
  };
  lastInboundMessage?: string;
}

interface MasterDbProfile {
  ['Nama Customer']?: string;
  ['Provinsi']?: string;
  ['Total Order']?: number;
  ['Total Qty']?: number;
  ['Total Belanja Rp']?: number;
  ['Produk Favorit']?: string;
  ['Sumber Marketplace']?: string;
  ['Tahun Aktif']?: string;
  ['Terakhir Belanja']?: string;
}

type StatusFilter = 'ALL' | 'UNREAD' | 'HOT_LEAD' | 'WAITING_PAYMENT' | 'PAID' | 'NEEDS_REPLY';

function getInitials(name: string, waId: string): string {
  const clean = (name || '').replace(/[^a-zA-Z0-9\s]/g, '').trim();
  if (!clean) return waId.slice(-2);
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function formatChatTimeWIB(val: number | string): string {
  if (!val) return '-';
  const d = new Date(val);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatBubbleTime(val: string): string {
  if (!val) return '';
  const d = new Date(val);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusBadgeStyle(status: string): string {
  const st = (status || '').toUpperCase();
  if (st.includes('PAID')) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (st === 'HOT_LEAD') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (st === 'WAITING_PAYMENT') return 'bg-amber-50 text-amber-800 border-amber-200';
  if (st === 'NEEDS_REPLY') return 'bg-sky-50 text-sky-700 border-sky-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export const LiveChatsModule: React.FC<LiveChatsModuleProps> = ({
  initialIntent,
  onClearIntent,
}) => {
  // List state
  const [chats, setChats] = useState<ChatListItem[]>([]);
  const [totalAllTime, setTotalAllTime] = useState<number>(0);
  const [filteredTotal, setFilteredTotal] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [statusCounts, setStatusCounts] = useState<ChatStatusCounts>({
    ALL: 0,
    UNREAD: 0,
    HOT_LEAD: 0,
    WAITING_PAYMENT: 0,
    PAID: 0,
    NEEDS_REPLY: 0,
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQ, setDebouncedQ] = useState<string>('');
  const [isLoadingList, setIsLoadingList] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [listError, setListError] = useState<string | null>(null);

  // Active conversation state
  const [selectedChat, setSelectedChat] = useState<ChatListItem | null>(null);
  const [detailMeta, setDetailMeta] = useState<ChatDetailMeta | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [masterProfile, setMasterProfile] = useState<MasterDbProfile | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState<boolean>(false);

  // Composer & Broadcast Queue state
  const [draftText, setDraftText] = useState<string>('');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [sendFeedback, setSendFeedback] = useState<{
    tone: 'emerald' | 'amber' | 'rose';
    text: string;
    needsScope?: boolean;
  } | null>(null);
  const [copiedDraft, setCopiedDraft] = useState<boolean>(false);
  const [broadcastQueue, setBroadcastQueue] = useState<LiveChatQueueItem[]>([]);
  const [queueIdx, setQueueIdx] = useState<number>(0);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchChatList = useCallback(
    async (offset = 0, append = false, forceRefresh = false) => {
      if (append) setIsLoadingMore(true);
      else setIsLoadingList(true);
      setListError(null);

      try {
        const qs = new URLSearchParams();
        qs.set('limit', '50');
        qs.set('offset', String(offset));
        qs.set('status', statusFilter);
        if (debouncedQ) qs.set('q', debouncedQ);
        if (forceRefresh) qs.set('refresh', '1');

        const res = await fetch(`/api/wacommerce/chats?${qs.toString()}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || 'Gagal memuat daftar chat');

        setTotalAllTime(json.totalAllTime || 0);
        setFilteredTotal(json.filteredTotal || 0);
        setHasMore(Boolean(json.hasMore));
        if (json.statusCounts) setStatusCounts(json.statusCounts);
        setChats((prev) => (append ? [...prev, ...(json.list || [])] : json.list || []));
      } catch (err: unknown) {
        setListError(err instanceof Error ? err.message : 'Gagal memuat chat WACommerce');
      } finally {
        setIsLoadingList(false);
        setIsLoadingMore(false);
      }
    },
    [statusFilter, debouncedQ]
  );

  useEffect(() => {
    fetchChatList(0, false, false);
  }, [fetchChatList]);

  const openChat = useCallback(async (chat: ChatListItem, prefillDraft?: string) => {
    setSelectedChat(chat);
    setIsLoadingDetail(true);
    setDetailError(null);
    setSendFeedback(null);
    setDetailMeta(null);
    setMessages([]);
    setMasterProfile(null);
    if (prefillDraft !== undefined) {
      setDraftText(prefillDraft);
    }

    try {
      const res = await fetch(
        `/api/wacommerce/chat-detail?waId=${encodeURIComponent(chat.waId)}`
      );
      const json = await res.json();

      if (res.ok && json.ok) {
        setDetailMeta(json.data?.chat || null);
        const rawMsgs: ChatMessage[] = Array.isArray(json.data?.messages)
          ? [...json.data.messages].reverse()
          : [];
        setMessages(rawMsgs);
        setMasterProfile(json.masterProfile || null);
      } else if (res.status === 404) {
        // Customer is from Master Database 252K and has no previous WACommerce chat yet
        setMessages([]);
      } else {
        setDetailError(json.error || `HTTP ${res.status}`);
      }

      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (err: unknown) {
      setDetailError(err instanceof Error ? err.message : 'Gagal memuat percakapan');
    } finally {
      setIsLoadingDetail(false);
    }
  }, []);

  // Handle incoming intent from Master Database or Broadcast Center!
  useEffect(() => {
    if (!initialIntent) return;
    if (initialIntent.queue && initialIntent.queue.length > 0) {
      setBroadcastQueue(initialIntent.queue);
      setQueueIdx(initialIntent.queueIndex || 0);
    } else {
      setBroadcastQueue([]);
      setQueueIdx(0);
    }
    openChat(
      {
        waId: initialIntent.waId,
        name: initialIntent.name,
        status: '',
        updatedAt: Date.now(),
        msgCount: 0,
        unreadCount: 0,
      },
      initialIntent.draftMessage
    );
    onClearIntent?.();
  }, [initialIntent, openChat, onClearIntent]);

  const handleStepQueue = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= broadcastQueue.length) return;
    const item = broadcastQueue[nextIdx];
    setQueueIdx(nextIdx);
    openChat(
      {
        waId: item.waId,
        name: item.name,
        status: '',
        updatedAt: Date.now(),
        msgCount: 0,
        unreadCount: 0,
      },
      item.draftMessage
    );
  };

  const handleSendMessage = async () => {
    if (!selectedChat || !draftText.trim() || isSending) return;
    setIsSending(true);
    setSendFeedback(null);

    try {
      const res = await fetch('/api/wacommerce/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          waId: selectedChat.waId,
          body: draftText.trim(),
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setSendFeedback({
          tone: json?.needsScope ? 'amber' : 'rose',
          needsScope: Boolean(json?.needsScope),
          text: json?.error || `Gagal mengirim pesan (HTTP ${res.status})`,
        });
        return;
      }

      // Append sent message bubble immediately
      const newMsg: ChatMessage = {
        id: `local-${Date.now()}`,
        direction: 'out',
        createdAt: new Date().toISOString(),
        body: draftText.trim(),
        sentBy: { name: 'Team Dea (Dashboard)' },
        statuses: { latest: 'sent' },
      };
      setMessages((prev) => [...prev, newMsg]);
      setDraftText('');
      setSendFeedback({
        tone: 'emerald',
        text: 'Pesan berhasil terkirim via WhatsApp Business WACommerce!',
      });
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 50);
    } catch (err: unknown) {
      setSendFeedback({
        tone: 'rose',
        text: err instanceof Error ? err.message : 'Gagal menghubungi server WACommerce',
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleCopyPhone = (phone: string) => {
    navigator.clipboard.writeText(phone);
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 1500);
  };

  const handleCopyDraftAndOpenWacommerce = () => {
    if (draftText.trim()) {
      navigator.clipboard.writeText(draftText.trim());
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 2000);
    }
    window.open('https://dashboard.wacommerce.id/chats', '_blank', 'noopener,noreferrer');
  };

  const filterPills: { key: StatusFilter; label: string; count: number }[] = [
    { key: 'ALL', label: 'Semua', count: statusCounts.ALL },
    { key: 'UNREAD', label: 'Unread', count: statusCounts.UNREAD },
    { key: 'HOT_LEAD', label: 'Hot Lead', count: statusCounts.HOT_LEAD },
    { key: 'WAITING_PAYMENT', label: 'Waiting Pay', count: statusCounts.WAITING_PAYMENT },
    { key: 'NEEDS_REPLY', label: 'Needs Reply', count: statusCounts.NEEDS_REPLY },
    { key: 'PAID', label: 'Paid', count: statusCounts.PAID },
  ];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden flex h-[calc(100vh-110px)] min-h-[580px]">
      {/* LEFT PANE: Chat List */}
      <div
        className={`w-full md:w-[330px] lg:w-[360px] border-r border-slate-200/80 flex flex-col shrink-0 bg-white ${
          selectedChat ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-3.5 border-b border-slate-100 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-sm text-slate-900">Chats</h2>
              <span className="text-3xs px-2 py-0.5 rounded-full bg-emerald-50 text-[#127a60] font-mono font-bold border border-emerald-200/80">
                {formatNumber(totalAllTime)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => fetchChatList(0, false, true)}
              disabled={isLoadingList}
              title="Refresh chat terbaru dari WACommerce"
              className="p-1.5 rounded-lg text-slate-500 hover:text-[#127a60] hover:bg-emerald-50 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingList ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nomor atau nama..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60]"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {filterPills.map((p) => {
              const active = statusFilter === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setStatusFilter(p.key)}
                  className={`px-2.5 py-1 rounded-lg text-3xs font-semibold whitespace-nowrap transition border ${
                    active
                      ? 'bg-[#127a60] text-white border-[#127a60]'
                      : 'bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-slate-100'
                  }`}
                >
                  {p.label}{' '}
                  <span className={`font-mono ${active ? 'text-emerald-100' : 'text-slate-400'}`}>
                    {formatNumber(p.count)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {listError && (
            <div className="p-4 text-xs text-rose-600 bg-rose-50 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{listError}</span>
            </div>
          )}

          {isLoadingList ? (
            <div className="p-4 space-y-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 animate-pulse">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 bg-slate-100 rounded w-2/3" />
                    <div className="h-2.5 bg-slate-100 rounded w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : chats.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Tidak ada chat yang cocok dengan filter ini.
            </div>
          ) : (
            chats.map((c) => {
              const isSelected = selectedChat?.waId === c.waId;
              return (
                <button
                  key={c.waId}
                  type="button"
                  onClick={() => openChat(c, '')}
                  className={`w-full text-left p-3 flex items-start gap-3 transition ${
                    isSelected
                      ? 'bg-emerald-50/80 border-l-2 border-l-[#127a60]'
                      : 'hover:bg-slate-50/90'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-[#00a86b] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                    {getInitials(c.name, c.waId)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-slate-900 truncate">
                        {c.name || c.waId}
                      </span>
                      <span className="text-3xs text-slate-400 whitespace-nowrap shrink-0">
                        {formatChatTimeWIB(c.updatedAt)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-2xs text-slate-500 font-mono truncate">
                        {c.waId} · {c.msgCount} pesan
                      </span>
                      {c.unreadCount > 0 && (
                        <span className="w-5 h-5 rounded-full bg-[#127a60] text-white text-3xs font-bold flex items-center justify-center shrink-0">
                          {c.unreadCount}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      {c.status && (
                        <span
                          className={`text-3xs px-1.5 py-0.5 rounded-md border font-semibold ${getStatusBadgeStyle(
                            c.status
                          )}`}
                        >
                          {c.status}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="p-2.5 border-t border-slate-200/80 bg-slate-50/70 flex items-center justify-between text-2xs text-slate-500 shrink-0">
          <span>
            <strong className="text-slate-800 font-mono">{formatNumber(chats.length)}</strong> dari{' '}
            <strong className="text-slate-800 font-mono">{formatNumber(filteredTotal)}</strong> chat
          </span>
          {hasMore && (
            <button
              type="button"
              onClick={() => fetchChatList(chats.length, true, false)}
              disabled={isLoadingMore}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[#127a60] font-semibold hover:bg-emerald-50 transition disabled:opacity-50"
            >
              {isLoadingMore ? 'Memuat...' : 'Muat lebih banyak'}
            </button>
          )}
        </div>
      </div>

      {/* RIGHT PANE: Conversation + Broadcast Queue + Composer */}
      <div
        className={`flex-1 flex flex-col bg-[#F8FAFC] min-w-0 ${
          selectedChat ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!selectedChat ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-[#127a60] flex items-center justify-center mb-3">
              <MessageSquare className="w-7 h-7" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Live Chats &amp; Inbox Team Dea
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mt-1">
              Pilih percakapan di sebelah kiri, atau klik tombol <strong>Live Chat</strong> dari
              Master Database &amp; Broadcast Center untuk langsung membuka room chat customer di
              sini.
            </p>
          </div>
        ) : (
          <>
            {/* Broadcast Queue Strip (when opened from Broadcast Center) */}
            {broadcastQueue.length > 0 && (
              <div className="px-4 py-2 bg-emerald-900 text-white flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-emerald-700 font-mono font-bold text-2xs">
                    Antrean Broadcast {queueIdx + 1} / {broadcastQueue.length}
                  </span>
                  <span className="text-emerald-100 text-2xs truncate max-w-[240px]">
                    Target: <strong>{broadcastQueue[queueIdx]?.name}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={queueIdx <= 0}
                    onClick={() => handleStepQueue(queueIdx - 1)}
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-emerald-800 hover:bg-emerald-700 text-2xs font-semibold disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={queueIdx >= broadcastQueue.length - 1}
                    onClick={() => handleStepQueue(queueIdx + 1)}
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-2xs font-semibold disabled:opacity-40"
                  >
                    <span>Berikutnya</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBroadcastQueue([])}
                    title="Tutup antrean broadcast"
                    className="p-1 rounded-lg hover:bg-emerald-800 text-emerald-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Conversation Header */}
            <div className="p-3.5 bg-white border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedChat(null)}
                  className="md:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="w-10 h-10 rounded-xl bg-[#00a86b] text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {getInitials(selectedChat.name, selectedChat.waId)}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-sm text-slate-900 truncate">
                      {detailMeta?.name || selectedChat.name || selectedChat.waId}
                    </h3>
                    {(detailMeta?.label?.name || selectedChat.status) && (
                      <span
                        className={`text-3xs px-2 py-0.5 rounded-md border font-semibold ${getStatusBadgeStyle(
                          detailMeta?.label?.name || selectedChat.status
                        )}`}
                      >
                        {detailMeta?.label?.name || selectedChat.status}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-2xs text-slate-500 font-mono mt-0.5 flex-wrap">
                    <span>{selectedChat.waId}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyPhone(selectedChat.waId)}
                      className="text-slate-400 hover:text-[#127a60]"
                      title="Salin nomor WA"
                    >
                      {copiedPhone ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                    {detailMeta?.attribution?.campaignName && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 font-sans font-semibold text-3xs">
                        <Tag className="w-2.5 h-2.5" />
                        {detailMeta.attribution.campaignName}
                      </span>
                    )}
                    {detailMeta?.orderAccumulation &&
                      (detailMeta.orderAccumulation.orderCount || 0) > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-sans font-semibold text-3xs">
                          <ShoppingBag className="w-2.5 h-2.5" />
                          WA Order: {detailMeta.orderAccumulation.orderCount}x ·{' '}
                          {formatCurrencyIDR(detailMeta.orderAccumulation.orderAmount)}
                        </span>
                      )}
                  </div>
                </div>
              </div>

              <a
                href="https://dashboard.wacommerce.id/chats"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-[#127a60] border border-emerald-200 text-xs font-semibold transition shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka WACommerce</span>
              </a>
            </div>

            {/* Cross-Channel Intelligence Banner */}
            {masterProfile && (
              <div className="px-4 py-2 bg-amber-50/90 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-2 text-amber-900">
                  <Database className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="font-bold">Master DB (252K):</span>
                  <span>
                    <strong>{masterProfile['Sumber Marketplace'] || 'Marketplace'}</strong> ·{' '}
                    {masterProfile['Total Order'] || 1}x order ·{' '}
                    <strong>{formatCurrencyIDR(masterProfile['Total Belanja Rp'])}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 text-2xs text-amber-800">
                  {masterProfile['Produk Favorit'] && (
                    <span className="px-2 py-0.5 rounded-md bg-white/80 border border-amber-200 font-semibold inline-flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-600" />
                      {masterProfile['Produk Favorit']}
                    </span>
                  )}
                  {masterProfile['Provinsi'] && (
                    <span className="px-2 py-0.5 rounded-md bg-white/80 border border-amber-200 font-medium">
                      {masterProfile['Provinsi']}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Chat Bubbles Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {detailError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{detailError}</span>
                </div>
              )}

              {isLoadingDetail ? (
                <div className="flex items-center justify-center py-12 text-xs text-slate-400 gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#127a60]" />
                  <span>Memuat histori percakapan &amp; cek Master Database...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center py-10 px-4">
                  <div className="text-xs font-semibold text-slate-600">
                    Belum ada riwayat chat di WACommerce untuk nomor ini.
                  </div>
                  <p className="text-2xs text-slate-400 mt-1">
                    Draft pesan sudah disiapkan di kotak ketik bawah — kamu bisa langsung kirim
                    pesan pertama ke customer ini!
                  </p>
                </div>
              ) : (
                messages.map((m) => {
                  const isOut = m.direction === 'out';
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isOut ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs border ${
                          isOut
                            ? 'bg-emerald-50 border-emerald-200/80 text-slate-800 rounded-tr-sm'
                            : 'bg-white border-slate-200/80 text-slate-800 rounded-tl-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-1 text-3xs">
                          <span
                            className={`font-bold inline-flex items-center gap-1 ${
                              isOut ? 'text-[#127a60]' : 'text-slate-600'
                            }`}
                          >
                            {isOut && <UserCheck className="w-3 h-3" />}
                            {m.sentBy?.name || (isOut ? 'CS Team Dea' : 'Customer')}
                          </span>
                          <span className="text-slate-400 inline-flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {formatBubbleTime(m.createdAt)}
                          </span>
                        </div>

                        {m.attachment?.name && (
                          <div className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100/80 border border-slate-200/70 text-2xs text-slate-600 inline-flex items-center gap-1.5">
                            <Paperclip className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate max-w-[220px]">{m.attachment.name}</span>
                          </div>
                        )}

                        <div className="whitespace-pre-wrap leading-relaxed break-words">
                          {m.body || '(Media / Lampiran)'}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Bottom Composer Bar (Send via WACommerce Official API) */}
            <div className="p-3 bg-white border-t border-slate-200/80 space-y-2 shrink-0">
              {sendFeedback && (
                <div
                  className={`px-3 py-2 rounded-xl text-2xs border flex flex-wrap items-center justify-between gap-2 ${
                    sendFeedback.tone === 'emerald'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : sendFeedback.tone === 'amber'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <span>{sendFeedback.text}</span>
                  {sendFeedback.needsScope && (
                    <button
                      type="button"
                      onClick={handleCopyDraftAndOpenWacommerce}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold shrink-0"
                    >
                      {copiedDraft ? 'Tersalin!' : 'Salin Draft & Buka WACommerce'}
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder="Tulis pesan atau edit draft broadcast di sini..."
                  className="flex-1 p-2.5 text-xs rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#127a60]/20 focus:border-[#127a60] resize-none"
                />
                <button
                  type="button"
                  onClick={handleSendMessage}
                  disabled={isSending || !draftText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#127a60] hover:bg-[#0D5C48] text-white text-xs font-semibold transition shadow-2xs disabled:opacity-50 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSending ? 'Mengirim...' : 'Kirim'}</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
