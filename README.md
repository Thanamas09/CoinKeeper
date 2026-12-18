[**เปิดเว็บ CoinKeeper บน Vercel**](https://coinkeeper-seven.vercel.app/)

# CoinKeeper

CoinKeeper คือเว็บบันทึกรายรับรายจ่ายภาษาไทยสำหรับติดตามว่าเงินอยู่ที่ไหน ใช้ไปกับอะไร และเหลืองบเท่าไรในแต่ละเดือน รองรับหลายบัญชีและการจัดสรรเงินเป็นกระเป๋าตามวัตถุประสงค์ เหมาะสำหรับคนที่อยากแยกเงินใช้จ่าย เงินออม และเงินสำหรับเป้าหมายต่าง ๆ

## ลองใช้งานใน 1 นาที

1. กด **ลองโหมด Demo** ในเมนูด้านข้าง หรือเปิด [Demo ในเครื่อง](http://localhost:3000/#demo) หลังรันเว็บ เมื่ออยู่ในหน้าภาพรวม ให้กดหมวดในกราฟเพื่อดูรายการที่รวมเป็นยอดนั้น
2. เปิด **Budget vs Actual** เพื่อดูตัวอย่างของนิสิตจุฬาฯ ในเดือนพฤศจิกายน 2569 ตั้งงบไว้ **฿10,000** จ่ายจริง **฿11,500** และเกินงบ **฿1,500**
3. กด **ดูรายการที่รวมในยอดจริง** เพื่อดูที่มาของยอด หรือลองแบ่งงบให้แต่ละบัญชีและเพิ่มรายจ่ายเพื่อดูว่ารายงานเปลี่ยนอย่างไร

4. เปิด **บัญชีและกระเป๋า** แล้วกดกระเป๋า **ใช้จ่าย** เพื่อดูยอดรวม ฿800 แยกตามบัญชี

Demo ใช้ข้อมูลสมมติ การแก้ไขจะถูกล้างเมื่อกด **ออกจาก Demo** หรือรีเฟรชหน้าเว็บ

## เริ่มบันทึกข้อมูลของตัวเอง

1. กด **เพิ่มบัญชี** ในหน้าภาพรวมหรือไปที่ **บัญชีและกระเป๋า** แล้วเพิ่มบัญชีเงินสดหรือบัญชีธนาคารพร้อมยอดตั้งต้น เงินในบัญชีจะเริ่มจาก **เงินที่ยังไม่จัดสรร**
2. กด **เพิ่มรายการ** แล้วเลือกประเภท รายละเอียด จำนวนเงิน หมวดหมู่ และบัญชีที่เกี่ยวข้อง ใช้ **โอนเงิน** เมื่อต้องการย้ายเงินระหว่างบัญชี
3. ใช้ **ภาพรวม** เพื่อดูกราฟรายรับรายจ่าย และ **Budget vs Actual** เพื่อกำหนดงบรวม แบ่งงบรายบัญชี และย้อนดูรายการที่ทำให้ใช้เกินงบ การโอนมีประวัติในบัญชีต้นทางและปลายทาง ส่วนรายงานงบใช้ยอดรายจ่ายของเดือนที่เลือก
4. ยอดรวมทุกบัญชีและยอดในกระเป๋าเงินออมแสดงเงินที่มีอยู่ทั้งหมด ส่วนรายรับ รายจ่าย และยอดสุทธิแสดงเฉพาะเดือนที่เลือก
5. เปิด **รายการทั้งหมด** เพื่อค้นหา กรองรายการ หรือส่งออก CSV ใช้ **เครื่องคิดเลข** เพื่อวางแผนวงเงินต่อวันจากยอดคงเหลือในบัญชีที่เลือก

### การจัดสรรเงิน

เปิด **บัญชีและกระเป๋า → จัดสรรเงิน** แล้วเลือกบัญชี วัตถุประสงค์ และจำนวนเงิน กดกระเป๋า เช่น **ใช้จ่าย** หรือ **ฉุกเฉิน** เพื่อดูยอดรวมและยอดแยกตามบัญชี ใช้ **จัดการวัตถุประสงค์** เพื่อเพิ่มกระเป๋าตามเป้าหมายของคุณ

หากต้องการคืนเงินที่จัดสรรหรือย้ายไปกระเป๋าอื่น ให้เปิดรายละเอียดบัญชีแล้วกด **ย้ายเงิน** ข้างกระเป๋า การจัดสรรจะแสดงในประวัติบัญชีและไม่นับเป็นรายรับหรือรายจ่าย

เมื่อเปิดข้อมูลเดิม ยอดในกระเป๋าที่สร้างไว้จะรวมตามวัตถุประสงค์เดิม ส่วนเงินที่เหลือในบัญชีจะแสดงเป็น **เงินที่ยังไม่จัดสรร**

## ข้อมูลและการสำรอง

- **บันทึกในอุปกรณ์** ใช้ IndexedDB ข้อมูลผูกกับเบราว์เซอร์ โปรไฟล์ และโดเมนเดิม การล้างข้อมูลเว็บไซต์อาจทำให้รายการหาย
- **บัญชีคลาวด์** ใช้ Google Sign-In ผ่าน Supabase เมื่อเปิดใช้งานแล้ว ให้กด **เข้าสู่ระบบด้วย Google** เพื่อใช้สมุดบัญชีเดียวกันข้ามอุปกรณ์ ถ้าต้องการย้ายข้อมูลจากโหมดในอุปกรณ์ ให้ส่งออก JSON ก่อนลงชื่อเข้าใช้ แล้วนำเข้าในโหมดคลาวด์
- **สำรองข้อมูล** ใช้ JSON เพื่อกู้คืนทั้งสมุดบัญชี รวมบัญชี กระเป๋า งบ หมวดหมู่ และการโอน รองรับไฟล์สำรองเวอร์ชัน 1 และ 2 ขนาดไม่เกิน 10 MB เลือกเพิ่มรวมกับข้อมูลเดิมหรือแทนที่ทั้งหมดหลังยืนยันได้ เมนูสำรองข้อมูลยังส่งออก CSV รวมรายการโอนสำหรับเปิดในสเปรดชีต
- ยอดบัญชีรวมรายการที่ลงวันที่ล่วงหน้า ระบบตรวจยอดหลังแก้ไขและปฏิเสธรายการที่ทำให้แหล่งเงินติดลบ ถ้ามีรายการจากเวอร์ชันเดิม ให้เปิด **รายการเดิมที่ยังไม่ผูกบัญชี** เพื่อตรวจผลต่อยอดก่อนผูกเข้าบัญชี

## โครงสร้างโปรเจ็กต์

| ส่วน | เทคโนโลยีและตำแหน่ง |
| --- | --- |
| หน้าเว็บภาษาไทย | Next.js App Router, React, TypeScript, Tailwind CSS และ Lucide ใน [`app/`](app/) และ [`src/main.tsx`](src/main.tsx) |
| สมุดบัญชีในเบราว์เซอร์ | IndexedDB ผ่าน `idb` พร้อมกฎคำนวณยอดและตรวจข้อมูลใน [`src/data.ts`](src/data.ts) |
| สมุดบัญชีออนไลน์ | Supabase Auth และ Postgres ผ่าน [`app/api/ledger/`](app/api/ledger/) ระบบตรวจหมายเลขรุ่นก่อนบันทึกเพื่อป้องกันการเขียนทับข้อมูลที่เพิ่งแก้จากอุปกรณ์อื่นหรือ Discord |
| Discord | เชื่อมบัญชีผ่านรหัสชั่วคราว แล้วใช้ `/coin menu` เพื่อดูยอดและเพิ่มรายการในสมุดบัญชีออนไลน์ โค้ดอยู่ใน [`src/server/discord/`](src/server/discord/) |

## รันในเครื่อง

ต้องใช้ **Node.js 22.12 ขึ้นไป** พร้อม npm

```sh
git clone https://github.com/Thanamas09/CoinKeeper.git
cd CoinKeeper
npm ci
npm run dev
```

เปิด [CoinKeeper ในเครื่อง](http://localhost:3000) เพื่อใช้โหมดในอุปกรณ์และ Demo ได้ทันที สำหรับ Google Sign-In ให้ตั้งค่าตามหัวข้อถัดไป

```sh
npm test       # รันชุดทดสอบ Vitest
npm run build  # สร้าง production build
npm start      # เปิด production build ในเครื่อง
```

ชุดทดสอบครอบคลุมยอดบัญชี การโอน การย้ายข้อมูล IndexedDB การนำเข้า JSON งบเทียบยอดจริง เครื่องคิดเลข และ Discord

## ตั้งค่า Google Sign-In และฐานข้อมูลคลาวด์

1. สำหรับโปรเจ็กต์ Supabase ใหม่ ให้รัน SQL ใน **SQL Editor** ตามลำดับ ไฟล์ละหนึ่งครั้ง
   1. [`coinkeeper-schema.sql`](coinkeeper-schema.sql)
   2. [`coinkeeper-rls.sql`](coinkeeper-rls.sql)
   3. [`coinkeeper-ledger.sql`](coinkeeper-ledger.sql)
   4. [`coinkeeper-custom-wallet-kinds.sql`](coinkeeper-custom-wallet-kinds.sql)

   ถ้าฐานเดิมมี schema, RLS และ ledger อยู่แล้ว ให้รันเฉพาะไฟล์ `coinkeeper-custom-wallet-kinds.sql` เพื่อรองรับการจัดสรรตามวัตถุประสงค์บนคลาวด์

2. เปิด **Google Provider** ใน Supabase แล้วใส่ Client ID และ Client Secret จาก OAuth client ประเภท **Web application** ใน Google Auth Platform ใช้ URL callback ที่ Supabase แสดงเป็น **Authorized redirect URI** ฝั่ง Google [คู่มือ Google Sign-In ของ Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
3. ใน **Supabase → Authentication → URL Configuration** เพิ่ม `http://localhost:3000/auth/callback` สำหรับทดสอบในเครื่อง สำหรับเว็บที่เผยแพร่แล้ว ให้ตั้ง **Site URL** เป็น `https://coinkeeper-seven.vercel.app` และเพิ่ม `https://coinkeeper-seven.vercel.app/auth/callback` ใน **Redirect URLs** หากเผยแพร่บนโดเมนของตัวเอง ให้ใช้โดเมนนั้น [คู่มือ Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
4. คัดลอก [`.env.example`](.env.example) เป็น `.env.local` แล้วกำหนดค่าจากโปรเจ็กต์ Supabase เดียวกัน

   | ตัวแปร | ค่าที่ใช้ |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key สำหรับเบราว์เซอร์ |
   | `SUPABASE_SECRET_KEY` | Secret key สำหรับ API ฝั่งเซิร์ฟเวอร์ |

   เก็บ `.env.local` นอก Git แล้วเริ่มเซิร์ฟเวอร์ใหม่เพื่อทดสอบ Google Sign-In

### เผยแพร่บน Vercel และตรวจปุ่ม Google

ตั้ง **Framework Preset** เป็น Next.js และเพิ่มตัวแปร Supabase ทั้งสามใน **Settings → Environment Variables** สำหรับ **Production** เก็บ `SUPABASE_SECRET_KEY` เป็นค่า Sensitive แล้วกด **Redeploy** ที่ deployment ของ Production เพื่อให้ Next.js อ่านตัวแปรทั้งสองที่ขึ้นต้นด้วย `NEXT_PUBLIC_` ตอน build [คู่มือ Environment Variables ของ Vercel](https://vercel.com/docs/environment-variables)

- **ปุ่ม Google ไม่ขึ้น** ให้ออกจาก Demo แล้วตรวจชื่อและ Environment ของตัวแปร `NEXT_PUBLIC_SUPABASE_URL` กับ `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` ค่าใดค่าหนึ่งหายตอน build จะทำให้แอปเปิดในโหมดบันทึกในอุปกรณ์โดยซ่อนปุ่ม Google
- **มีปุ่มแล้วแต่ลงชื่อเข้าใช้ไม่สำเร็จ** ให้ตรวจว่าเปิด Google Provider และตั้ง callback ทั้งใน Google กับ Supabase ตรงตามขั้นตอนด้านบน ถ้า OAuth app อยู่ในสถานะ Testing ให้ทดสอบด้วยบัญชีที่อยู่ในรายชื่อ Test users
- หลัง deploy ให้เปิดโดเมน Production ในหน้าต่างส่วนตัว กด **เข้าสู่ระบบด้วย Google** แล้วตรวจว่ากลับมาที่เว็บและเห็นปุ่ม **บัญชีคลาวด์** จากนั้นทดสอบบันทึกและโหลดรายการตัวอย่าง

### เปิดใช้ Discord เพิ่มเติม

1. รัน [`coinkeeper-discord.sql`](coinkeeper-discord.sql) ใน Supabase แล้วสร้างแอปใน Discord Developer Portal เปิด **User Install** ด้วย scope `applications.commands` และเลือก **Discord Provided Link**
2. ตั้ง `DISCORD_APPLICATION_ID` และ `DISCORD_PUBLIC_KEY` ใน `.env.local` และ Vercel แล้วเผยแพร่ใหม่ ตั้ง **Interactions Endpoint URL** เป็น `https://coinkeeper-seven.vercel.app/api/discord/interactions` หรือใช้โดเมนของ deployment ตัวเอง
3. ใส่ `DISCORD_BOT_TOKEN` ใน `.env.local` สำหรับลงทะเบียนคำสั่งด้วย `node --env-file=.env.local scripts/register-discord-command.mjs` แล้วติดตั้งแอป Discord
4. ใน CoinKeeper เปิด **บัญชีคลาวด์** แล้วกด **สร้างรหัสเชื่อม Discord** เพื่อขอรหัส ใช้ `/coin link` พร้อมรหัสจากเว็บ แล้วเปิด `/coin menu` เพื่อทดลองบันทึกและตรวจผลในเว็บ
