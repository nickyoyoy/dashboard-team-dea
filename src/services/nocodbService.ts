import { CustomerProfileRecord } from '../types';
import customerSnapshot from '../data/customerProfilingSnapshot.json';
import crossChannelOverlap from '../data/crossChannelOverlap.json';

const API_PROXY_URL = '/api/nocodb/records';

const overlapMap = crossChannelOverlap as Record<
  string,
  {
    isOmnichannel: boolean;
    waCommerceOrders: number;
    waCommerceSpend: number;
    waHandledBy: string[];
  }
>;

interface NocoDBRecordRaw {
  Id: number;
  ['"Nama Customer"']?: string;
  ['Nama Customer']?: string;
  ['Kontak WhatsApp']?: string;
  ['Varian Parfum Favorit']?: string;
  ['Terakhir Belanja (Callback)']?: string;
  ['Total Belanja (Qty)']?: string | number;
  ['Tier Spender']?: string;
  ['Domisili Kota']?: string;
  ['Domisili Provinsi']?: string;
  ['Status Follow Up CS']?: string;
  ['Template Chat Promo WA']?: string;
}

export interface FetchProfilesResult {
  records: CustomerProfileRecord[];
  total: number;
  source: 'live' | 'snapshot';
  syncedAt: string;
}

function normalizePhone(p: string): string {
  let clean = p.replace(/[^0-9]/g, '');
  if (clean.startsWith('0')) clean = '62' + clean.slice(1);
  else if (clean.startsWith('8')) clean = '62' + clean;
  return clean;
}

function mapRawToRecord(r: NocoDBRecordRaw, idx: number): CustomerProfileRecord {
  const rawName = r['"Nama Customer"'] || r['Nama Customer'] || `Customer #${r.Id || idx + 1}`;
  const cleanName = rawName.replace(/^"|"$/g, '').trim();
  const cleanPhone = normalizePhone(String(r['Kontak WhatsApp'] || ''));
  const overlap = overlapMap[cleanPhone];

  return {
    id: r.Id || idx + 1,
    nama: cleanName,
    kontak: cleanPhone,
    varianFavorit: r['Varian Parfum Favorit'] || 'Scentplus Signature',
    terakhirBelanja: r['Terakhir Belanja (Callback)'] || '-',
    totalBelanjaQty: Number(r['Total Belanja (Qty)']) || 1,
    tierSpender: r['Tier Spender'] || 'New Buyer',
    kota: r['Domisili Kota'] || '-',
    provinsi: r['Domisili Provinsi'] || '-',
    statusFollowUp: r['Status Follow Up CS'] || 'Siap Ditawari Promo',
    templateChatWa: r['Template Chat Promo WA'] || '',
    isOmnichannel: overlap ? true : false,
    waCommerceOrders: overlap ? overlap.waCommerceOrders : 0,
    waCommerceSpend: overlap ? overlap.waCommerceSpend : 0,
    waHandledBy: overlap ? overlap.waHandledBy : [],
  };
}

/**
 * Fetch all customer profiles via Vercel/Vite Serverless API Proxy (/api/nocodb/records).
 * Avoids HTTPS -> HTTP Mixed Content blocks on Vercel and keeps token server-side.
 * Enriches profiles with Cross-Channel (WA Commerce) deduplication data.
 */
export async function fetchCustomerProfiles(
  _forceLive = false
): Promise<FetchProfilesResult> {
  const nowStr = new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  try {
    const res1 = await fetch(`${API_PROXY_URL}?limit=1000&offset=0`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (!res1.ok) {
      throw new Error(`NocoDB proxy responded with HTTP ${res1.status}`);
    }

    const data1 = await res1.json();
    const list1: NocoDBRecordRaw[] = Array.isArray(data1.list) ? data1.list : [];
    const totalRows: number = data1.pageInfo?.totalRows || list1.length;

    let allList = [...list1];

    if (totalRows > list1.length) {
      try {
        const res2 = await fetch(`${API_PROXY_URL}?limit=1000&offset=${list1.length}`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (res2.ok) {
          const data2 = await res2.json();
          if (Array.isArray(data2.list)) {
            allList = allList.concat(data2.list);
          }
        }
      } catch (err2) {
        console.warn('Page 2 fetch warning:', err2);
      }
    }

    if (allList.length > 0) {
      const mapped = allList.map((r, idx) => mapRawToRecord(r, idx));
      return {
        records: mapped,
        total: totalRows,
        source: 'live',
        syncedAt: nowStr,
      };
    }
  } catch (err) {
    console.warn('NocoDB Live fetch error, falling back to local snapshot:', err);
  }

  const fallback = (customerSnapshot as CustomerProfileRecord[]).map((c, idx) => {
    const cleanPhone = normalizePhone(c.kontak);
    const overlap = overlapMap[cleanPhone];
    return {
      ...c,
      id: c.id || idx + 1,
      kontak: cleanPhone,
      isOmnichannel: overlap ? true : false,
      waCommerceOrders: overlap ? overlap.waCommerceOrders : 0,
      waCommerceSpend: overlap ? overlap.waCommerceSpend : 0,
      waHandledBy: overlap ? overlap.waHandledBy : [],
    };
  });

  return {
    records: fallback,
    total: fallback.length,
    source: 'snapshot',
    syncedAt: nowStr,
  };
}

/**
 * Update Customer Follow-up status in NocoDB in real-time via API Proxy
 */
export async function updateCustomerStatusInNocoDB(
  id: number,
  newStatus: string
): Promise<boolean> {
  try {
    const res = await fetch(API_PROXY_URL, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        Id: id,
        'Status Follow Up CS': newStatus,
      }),
    });
    return res.ok;
  } catch (err) {
    console.error('Failed to update status in NocoDB:', err);
    return false;
  }
}
