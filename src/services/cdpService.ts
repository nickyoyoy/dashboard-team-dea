export interface CdpOverviewCounts {
  goldenRecords: number;
  itemizedOrders: number;
  skuOrderItems: number;
  resolvedIdentities: number;
  interactionsLogged: number;
  refillRadarCount: number;
}

export interface CdpRefillRadarItem {
  OrderId: string;
  OneId: string;
  CustomerPhone: string;
  CustomerName: string;
  OrderDate: string;
  TotalAmountRp: number;
  TotalQty?: number;
  ItemsSummary: string;
  PredictedRefillDate: string;
  ShippingProvince: string;
}

export type RefillWindowFilter = 'all' | 'upcoming' | 'overdue';
export type RefillSortOption =
  | 'PredictedRefillDate'
  | '-PredictedRefillDate'
  | '-OrderDate'
  | '-TotalAmountRp';

export interface CdpRefillRadarResponse {
  ok: boolean;
  todayWib: string;
  records: CdpRefillRadarItem[];
  totalRows: number;
  isFirstPage: boolean;
  isLastPage: boolean;
}

export interface CdpCountPct {
  count: number;
  pct: number;
}

export interface CdpOverviewResponse {
  ok: boolean;
  todayWib: string;
  counts: CdpOverviewCounts;
  spenderBreakdown?: {
    top: CdpCountPct;
    high: CdpCountPct;
    mid: CdpCountPct;
    regular: CdpCountPct;
  };
  buyerTypeBreakdown?: {
    reseller: CdpCountPct;
    retail: CdpCountPct;
    resellerNewBuyer: number;
    resellerTopSpender: number;
  };
  lifecycleBreakdown?: {
    newBuyer: CdpCountPct;
    repeatBuyer: CdpCountPct;
  };
  refillRadarSample: CdpRefillRadarItem[];
}

export interface CdpStatusMatrix {
  buyerType: 'B2B Reseller' | 'B2C Retail' | string;
  isReseller: boolean;
  lifecycle: 'New Buyer' | 'Repeat Buyer' | 'Loyal' | string;
  spendTier: 'Top Spender' | 'High Spender' | 'Mid Spender' | 'Regular' | string;
  activityStatus: 'Aktif' | 'Warm' | 'At-Risk' | 'Dormant' | string;
  personaLabel: string;
}

export interface CdpRfmMetrics {
  recencyDays: number;
  frequency: number;
  monetary: number;
  aov: number;
  avgQtyPerOrder?: number;
  maxSingleOrderQty?: number;
  rScore: number;
  fScore: number;
  mScore: number;
  healthScore: number;
  segment: 'Champions' | 'Loyal Enthusiasts' | 'New Buyers' | 'At-Risk' | 'Hibernating' | 'Churned' | string;
  segmentBadge: 'emerald' | 'sky' | 'teal' | 'rose' | 'amber' | 'slate' | string;
  nextBestAction: string;
  statusMatrix?: CdpStatusMatrix;
}

export interface CdpIdentityNode {
  IdentityKey: string;
  OneId: string;
  PrimaryPhone: string;
  IdentityType: string;
  IdentityValue: string;
  DisplayName: string;
  ConfidenceScore: number;
  FirstSeenAt: string;
  LastSeenAt: string;
}

export interface CdpOrderRow {
  OrderId: string;
  OneId: string;
  CustomerPhone: string;
  CustomerName: string;
  Channel: string;
  OrderDate: string;
  OrderTimestamp: string;
  TotalAmountRp: number;
  DiscountRp: number;
  TotalQty: number;
  PaymentStatus: string;
  ShippingProvince: string;
  ShippingCity: string;
  ItemsSummary: string;
  HandledBy: string;
  CampaignName: string;
  PredictedRefillDate: string;
}

export interface CdpOrderItemRow {
  ItemKey: string;
  OrderId: string;
  OneId: string;
  CustomerPhone: string;
  OrderDate: string;
  Channel: string;
  SkuCode: string;
  ProductName: string;
  SizeMl: number;
  ScentFamily: string;
  Qty: number;
  UnitPriceRp: number;
  SubtotalRp: number;
}

export interface CdpInteractionRow {
  InteractionKey: string;
  OneId: string;
  CustomerPhone: string;
  Channel: string;
  EventType: string;
  Summary: string;
  Status: string;
  OccurredAt: string;
}

export interface CdpCustomer360Profile {
  oneId: string;
  phone: string;
  name: string;
  province: string;
  city: string;
  activeYears: string;
  firstOrderDate: string;
  lastOrderDate: string;
  totalOrder: number;
  totalQty: number;
  totalBelanjaRp: number;
  favoriteProduct: string;
  topScentFamily: string;
  scentBreakdown: Array<{ family: string; qty: number }>;
  channels: string[];
  predictedRefillDate: string;
  rfm: CdpRfmMetrics;
  identities: CdpIdentityNode[];
  orders: CdpOrderRow[];
  items: CdpOrderItemRow[];
  interactions: CdpInteractionRow[];
}

export async function fetchCdpOverview(signal?: AbortSignal): Promise<CdpOverviewResponse> {
  const res = await fetch('/api/cdp?action=overview', { signal });
  if (!res.ok) throw new Error(`CDP overview error (${res.status})`);
  return res.json();
}

export async function fetchRefillRadar(
  params: {
    page: number;
    pageSize: number;
    window: RefillWindowFilter;
    sort: RefillSortOption;
    q: string;
  },
  signal?: AbortSignal
): Promise<CdpRefillRadarResponse> {
  const qs = new URLSearchParams();
  qs.set('action', 'refill-radar');
  qs.set('limit', String(params.pageSize));
  qs.set('offset', String(params.page * params.pageSize));
  qs.set('window', params.window);
  qs.set('sort', params.sort);
  if (params.q.trim()) qs.set('q', params.q.trim());

  const res = await fetch(`/api/cdp?${qs.toString()}`, { signal });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `Gagal memuat Refill Radar (${res.status})`);
  }
  return json;
}

export async function fetchCdpProfile(
  phone: string,
  signal?: AbortSignal
): Promise<CdpCustomer360Profile> {
  const res = await fetch(`/api/cdp?action=profile&phone=${encodeURIComponent(phone)}`, { signal });
  const json = await res.json();
  if (!res.ok || !json.ok || !json.profile) {
    throw new Error(json.error || `Gagal memuat profil 360° (${res.status})`);
  }
  return json.profile;
}

export async function updateCustomerBuyerType(
  phone: string,
  buyerType: 'reseller' | 'retail'
): Promise<{ ok: boolean; buyerType: string }> {
  const res = await fetch(
    `/api/cdp?action=set-buyer-type&phone=${encodeURIComponent(phone)}&buyerType=${buyerType}`,
    { method: 'PATCH' }
  );
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `Gagal mengubah tipe buyer (${res.status})`);
  }
  return json;
}

export async function triggerCdpSync(): Promise<{
  ok: boolean;
  syncedOrders: number;
  syncedItems: number;
  syncedAt: string;
}> {
  const res = await fetch('/api/cdp?action=sync', { method: 'POST' });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `Gagal sinkronisasi CDP (${res.status})`);
  }
  return json;
}
