import {cents, money, validDate, validate, type Entry, type Kind} from '../../data';
import {LedgerConflictError, loadLedger, saveLedger} from '../ledger';
import {linkedUserId, redeemLinkCode} from './link';
import {
  categories, categoryMenu, dateModal, isKind, isPeriod, locationMenu, locations, menu,
  message, periodMenu, periodValue, recordModal, report, unlinkedView, validRange,
  type Message,
} from './views';

type Component = {
  custom_id?:string;
  value?:unknown;
  component?:Component;
  components?:Component[];
};

type Option = {name:string;value?:unknown;options?:Option[]};

export type Interaction = {
  type:number;
  id:string;
  application_id:string;
  token:string;
  member?:{user?:{id?:string}};
  user?:{id?:string};
  data?:{
    name?:string;
    options?:Option[];
    custom_id?:string;
    values?:string[];
    components?:Component[];
  };
};

type Work = () => Promise<Message>;

function form(interaction:Interaction) {
  const fields = new Map<string,string>();
  for (const outer of interaction.data?.components ?? []) {
    const children = outer.component ? [outer.component] : outer.components ?? [];
    for (const child of children) {
      if (child.custom_id && typeof child.value === 'string') fields.set(child.custom_id,child.value);
    }
  }
  return fields;
}

function page(value:string|undefined) {
  return value && /^\d{1,5}$/.test(value) ? Number(value) : 0;
}

const isOptionToken = (value:unknown):value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{22}$/.test(value);

function authenticated(interaction:Interaction, work:(userId:string)=>Promise<Message>):Work {
  return async () => {
    const discordUser = interaction.member?.user?.id ?? interaction.user?.id;
    if (!discordUser) return unlinkedView();
    const userId = await linkedUserId(discordUser);
    return userId ? await work(userId) : unlinkedView();
  };
}

async function record(interaction:Interaction, userId:string, kind:Kind, locationToken:string, categoryToken:string) {
  const fields = form(interaction);
  const amountText = fields.get('amount')?.trim() ?? '';
  const date = fields.get('date')?.trim();
  if (!validDate(date)) return message('วันที่ไม่ถูกต้อง กรุณาใช้ YYYY-MM-DD แล้วเริ่มบันทึกอีกครั้งจากเมนู');
  const description = fields.get('description')?.trim() ?? '';
  const note = fields.get('note')?.trim() ?? '';
  let amount:number;
  try { amount = cents(amountText); }
  catch (error) {
    return message(error instanceof Error ? error.message : 'จำนวนเงินไม่ถูกต้อง');
  }

  const id = 'discord:'+interaction.id;
  for (let attempt=0; attempt<3; attempt++) {
    const {data,revision} = await loadLedger(userId);
    if (data.entries.some(item=>item.id === id)) return message('รายการนี้บันทึกแล้ว');
    const destination = locations(data).find(item=>item.value === locationToken);
    const category = categories(data,kind).find(item=>item.value === categoryToken);
    if (!destination || !category) return message('บัญชีหรือหมวดหมู่มีการเปลี่ยนแปลง กรุณาเลือกใหม่');

    const entry:Entry = {
      ...destination.place, id, amount, date, type:kind, categoryId:category.category.id,
      note, ...(description ? {description} : {}),
    };
    let next;
    try { next = validate({...data,entries:[...data.entries,entry]}); }
    catch (error) {
      const reason = error instanceof Error ? error.message : 'ข้อมูลรายการไม่ถูกต้อง';
      return message(reason.slice(0,1000));
    }

    try {
      await saveLedger(userId,next,revision);
      return message('บันทึก'+(kind === 'income' ? 'รายรับ' : 'รายจ่าย')+' '+money(amount)+' แล้ว');
    } catch (error) {
      if (!(error instanceof LedgerConflictError)) throw error;
    }
  }

  return message('ข้อมูลมีการแก้ไขพร้อมกัน กรุณาเปิดเมนูแล้วลองบันทึกอีกครั้ง');
}

export function handleInteraction(interaction:Interaction) {
  const data = interaction.data;
  if (interaction.type === 2 && data?.name === 'coin') {
    const command = data.options?.[0];
    if (!command || command.name === 'menu') return authenticated(interaction,async ()=>menu());
    if (command.name === 'link') {
      return async () => {
        const discordUser = interaction.member?.user?.id ?? interaction.user?.id;
        const code = command.options?.find(option=>option.name === 'code')?.value;
        if (!discordUser || typeof code !== 'string') return message('กรุณาใส่รหัสเชื่อมจาก CoinKeeper');
        const result = await redeemLinkCode(discordUser,code);
        if (result === 'invalid') return message('รหัสไม่ถูกต้อง หมดอายุ หรือถูกใช้แล้ว สร้างรหัสใหม่จาก CoinKeeper ได้');
        if (result === 'already_linked') {
          return message('บัญชีนี้เชื่อมกับ Discord อยู่แล้ว กรุณายกเลิกการเชื่อมจาก CoinKeeper ก่อน');
        }
        return menu();
      };
    }
  }

  const [prefix, action, kind, first, second, third] = data?.custom_id?.split(':') ?? [];
  if (prefix !== 'ck') return null;

  if (interaction.type === 3) {
    const selected = data?.values?.[0];
    if (action === 'menu') return authenticated(interaction,async ()=>menu());
    if (action === 'today') return authenticated(interaction,async userId=>
      report((await loadLedger(userId)).data,'all','day',periodValue('day'),0));
    if (action === 'period' && isKind(kind)) return {type:7,data:periodMenu(kind)};
    if (action === 'ask' && isKind(kind) && isPeriod(first)) return dateModal(kind,first);
    if (action === 'report' && isKind(kind) && isPeriod(first)) return authenticated(interaction,async userId=>
      report((await loadLedger(userId)).data,kind,first,periodValue(first),0));
    if (action === 'page' && (isKind(kind) || kind === 'all') && isPeriod(first) && second && validRange(first,second)) {
      return authenticated(interaction,async userId=>report((await loadLedger(userId)).data,kind,first,second,page(third)));
    }
    if (action === 'locations' && isKind(kind)) return authenticated(interaction,async userId=>
      locationMenu((await loadLedger(userId)).data,kind,page(first)));
    if (action === 'location' && isKind(kind) && isOptionToken(selected)) {
      return authenticated(interaction,async userId=>categoryMenu((await loadLedger(userId)).data,kind,selected,0));
    }
    if (action === 'categories' && isKind(kind) && isOptionToken(first)) {
      return authenticated(interaction,async userId=>categoryMenu((await loadLedger(userId)).data,kind,first,page(second)));
    }
    if (action === 'category' && isKind(kind) && isOptionToken(first) && isOptionToken(selected)) {
      return recordModal(kind,first,selected);
    }
  }

  if (interaction.type === 5) {
    if (action === 'range' && isKind(kind) && isPeriod(first)) {
      const value = form(interaction).get('range')?.trim() ?? '';
      return authenticated(interaction,async userId=>validRange(first,value)
        ? report((await loadLedger(userId)).data,kind,first,value,0)
        : message('ช่วงเวลาที่กรอกไม่ถูกต้อง กรุณาเปิดเมนูแล้วเลือกช่วงใหม่'));
    }
    if (action === 'save' && isKind(kind) && isOptionToken(first) && isOptionToken(second)) {
      return authenticated(interaction,userId=>record(interaction,userId,kind,first,second));
    }
  }

  return null;
}
