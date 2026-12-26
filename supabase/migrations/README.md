# Supabase SQL Migration Order

ไฟล์ SQL ทั้งหมดอยู่ที่ root ของโปรเจ็กต์เพื่อคงความเข้ากันได้กับเอกสารเดิม สำหรับการตั้งค่าฐานข้อมูล **ใหม่** ให้รันตามลำดับนี้ใน Supabase SQL Editor:

1. [`coinkeeper-schema.sql`](../../coinkeeper-schema.sql) — ตารางหลัก (`categories`, `accounts`, `wallets`, `entries`, `transfers`, `monthly_budgets`, `account_budgets`)
2. [`coinkeeper-rls.sql`](../../coinkeeper-rls.sql) — เปิด Row Level Security (RLS) และสิทธิ์อ่านของ `authenticated`
3. [`coinkeeper-ledger.sql`](../../coinkeeper-ledger.sql) — `ledger_revisions` และ RPC `coinkeeper_read_ledger` / `coinkeeper_write_ledger`
4. [`coinkeeper-custom-wallet-kinds.sql`](../../coinkeeper-custom-wallet-kinds.sql) — รองรับวัตถุประสงค์กระเป๋าแบบกำหนดเอง (`custom_wallet_kinds`)
5. [`coinkeeper-recurring.sql`](../../coinkeeper-recurring.sql) — รองรับรายการประจำและค่าสมาชิก (`recurring_items`)
6. [`coinkeeper-discord.sql`](../../coinkeeper-discord.sql) — *(ไม่บังคับ)* ตารางและ RPC สำหรับเชื่อมต่อบอท Discord

> หมายเหตุ: สำหรับฐานข้อมูลเดิมที่มี `coinkeeper-custom-wallet-kinds.sql` แล้ว ให้รันเฉพาะ `coinkeeper-recurring.sql` เพิ่มเติม (ไม่ต้องรัน `coinkeeper-wallet-kinds.sql` หากใช้ `coinkeeper-custom-wallet-kinds.sql` แล้ว)
