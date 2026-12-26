import { cents, today, validDate, type Data, type Kind } from './data';

export type ParsedQuickEntry = {
  type: Kind;
  amountText?: string;
  description: string;
  categoryId?: string;
  accountId?: string;
  walletId?: string;
  date?: string;
};

const INCOME_HINT = /(?:^|\s)\+|\b(?:income|salary|bonus|refund|received)\b|รับเงิน|เงินเดือน|รายรับ|ได้เงิน|โบนัส|ค่าจ้าง|คืนเงิน|ขายของ|ปันผล|ดอกเบี้ย/i;
const EXPENSE_HINT = /(?:^|\s)-|\b(?:expense|spent|paid)\b|จ่าย|ซื้อ|ค่า|รายจ่าย|โอนออก/i;

const CATEGORY_KEYWORDS: { kind: Kind; pattern: RegExp; hints: string[] }[] = [
  { kind: 'income', pattern: /เงินเดือน|salary|โบนัส|bonus|ค่าจ้าง|ปันผล|ดอกเบี้ย/i, hints: ['เงินเดือน', 'salary'] },
  { kind: 'expense', pattern: /ข้าว|ก๋วยเตี๋ยว|กาแฟ|ชา|ชานม|น้ำ|อาหาร|ขนม|บุฟเฟ่ต์|หมูกระทะ|ชาบู|ส้มตำ|เซเว่น|7-?11|lineman|grab\s*food|food/i, hints: ['อาหาร', 'กิน', 'food'] },
  { kind: 'expense', pattern: /bts|mrt|arl|รถเมล์|แท็กซี่|taxi|grab|bolt|วิน|น้ำมัน|ทางด่วน|ที่จอดรถ|เดินทาง|ตั๋วรถ|ตั๋วเครื่องบิน/i, hints: ['เดินทาง', 'ขนส่ง', 'travel'] },
  { kind: 'expense', pattern: /ค่าเช่า|หอ|คอนโด|บ้าน|ค่าไฟ|ค่าน้ำ|ค่าเน็ต|อินเทอร์เน็ต|เน็ต|มือถือ|โทรศัพท์|ที่พัก|home|rent/i, hints: ['ที่พัก', 'บ้าน', 'home'] },
  { kind: 'expense', pattern: /เสื้อ|กางเกง|รองเท้า|กระเป๋า|ช้อป|shopee|lazada|tiktok|uniqlo|ซื้อของ|เครื่องสำอาง|shopping/i, hints: ['ช้อปปิ้ง', 'shopping'] },
];

function shiftDate(base: string, deltaDays: number): string {
  const [y, m, d] = base.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

export function parseQuickEntry(input: string, data: Data, baseDate = today()): ParsedQuickEntry {
  let text = input.trim().replace(/\s+/g, ' ');
  let date: string | undefined;

  // 1. Extract explicit ISO date (YYYY-MM-DD) or Thai relative date keywords.
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch && validDate(isoMatch[1])) {
    date = isoMatch[1];
    text = text.replace(isoMatch[0], ' ');
  } else if (/เมื่อวาน/.test(text)) {
    date = shiftDate(baseDate, -1);
    text = text.replace(/เมื่อวาน/g, ' ');
  } else if (/วันนี้/.test(text)) {
    date = baseDate;
    text = text.replace(/วันนี้/g, ' ');
  }

  // 2. Determine income vs expense.
  let type: Kind = 'expense';
  if (INCOME_HINT.test(text) && !EXPENSE_HINT.test(text)) {
    type = 'income';
  } else if (/^\+/.test(input.trim())) {
    type = 'income';
  }

  // 3. Extract monetary amount (supports optional commas, +/- sign, up to 2 decimals, optional บาท/฿/thb).
  let amountText: string | undefined;
  const amountRegex = /([+-]?)\s*(?:฿\s*)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?:\s*(?:บาท|บ\.|thb|baht))?(?!\d)/i;
  const amountMatch = text.match(amountRegex);
  if (amountMatch) {
    const sign = amountMatch[1];
    if (sign === '+') type = 'income';
    else if (sign === '-') type = 'expense';
    const whole = amountMatch[2].replace(/,/g, '');
    const frac = amountMatch[3];
    const candidate = frac !== undefined ? `${whole}.${frac}` : whole;
    try {
      const satang = cents(candidate);
      amountText = (satang / 100).toFixed(2);
      text = text.replace(amountMatch[0], ' ');
    } catch {
      amountText = undefined;
    }
  }

  // 4. Match active account and wallet by name.
  let accountId: string | undefined;
  let walletId: string | undefined;
  const lowerText = text.toLowerCase();
  const activeAccounts = [...data.accounts]
    .filter(a => !a.archived)
    .sort((a, b) => b.name.length - a.name.length);
  for (const account of activeAccounts) {
    const needle = account.name.trim().toLowerCase();
    if (needle && lowerText.includes(needle)) {
      accountId = account.id;
      const idx = lowerText.indexOf(needle);
      text = (text.slice(0, idx) + ' ' + text.slice(idx + account.name.trim().length)).replace(/\s+/g, ' ');
      break;
    }
  }
  if (accountId) {
    const lowerAfter = text.toLowerCase();
    const activeWallets = data.wallets
      .filter(w => w.accountId === accountId && !w.archived)
      .sort((a, b) => b.name.length - a.name.length);
    for (const wallet of activeWallets) {
      const needle = wallet.name.trim().toLowerCase();
      if (needle && lowerAfter.includes(needle)) {
        walletId = wallet.id;
        const idx = lowerAfter.indexOf(needle);
        text = (text.slice(0, idx) + ' ' + text.slice(idx + wallet.name.trim().length)).replace(/\s+/g, ' ');
        break;
      }
    }
  }

  // 5. Clean up description.
  const description = text
    .replace(/\b(?:thb|baht)\b/gi, ' ')
    .replace(/บาท|฿/g, ' ')
    .replace(/^[+\-·•,.\s]+|[+\-·•,.\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

  // 6. Match category (exact user category name first, then Thai/English keyword fallback).
  const candidateCategories = data.categories.filter(c => c.type === type);
  const fullLower = input.toLowerCase();
  let categoryId = candidateCategories.find(c => fullLower.includes(c.name.trim().toLowerCase()))?.id;
  if (!categoryId) {
    for (const rule of CATEGORY_KEYWORDS) {
      if (rule.kind !== type || !rule.pattern.test(input)) continue;
      const matched = candidateCategories.find(c =>
        rule.hints.some(hint => c.name.toLowerCase().includes(hint)),
      );
      if (matched) {
        categoryId = matched.id;
        break;
      }
    }
  }

  return {
    type,
    ...(amountText ? { amountText } : {}),
    description,
    ...(categoryId ? { categoryId } : {}),
    ...(accountId ? { accountId } : {}),
    ...(walletId ? { walletId } : {}),
    ...(date ? { date } : {}),
  };
}
