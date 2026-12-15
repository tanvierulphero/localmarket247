import { Document, DocumentType, BusinessSettings, Purchase, Expense } from '../types';

const LEGACY_SEED_DOC_IDS = new Set(['doc-1791125466306', 'doc-1791868437684']);
const OWNER_DRAW_CATEGORY = "Owner's Drawings / Personal Expense";

function getStartingDocNumber(type: DocumentType, settings?: Partial<BusinessSettings>): number {
  switch (type) {
    case 'BILL':
      return Math.max(1, Number(settings?.billStartNumber) || 10000);
    case 'CHALLAN':
      return Math.max(1, Number(settings?.challanStartNumber) || 9100);
    case 'INVOICE':
      return Math.max(1, Number(settings?.invoiceStartNumber) || 1);
    case 'QUOTATION':
      return Math.max(1, Number(settings?.quoteStartNumber) || 1);
    default:
      return 1;
  }
}

/**
 * Generates sequential document numbers for Challan, Invoice, Quotation, and Bill.
 * Honors prefix and starting serial number configured in Showroom Settings
 * (e.g., Bill starting at 10000, Challan starting at 9100) without any upper cap.
 */
export function generateNextDocNumber(
  type: DocumentType,
  documents: Document[] = [],
  settings?: Partial<BusinessSettings>
): string {
  const prefix =
    type === 'QUOTATION' ? (settings?.quotePrefix ?? 'JM/QT/2026/') :
    type === 'BILL' ? (settings?.billPrefix ?? 'JM/BILL/2026/') :
    type === 'CHALLAN' ? (settings?.challanPrefix ?? 'JM/CH/2026/') :
    (settings?.invoicePrefix ?? 'JM/INV/2026/');

  const startNum = getStartingDocNumber(type, settings);

  // Filter existing documents matching this type or prefix (ignore legacy initial demo seed records)
  const matchingDocs = (documents || []).filter(d => {
    if (!d || !d.docNumber) return false;
    if (LEGACY_SEED_DOC_IDS.has(d.id)) return false;
    if (d.type === type) return true;
    if (prefix && d.docNumber.startsWith(prefix)) return true;
    return false;
  });

  const existingNumbersSet = new Set(
    (documents || [])
      .filter(d => d && d.docNumber)
      .map(d => d.docNumber.trim())
  );

  const numbers: number[] = [];
  for (const doc of matchingDocs) {
    if (!doc.docNumber) continue;
    const raw = doc.docNumber.trim();
    const targetSegment = prefix && raw.startsWith(prefix) ? raw.slice(prefix.length) : raw;
    const match = targetSegment.match(/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > 0) {
        numbers.push(num);
      }
    }
  }

  let nextNum = numbers.length > 0 ? Math.max(startNum, Math.max(...numbers) + 1) : startNum;

  // Format with at least 4 digits padding: 0001 ... 9100 ... 10000 ...
  const formatCandidate = (n: number) => {
    const padLength = Math.max(4, String(n).length);
    return `${prefix}${String(n).padStart(padLength, '0')}`;
  };

  let candidate = formatCandidate(nextNum);
  while (existingNumbersSet.has(candidate)) {
    nextNum += 1;
    candidate = formatCandidate(nextNum);
  }

  return candidate;
}

/**
 * Generates sequential Purchase serial numbers (e.g., PUR/2026/001 ... 999, 1000, 1001...)
 * using prefix and starting serial configured in Showroom Settings.
 */
export function generateNextPurchaseNumber(
  purchases: Purchase[] = [],
  settings?: Partial<BusinessSettings>
): string {
  const currentYear = new Date().getFullYear();
  const prefix = settings?.purchasePrefix !== undefined && settings.purchasePrefix !== ''
    ? settings.purchasePrefix
    : `PUR/${currentYear}/`;
  const startNum = Math.max(1, Number(settings?.purchaseStartNumber) || 1);

  const existingSet = new Set(
    (purchases || [])
      .filter(p => p && p.purchaseNumber)
      .map(p => p.purchaseNumber.trim())
  );

  const numbers: number[] = [];
  for (const p of purchases || []) {
    if (!p || !p.purchaseNumber) continue;
    const raw = p.purchaseNumber.trim();
    const targetSegment = prefix && raw.startsWith(prefix) ? raw.slice(prefix.length) : raw;
    const match = targetSegment.match(/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > 0) {
        numbers.push(num);
      }
    }
  }

  let nextNum = numbers.length > 0 ? Math.max(startNum, Math.max(...numbers) + 1) : startNum;
  const formatCandidate = (n: number) => {
    const padLength = Math.max(3, String(n).length);
    return `${prefix}${String(n).padStart(padLength, '0')}`;
  };

  let candidate = formatCandidate(nextNum);
  while (existingSet.has(candidate)) {
    nextNum += 1;
    candidate = formatCandidate(nextNum);
  }

  return candidate;
}

/**
 * Generates sequential Daily Expense serial numbers (e.g., EXP/2026/001, 002...)
 * using prefix and starting serial configured in Showroom Settings.
 */
