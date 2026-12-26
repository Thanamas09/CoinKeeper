import 'server-only';

import { defaultWalletKind, initial, validate, type Data, type Kind, type RecurringItem, type WalletKind } from '../data';
import { getAdminClient } from './supabase-admin';

export class LedgerConflictError extends Error {
  constructor() {
    super('ข้อมูลเปลี่ยนจากอีกอุปกรณ์ กรุณาโหลดข้อมูลล่าสุดแล้วลองอีกครั้ง');
  }
}

export class InvalidLedgerError extends Error {}

let walletKindMigrationVerified = false;
let recurringMigrationVerified = false;

type LedgerRows = {
  revision: number;
  custom_wallet_kinds?: WalletKind[];
  recurring_items?: RecurringItem[];
  categories: { id: string; name: string; kind: Kind }[];
  accounts: {
    id: string; name: string; color: string; opening_satang: number;
    balance_adjustment_satang: number; wallets_enabled: boolean; archived: boolean; wallet_kind?: string;
  }[];
  wallets: { id: string; account_id: string; category_id: string | null; name: string; archived: boolean; wallet_kind?: string }[];
  entries: {
    id: string; kind: Kind; category_id: string; account_id: string | null; wallet_id: string | null;
    amount_satang: number; entry_date: string; note: string; description: string | null;
  }[];
  transfers: {
    id: string; from_account_id: string; from_wallet_id: string | null;
    to_account_id: string; to_wallet_id: string | null; amount_satang: number; transfer_date: string; note: string;
  }[];
  monthly_budgets: { budget_month: string; amount_satang: number }[];
  account_budgets: { budget_month: string; account_id: string; amount_satang: number }[];
};

export async function loadLedger(userId: string): Promise<{ data: Data; revision: number }> {
  const { data: result, error } = await getAdminClient().rpc('coinkeeper_read_ledger', { owner_id: userId });
  if (error || !result) throw new Error('Could not load ledger');
  const rows = result as LedgerRows;
  const accountBudgets = Object.create(null) as Record<string, Record<string, number>>;
  for (const row of rows.account_budgets) {
    const month = accountBudgets[row.budget_month] ??= Object.create(null);
    month[row.account_id] = row.amount_satang;
  }

  const data = validate({
    version: 2,
    customWalletKinds: rows.custom_wallet_kinds,
    recurring: rows.recurring_items,
    categories: rows.revision === 0 && rows.categories.length === 0
      ? initial.categories
      : rows.categories.map(c => ({ id: c.id, name: c.name, type: c.kind })),
    accounts: rows.accounts.map(a => ({
      id: a.id, name: a.name, color: a.color, opening: a.opening_satang,
      balanceAdjustment: a.balance_adjustment_satang, wallets: a.wallets_enabled, archived: a.archived, walletKind: a.wallet_kind,
    })),
    wallets: rows.wallets.map(w => ({
      id: w.id, accountId: w.account_id, categoryId: w.category_id ?? undefined,
      name: w.name, archived: w.archived, walletKind: w.wallet_kind,
    })),
    entries: rows.entries.map(e => ({
      id: e.id, type: e.kind, categoryId: e.category_id, accountId: e.account_id ?? undefined,
      walletId: e.wallet_id ?? undefined, amount: e.amount_satang, date: e.entry_date, note: e.note,
      description: e.description ?? undefined,
    })),
    transfers: rows.transfers.map(t => ({
      id: t.id, amount: t.amount_satang, date: t.transfer_date, note: t.note,
      from: { accountId: t.from_account_id, walletId: t.from_wallet_id ?? undefined },
      to: { accountId: t.to_account_id, walletId: t.to_wallet_id ?? undefined },
    })),
    budgets: Object.fromEntries(rows.monthly_budgets.map(b => [b.budget_month, b.amount_satang])),
    accountBudgets,
  });

  return { data, revision: rows.revision };
}

export async function saveLedger(userId: string, raw: unknown, revision: number): Promise<number> {
  let data: Data;
  try {
    data = validate(raw);
  } catch (error) {
    throw new InvalidLedgerError(error instanceof Error ? error.message : 'ข้อมูลไม่ถูกต้อง');
  }
  const admin = getAdminClient();
  const requiresWalletKindMigration = data.customWalletKinds?.length ||
    [...data.accounts, ...data.wallets].some(row => row.walletKind && row.walletKind !== defaultWalletKind);
  if (requiresWalletKindMigration && !walletKindMigrationVerified) {
    const { error } = await admin.from('ledger_revisions').select('custom_wallet_kinds').eq('user_id',userId).limit(0);
    if (error?.code === '42703' || error?.code === 'PGRST204') {
      throw new InvalidLedgerError('กรุณาอัปเดตฐานข้อมูล Cloud ด้วย coinkeeper-custom-wallet-kinds.sql ก่อนบันทึกการจัดสรรนี้');
    }
    if (error) throw new Error('Could not verify cloud wallet type storage');
    walletKindMigrationVerified = true;
  }
  if (data.recurring?.length && !recurringMigrationVerified) {
    const { error } = await admin.from('ledger_revisions').select('recurring_items').eq('user_id',userId).limit(0);
    if (error?.code === '42703' || error?.code === 'PGRST204') {
      throw new InvalidLedgerError('กรุณาอัปเดตฐานข้อมูล Cloud ด้วย coinkeeper-recurring.sql ก่อนบันทึกรายการประจำ');
    }
    if (error) throw new Error('Could not verify cloud recurring storage');
    recurringMigrationVerified = true;
  }
  const payload = {
    custom_wallet_kinds: data.customWalletKinds ?? [],
    recurring_items: data.recurring ?? [],
    categories: data.categories.map((c, sort_order) => ({ id: c.id, name: c.name, kind: c.type, sort_order })),
    accounts: data.accounts.map((a, sort_order) => ({
      id: a.id, name: a.name, color: a.color, opening_satang: a.opening,
      balance_adjustment_satang: a.balanceAdjustment ?? 0, wallets_enabled: a.wallets,
      archived: a.archived ?? false, wallet_kind: a.walletKind, sort_order,
    })),
    wallets: data.wallets.map((w, sort_order) => ({
      id: w.id, account_id: w.accountId, category_id: w.categoryId, name: w.name,
      archived: w.archived ?? false, wallet_kind: w.walletKind, sort_order,
    })),
    entries: data.entries.map((e, sort_order) => ({
      id: e.id, kind: e.type, category_id: e.categoryId, account_id: e.accountId,
      wallet_id: e.walletId, amount_satang: e.amount, entry_date: e.date,
      note: e.note, description: e.description, sort_order,
    })),
    transfers: data.transfers.map((t, sort_order) => ({
      id: t.id, from_account_id: t.from.accountId, from_wallet_id: t.from.walletId,
      to_account_id: t.to.accountId, to_wallet_id: t.to.walletId,
      amount_satang: t.amount, transfer_date: t.date, note: t.note, sort_order,
    })),
    monthly_budgets: Object.entries(data.budgets).map(([budget_month, amount_satang]) => ({ budget_month, amount_satang })),
    account_budgets: Object.entries(data.accountBudgets ?? {}).flatMap(([budget_month, allocations]) =>
      Object.entries(allocations).map(([account_id, amount_satang]) => ({ budget_month, account_id, amount_satang }))),
  };
  const { data: nextRevision, error } = await admin.rpc('coinkeeper_write_ledger', {
    owner_id: userId, expected_revision: revision, payload,
  });
  if (error) throw new Error('Could not save ledger');
  if (nextRevision === null) throw new LedgerConflictError();
  return Number(nextRevision);
}
