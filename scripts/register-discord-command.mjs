const {DISCORD_APPLICATION_ID:appId, DISCORD_BOT_TOKEN:token} = process.env;

if (!appId || !/^\d{17,20}$/.test(appId) || !token) {
  console.error('Set DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN before registering.');
  process.exitCode = 1;
} else {
  const command = {
    type:1,
    name:'coin',
    description:'เปิดเมนูรายรับรายจ่าย CoinKeeper',
    integration_types:[1],
    contexts:[0,1,2],
    options:[
      {type:1,name:'menu',description:'เปิดเมนูดูหรือบันทึกรายการ'},
      {type:1,name:'link',description:'เชื่อมบัญชี CoinKeeper ด้วยรหัสจากเว็บ',options:[
        {type:3,name:'code',description:'รหัสเชื่อมบัญชีจาก CoinKeeper',required:true,min_length:24,max_length:24},
      ]},
    ],
  };
  try {
    const result = await fetch(`https://discord.com/api/v10/applications/${appId}/commands`, {
      method:'POST',
      headers:{Authorization:`Bot ${token}`,'Content-Type':'application/json'},
      body:JSON.stringify(command),
    });
    if (result.ok) console.log('Registered /coin menu and /coin link.');
    else {
      console.error(`Discord command registration failed (HTTP ${result.status}).`);
      if (result.status === 400) console.error((await result.json()).message);
      process.exitCode = 1;
    }
  } catch {
    console.error('Could not reach Discord.');
    process.exitCode = 1;
  }
}
