import { WacommerceOrderRecord } from './crmDataSource';
import {
  HappinessCampaignRow,
  HappinessDailyTraffic,
  HappinessSubChannel,
  AfterSalesSummary,
  AfterSalesPackageTicket,
} from '../data/customerHappinessData';

export interface LiveHappinessDataset {
  isLiveAttributed: boolean;
  campaigns: HappinessCampaignRow[];
  dailyTraffic: HappinessDailyTraffic[];
  aftersales: AfterSalesSummary;
  availableDates: string[];
  novemberActuals: {
    revenue: number;
    chats: number;
    campaignsCount: number;
  };
}

/**
 * Determine whether an order belongs to Customer Happiness (Organic / Retention / Community)
 * vs Paid Meta Ads, and classify its HappinessSubChannel.
 */
function classifyHappinessSubChannel(
  sourceChannel?: string,
  campaignName?: string
): HappinessSubChannel {
  const src = (sourceChannel || '').toLowerCase().trim();
  const name = (campaignName || '').toLowerCase().trim();

  if (
    src === 'meta_ads' ||
    name.startsWith('meta ctwa') ||
    name.includes('ads first buyer')
  ) {
    return 'MetaAds';
  }
  if (!name) {
    return 'TanpaAttribution';
  }
  if (src === 'instagram' || name.includes('instagram') || name.includes('(ig)')) {
    return 'Instagram';
  }
  if (src === 'tiktok' || name.includes('tiktok')) {
    return 'TikTok';
  }
  if (name.includes('thread')) {
    return 'Threads';
  }
  if (src === 'broadcast' || name.includes('story') || name.includes('status wa')) {
    return 'StoryWA';
  }
  return 'ScentplusClub';
}

const META_AUTO_LABEL = 'Meta Ads (auto - klik iklan)';
const NO_ATTRIBUTION_LABEL = 'Tanpa attribution (organik / tidak terlacak)';

function resolveCampaignLabel(
  subChannel: HappinessSubChannel,
  campaignName?: string
): string {
  const name = (campaignName || '').trim();
  if (subChannel === 'TanpaAttribution') return NO_ATTRIBUTION_LABEL;
  if (subChannel === 'MetaAds' && !name.toLowerCase().includes('ads first buyer')) {
    return META_AUTO_LABEL;
  }
  return name || NO_ATTRIBUTION_LABEL;
}