export function generateNextExpenseNumber(
  expenses: Expense[] = [],
  settings?: Partial<BusinessSettings>
): string {
  const currentYear = new Date().getFullYear();
  const prefix = settings?.expensePrefix !== undefined && settings.expensePrefix !== ''
    ? settings.expensePrefix
    : `EXP/${currentYear}/`;
  const startNum = Math.max(1, Number(settings?.expenseStartNumber) || 1);

  const existingSet = new Set(
    (expenses || [])
      .filter(e => e && e.expenseNumber)
      .map(e => e.expenseNumber.trim())
  );

  const dailyExpenses = (expenses || []).filter(
    e => e && e.expenseNumber && (e.category !== OWNER_DRAW_CATEGORY || (prefix && e.expenseNumber.startsWith(prefix)))
  );

  const numbers: number[] = [];
  for (const exp of dailyExpenses) {
    const raw = exp.expenseNumber.trim();
    const targetSegment = prefix && raw.startsWith(prefix) ? raw.slice(prefix.length) : raw;
    const match = targetSegment.match(/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > 0) {
        numbers.push(num);
      }
    }
  }

  let nextNum = numbers.length > 0 ? Math.max(startNum, Math.max(...numbers) + 1) : startNum;
  const formatCandidate = (n: number) => {
    const padLength = Math.max(3, String(n).length);
    return `${prefix}${String(n).padStart(padLength, '0')}`;
  };

  let candidate = formatCandidate(nextNum);
  while (existingSet.has(candidate)) {
    nextNum += 1;
    candidate = formatCandidate(nextNum);
  }

  return candidate;
}

/**
 * Generates sequential Owner Draw serial numbers (e.g., DRAW/2026/001, 002...)
 * using prefix and starting serial configured in Showroom Settings.
 */
export function generateNextOwnerDrawNumber(
  expenses: Expense[] = [],
  settings?: Partial<BusinessSettings>
): string {
  const currentYear = new Date().getFullYear();
  const prefix = settings?.ownerDrawPrefix !== undefined && settings.ownerDrawPrefix !== ''
    ? settings.ownerDrawPrefix
    : `DRAW/${currentYear}/`;
  const startNum = Math.max(1, Number(settings?.ownerDrawStartNumber) || 1);

  const existingSet = new Set(
    (expenses || [])
      .filter(e => e && e.expenseNumber)
      .map(e => e.expenseNumber.trim())
  );

  const ownerDraws = (expenses || []).filter(
    e => e && e.expenseNumber && (e.category === OWNER_DRAW_CATEGORY || (prefix && e.expenseNumber.startsWith(prefix)))
  );

  const numbers: number[] = [];
  for (const exp of ownerDraws) {
    const raw = exp.expenseNumber.trim();
    const targetSegment = prefix && raw.startsWith(prefix) ? raw.slice(prefix.length) : raw;
    const match = targetSegment.match(/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > 0) {
        numbers.push(num);
      }
    }
  }

  let nextNum = numbers.length > 0 ? Math.max(startNum, Math.max(...numbers) + 1) : startNum;
  const formatCandidate = (n: number) => {
    const padLength = Math.max(3, String(n).length);
    return `${prefix}${String(n).padStart(padLength, '0')}`;
  };

  let candidate = formatCandidate(nextNum);
  while (existingSet.has(candidate)) {
    nextNum += 1;
    candidate = formatCandidate(nextNum);
  }

  return candidate;
}

/**
 * Generates sequential Money Receipt serial numbers (e.g., MR-20261208-1001 or custom prefix)
 * using prefix, optional YYYYMMDD date segment, and starting serial configured in Showroom Settings.
 */
export function generateNextMoneyReceiptNumber(
  documents: Document[] = [],
  paymentDate?: string,
  settings?: Partial<BusinessSettings>
): string {
  const prefix = settings?.moneyReceiptPrefix !== undefined && settings.moneyReceiptPrefix !== ''
    ? settings.moneyReceiptPrefix
    : 'MR-';
  const includeDate = settings?.moneyReceiptIncludeDate !== false && settings?.moneyReceiptIncludeDate !== 0;
  const startNum = Math.max(1, Number(settings?.moneyReceiptStartNumber) || 1001);

  const dateCompact = (paymentDate || new Date().toISOString().split('T')[0]).replace(/[^0-9]/g, '') ||
    new Date().toISOString().split('T')[0].replace(/-/g, '');
  const basePrefix = includeDate ? `${prefix}${dateCompact}-` : prefix;

  const existingSet = new Set<string>();
  const numbers: number[] = [];

  for (const doc of documents || []) {
    if (!doc || !doc.notes) continue;
    const refRegex = /Ref:\s*([A-Za-z0-9_\/-]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = refRegex.exec(doc.notes)) !== null) {
      const refCode = m[1].trim();
      existingSet.add(refCode);
      if (refCode.startsWith(prefix)) {
        const afterPrefix = refCode.slice(prefix.length);
        const matchDigits = afterPrefix.match(/(\d+)$/);
        if (matchDigits) {
          const num = parseInt(matchDigits[1], 10);
          if (!isNaN(num) && num > 0) {
            numbers.push(num);
          }
        }
      }
    }
  }

  let nextNum = numbers.length > 0 ? Math.max(startNum, Math.max(...numbers) + 1) : startNum;
  const formatCandidate = (n: number) => {
    const padLength = Math.max(4, String(n).length);
    return `${basePrefix}${String(n).padStart(padLength, '0')}`;
  };

  let candidate = formatCandidate(nextNum);
  while (existingSet.has(candidate)) {
    nextNum += 1;
    candidate = formatCandidate(nextNum);
  }

  return candidate;
}
