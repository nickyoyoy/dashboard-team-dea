import { CustomerProfileRecord } from '../types';
import customerSnapshot from '../data/customerProfilingSnapshot.json';

const API_PROXY_URL = '/api/nocodb/records';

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

function mapRawToRecord(r: NocoDBRecordRaw, idx: number): CustomerProfileRecord {
  const rawName = r['"Nama Customer"'] || r['Nama Customer'] || `Customer #${r.Id || idx + 1}`;
  const cleanName = rawName.replace(/^"|"$/g, '').trim();

  return {
    id: r.Id || idx + 1,
    nama: cleanName,
    kontak: String(r['Kontak WhatsApp'] || '').trim(),
    varianFavorit: r['Varian Parfum Favorit'] || 'Scentplus Signature',
    terakhirBelanja: r['Terakhir Belanja (Callback)'] || '-',
    totalBelanjaQty: Number(r['Total Belanja (Qty)']) || 1,
    tierSpender: r['Tier Spender'] || 'New Buyer',
    kota: r['Domisili Kota'] || '-',
    provinsi: r['Domisili Provinsi'] || '-',
    statusFollowUp: r['Status Follow Up CS'] || 'Siap Ditawari Promo',
    templateChatWa: r['Template Chat Promo WA'] || '',
  };
}

/**
 * Fetch all customer profiles via Vercel/Vite Serverless API Proxy (/api/nocodb/records).
 * Avoids HTTPS -> HTTP Mixed Content blocks on Vercel and keeps token server-side.
 * Falls back gracefully to bundled snapshot if network is unavailable.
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

  const fallback = customerSnapshot as CustomerProfileRecord[];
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