/** Tanggal order dalam WIB (UTC+7), sama dengan tampilan WACommerce. */
function getDateOnly(isoStr?: string): string {
  if (!isoStr || typeof isoStr !== 'string') return '';
  const t = new Date(isoStr).getTime();
  if (isNaN(t)) return '';
  return new Date(t + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function isOpenUnpaid(status?: string): boolean {
  const s = String(status || '').toUpperCase();
  return s === 'UNPAID' || s === 'PENDING';
}

function formatShortUpdated(isoStr?: string): string {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr.slice(0, 10);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Compute full Customer Happiness datasets (Campaigns, Daily Traffic, Aftersales)
 * directly from live WACommerce API orders.
 */
export function computeHappinessFromOrders(
  allOrders: WacommerceOrderRecord[],
  startDate?: string,
  endDate?: string
): LiveHappinessDataset {
  const hasLiveAttribution = allOrders.some(
    (o) => Boolean(o.campaignName) || Boolean(o.trackingNumber)
  );

  if (!hasLiveAttribution || allOrders.length === 0) {
    return {
      isLiveAttributed: false,
      campaigns: [],
      dailyTraffic: [],
      aftersales: {
        totalTickets: 0,
        akanDikirimCount: 0,
        sedangDikirimCount: 0,
        sudahDiterimaCount: 0,
        offeredPromoCount: 0,
        upsellClosingCount: 0,
        upsellConversionPct: 0,
        totalUpsellRevenue: 0,
        upsellAov: 0,
        tickets: [],
      },
      availableDates: [],
      novemberActuals: { revenue: 0, chats: 0, campaignsCount: 0 },
    };
  }

  // Track repeat buyers globally across all PAID orders for After-Sales repeat/upsell attribution
  const paidOrderCountByPhone = new Map<string, number>();
  const allDatesSet = new Set<string>();

  allOrders.forEach((o) => {
    const dStr = getDateOnly(o.createdAt);
    if (dStr && /^\d{4}-\d{2}-\d{2}$/.test(dStr)) {
      allDatesSet.add(dStr);
    }
    if (String(o.paymentStatus || '').toUpperCase() === 'PAID' && o.phone) {
      paidOrderCountByPhone.set(o.phone, (paidOrderCountByPhone.get(o.phone) || 0) + 1);
    }
  });

  const availableDates = Array.from(allDatesSet).sort();

  // Filter orders to selected date range
  const periodOrders = allOrders.filter((o) => {
    const dStr = getDateOnly(o.createdAt);
    if (!dStr) return false;
    if (startDate && dStr < startDate) return false;
    if (endDate && dStr > endDate) return false;
    return true;
  });

  // 1. Campaign Aggregation (Non-Meta-Ads Organic & Retention)
  const campMap = new Map<
    string,
    {
      name: string;
      channel: 'custom' | 'instagram';
      subChannel: HappinessSubChannel;
      phones: Set<string>;
      totalInteractions: number;
      leads: number;
      paid: number;
      revenue: number;
      minDate: string;
      maxDate: string;
    }
  >();

  // 2. Daily Traffic Aggregation
  const dailyMap = new Map<
    string,
    {
      date: string;
      chats: number;
      leads: number;
      paid: number;
      revenue: number;
      topCampaignCounts: Map<string, number>;
    }
  >();

  // 3. November Actuals (for Rubric tab)
  let novRev = 0;
  let novChats = 0;
  const novCampaignNames = new Set<string>();

  allOrders.forEach((o) => {
    const dStr = getDateOnly(o.createdAt);
    if (!dStr.startsWith('2026-11')) return;
    const sub = classifyHappinessSubChannel(o.sourceChannel, o.campaignName);
    if (sub === 'MetaAds' || sub === 'TanpaAttribution') return;
    novChats++;
    if (o.campaignName) novCampaignNames.add(o.campaignName);
    if (String(o.paymentStatus || '').toUpperCase() === 'PAID') {
      novRev += o.totalPayment || 0;
    }
  });

  periodOrders.forEach((o) => {
    const subChannel = classifyHappinessSubChannel(o.sourceChannel, o.campaignName);

    const dStr = getDateOnly(o.createdAt);
    const isPaid = String(o.paymentStatus || '').toUpperCase() === 'PAID';
    const openUnpaid = isOpenUnpaid(o.paymentStatus);
    // Revenue Gross (termasuk ongkir), sama dengan tampilan WACommerce
    const netRev = isPaid ? Math.max(0, o.totalPayment || 0) : 0;
    const campName = resolveCampaignLabel(subChannel, o.campaignName);

    // Campaign map
    let cEntry = campMap.get(campName);
    if (!cEntry) {
      cEntry = {
        name: campName,
        channel: subChannel === 'Instagram' ? 'instagram' : 'custom',
        subChannel,
        phones: new Set<string>(),
        totalInteractions: 0,
        leads: 0,
        paid: 0,
        revenue: 0,
        minDate: dStr,
        maxDate: dStr,
      };
      campMap.set(campName, cEntry);
    }

    cEntry.totalInteractions++;
    if (o.phone) cEntry.phones.add(o.phone);
    if (isPaid) {
      cEntry.paid++;
      cEntry.revenue += netRev;
    } else if (openUnpaid) {
      cEntry.leads++;
    }
    if (dStr < cEntry.minDate) cEntry.minDate = dStr;
    if (dStr > cEntry.maxDate) cEntry.maxDate = dStr;

    // Daily map
    let dEntry = dailyMap.get(dStr);
    if (!dEntry) {
      dEntry = {
        date: dStr,
        chats: 0,
        leads: 0,
        paid: 0,
        revenue: 0,
        topCampaignCounts: new Map<string, number>(),
      };
      dailyMap.set(dStr, dEntry);
    }
    dEntry.chats++;
    if (isPaid) {
      dEntry.paid++;
      dEntry.revenue += netRev;
    } else if (openUnpaid) {
      dEntry.leads++;
    }
    if (o.campaignName) {
      dEntry.topCampaignCounts.set(
        o.campaignName,
        (dEntry.topCampaignCounts.get(o.campaignName) || 0) + 1
      );
    }
  });

  const campaigns: HappinessCampaignRow[] = Array.from(campMap.values())
    .sort((a, b) => b.revenue - a.revenue || b.totalInteractions - a.totalInteractions)
    .map((c, idx) => ({
      id: idx + 1,
      name: c.name,
      channel: c.channel,
      subChannel: c.subChannel,
      status: 'active',
      schedule: c.minDate === c.maxDate ? c.minDate : `${c.minDate} → ${c.maxDate}`,
      chats: c.totalInteractions,
      leads: c.leads,
      paid: c.paid,
      revenue: c.revenue,
      aov: c.paid > 0 ? Math.round(c.revenue / c.paid) : 0,
    }));

  const dailyTraffic: HappinessDailyTraffic[] = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const dayNum = parseInt(d.date.slice(8, 10), 10) || 1;
      // Highlight days with strong spikes (>= 15 paid orders)
      let highlight: string | undefined;
      if (d.paid >= 15) {
        let topCamp = '';
        let topCount = 0;
        d.topCampaignCounts.forEach((cnt, name) => {
          if (cnt > topCount) {
            topCount = cnt;
            topCamp = name;
          }
        });
        if (topCamp) highlight = `Spike: ${topCamp}`;
      }
      return {
        day: dayNum,
        date: d.date,
        chats: d.chats,
        leads: d.leads,
        paid: d.paid,
        revenue: d.revenue,
        aov: d.paid > 0 ? Math.round(d.revenue / d.paid) : 0,
        highlight,
      };
    });

  // 3. After-Sales Pipeline Aggregation (PAID orders in period)
  const nowMs = Date.now();
  const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

  const paidOrdersInPeriod = periodOrders
    .filter((o) => String(o.paymentStatus || '').toUpperCase() === 'PAID')
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  let akanDikirimCount = 0;
  let sedangDikirimCount = 0;
  let sudahDiterimaCount = 0;
  let offeredPromoCount = 0;
  let upsellClosingCount = 0;
  let totalUpsellRevenue = 0;

  const tickets: AfterSalesPackageTicket[] = [];

  paidOrdersInPeriod.forEach((o, idx) => {
    const hasTrack = Boolean(o.trackingNumber && o.trackingNumber.trim().length > 0);
    const createdMs = new Date(o.createdAt).getTime();
    const ageMs = isNaN(createdMs) ? FIVE_DAYS_MS + 1 : nowMs - createdMs;

    let pkgStatus: 'akan_dikirim' | 'sedang_dikirim' | 'sudah_diterima';
    if (!hasTrack) {
      pkgStatus = 'akan_dikirim';
      akanDikirimCount++;
    } else if (ageMs <= FIVE_DAYS_MS) {
      pkgStatus = 'sedang_dikirim';
      sedangDikirimCount++;
    } else {
      pkgStatus = 'sudah_diterima';
      sudahDiterimaCount++;
    }

    const isRepeat = o.phone ? (paidOrderCountByPhone.get(o.phone) || 0) > 1 : false;
    const netRev = Math.max(0, (o.totalPayment || 0) - (o.shipping || 0));

    if (hasTrack || isRepeat) {
      offeredPromoCount++;
    }
    if (isRepeat) {
      upsellClosingCount++;
      totalUpsellRevenue += netRev;
    }

    if (idx < 40) {
      const courierLabel = o.courier
        ? hasTrack
          ? `${o.courier} (${o.trackingNumber})`
          : `${o.courier} (Menunggu Resi)`
        : hasTrack
        ? `Resi: ${o.trackingNumber}`
        : 'Menunggu Pickup Kurir';

      tickets.push({
        id: `CS-${o.handledByName || 'WA'}`,
        orderNumber: o.id,
        customerName: o.customerName || 'Customer WA',
        channel: o.campaignName ? `WACommerce · ${o.campaignName}` : 'WACommerce',
        packageStatus: pkgStatus,
        courier: courierLabel,
        airwayBill: o.trackingNumber || undefined,
        lastUpdated: formatShortUpdated(o.updatedAt || o.createdAt),
        upsellStatus: isRepeat ? 'closing' : hasTrack ? 'followup' : 'uninterested',
        upsellCampaign: isRepeat
          ? o.campaignName || 'Repeat Order WACommerce'
          : hasTrack
          ? 'Edukasi Resi & Follow-Up'
          : undefined,
        upsellRevenue: isRepeat ? netRev : 0,
      });
    }
  });

  const totalTickets = paidOrdersInPeriod.length;
  const upsellConversionPct =
    offeredPromoCount > 0 ? (upsellClosingCount / offeredPromoCount) * 100 : 0;
  const upsellAov =
    upsellClosingCount > 0 ? Math.round(totalUpsellRevenue / upsellClosingCount) : 0;

  return {
    isLiveAttributed: true,
    campaigns,
    dailyTraffic,
    aftersales: {
      totalTickets,
      akanDikirimCount,
      sedangDikirimCount,
      sudahDiterimaCount,
      offeredPromoCount,
      upsellClosingCount,
      upsellConversionPct,
      totalUpsellRevenue,
      upsellAov,
      tickets,
    },
    availableDates,
    novemberActuals: {
      revenue: novRev,
      chats: novChats,
      campaignsCount: novCampaignNames.size,
    },
  };
}
