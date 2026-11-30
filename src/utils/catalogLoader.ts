import { InventoryItem } from '../types/hotel';
import { getTodayISO } from './ethiopianCalendar';

/**
 * RFC-4180 compliant CSV parser supporting quoted fields and escaped quotes ("").
 */
export function parseCSV(text: string): string[][] {
  const cleanText = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField.trim());
        if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((c) => c.length > 0)) rows.push(currentRow);
  }

  return rows;
}

/**
 * Splits "ቅዱስ ጊዮርጊስ (St. George)" into { amharicName, englishName }.
 */
function splitBilingualLabel(raw: string): { amharicName: string; name: string } {
  const match = raw.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (match) {
    const amPart = match[1].trim();
    const enPart = match[2].trim();
    return {
      amharicName: amPart || raw,
      name: enPart || raw,
    };
  }
  return { amharicName: raw, name: raw };
}

function isExcludedHallOrRoomItem(rawName: string, locationOrDept: string): boolean {
  const combined = `${rawName} ${locationOrDept}`.toLowerCase();
  if (
    combined.includes('banquet') ||
    combined.includes('conference chair') ||
    combined.includes('stage table') ||
    combined.includes('podium') ||
    combined.includes('projector') ||
    combined.includes('guest room') ||
    combined.includes('bedding') ||
    combined.includes('mattress')
  ) {
    return true;
  }
  const locLower = locationOrDept.toLowerCase();
  return locLower.startsWith('event hall');
}

function cleanLocationLabel(raw: string): string {
  return raw
    .replace(/\s*\/\s*Hall\s*\([^)]*\)/gi, '')
    .replace(/\s*\/\s*Hall/gi, '')
    .replace(/Event Hall\s*\/\s*/gi, '')
    .replace(/\s*\(ሬስቶራንት\/አዳራሽ\)/g, ' (ሬስቶራንት)')
    .replace(/\s*\(አዳራሽ\/ባር\)/g, ' (ባር)')
    .replace(/Cashier\s*\/\s*Reception/gi, 'Cashier')
    .replace(/Housekeeping/gi, 'Cleaning & Facility')
    .trim();
}

export async function loadHotelCatalogFromCsvs(zeroStock = true): Promise<InventoryItem[]> {
  const today = getTodayISO();
  const items: InventoryItem[] = [];

  const [bevRes, kitRes, conRes, fixRes] = await Promise.all([
    fetch('/assets/aistudio/ethiopian_beverages_list_c406801a.csv'),
    fetch('/assets/aistudio/ethiopian_kitchen_ingredients_e382f284.csv'),
    fetch('/assets/aistudio/hotel_consumables_list_9f2cf0c2.csv'),
    fetch('/assets/aistudio/hotel_fixed_assets_list_2170e7c2.csv'),
  ]);

  if (bevRes.ok) {
    const rows = parseCSV(await bevRes.text()).slice(1);
    rows.forEach((cols, idx) => {
      const [rawName = '', subCategory = '', brand = '', sellingUnit = 'Bottle', stockInUnit = 'Crate'] = cols;
      if (!rawName) return;
      const { amharicName, name } = splitBilingualLabel(rawName);
      items.push({
        id: `cat-bv-${idx + 1}`,
        sku: `BV-${String(idx + 1).padStart(3, '0')}`,
        name,
        amharicName,
        category: 'beverages_bar',
        subCategory,
        brandOrLocation: brand,
        unit: stockInUnit.split('/')[0].trim() || 'Crate',
        stockInUnit: `${stockInUnit} · Sell: ${sellingUnit}`,
        quantity: zeroStock ? 0 : 0,
        minThreshold: 5,
        wacCost: 0,
        layers: [],
        lastUpdated: today,
      });
    });
  }

  if (kitRes.ok) {
    const rows = parseCSV(await kitRes.text()).slice(1);
    rows.forEach((cols, idx) => {
      const [rawName = '', subCategory = '', issueUnit = 'Kg', stockInUnit = 'Kg', storage = 'Dry Store'] = cols;
      if (!rawName) return;
      const { amharicName, name } = splitBilingualLabel(rawName);
      items.push({
        id: `cat-fd-${idx + 1}`,
        sku: `FD-${String(idx + 1).padStart(3, '0')}`,
        name,
        amharicName,
        category: 'food_kitchen',
        subCategory,
        brandOrLocation: storage,
        unit: issueUnit.split('/')[0].trim() || 'Kg',
        stockInUnit,
        quantity: 0,
        minThreshold: 10,
        wacCost: 0,
        layers: [],
        lastUpdated: today,
      });
    });
  }

  if (conRes.ok) {
    const rows = parseCSV(await conRes.text()).slice(1);
    rows.forEach((cols, idx) => {
      const [rawName = '', subCategory = '', issueUnit = 'Piece', stockInUnit = 'Pack', dept = 'Cleaning & Facility'] = cols;
      if (!rawName || isExcludedHallOrRoomItem(rawName, dept)) return;
      const { amharicName, name } = splitBilingualLabel(rawName);
      items.push({
        id: `cat-hk-${idx + 1}`,
        sku: `HK-${String(idx + 1).padStart(3, '0')}`,
        name,
        amharicName,
        category: 'housekeeping',
        subCategory,
        brandOrLocation: cleanLocationLabel(dept),
        unit: issueUnit.split('/')[0].trim() || 'Piece',
        stockInUnit,
        quantity: 0,
        minThreshold: 10,
        wacCost: 0,
        layers: [],
        lastUpdated: today,
      });
    });
  }

  if (fixRes.ok) {
    const rows = parseCSV(await fixRes.text()).slice(1);
    rows.forEach((cols, idx) => {
      const [
        assetCode = `FA-${idx + 1}`,
        rawName = '',
        subCategory = '',
        location = 'Hotel',
        unit = 'Piece',
        lifespan = '5-8 Years',
        status = 'Active',
      ] = cols;
      if (!rawName || isExcludedHallOrRoomItem(rawName, location)) return;
      const { amharicName, name } = splitBilingualLabel(rawName);
      items.push({
        id: `cat-fa-${idx + 1}`,
        sku: assetCode,
        name,
        amharicName,
        category: 'fixed_assets',
        subCategory,
        brandOrLocation: cleanLocationLabel(location),
        unit: unit.split('/')[0].trim() || 'Piece',
        lifespan,
        assetStatus: status,
        quantity: 0,
        minThreshold: 1,
        wacCost: 0,
        layers: [],
        lastUpdated: today,
      });
    });
  }

  return items;
}
