// Cloudflare Worker + SQLite-backed Durable Object. This is a pilot gateway, not a payment processor.
const JSON_HEADERS={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:JSON_HEADERS});
const error=(message,status=400)=>json({error:message},status);
const bytes=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('');
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,'0')).join('');
const sessionId=/^[a-f0-9]{32}$/;
const receiptId=/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i;
const now=()=>Date.now();
const publicURL=env=>{try{const u=new URL(env.PUBLIC_GATEWAY_URL);return u.protocol==='https:'&&u.pathname==='/'&&!u.username&&!u.password&&!u.search&&!u.hash?u.origin:null}catch{return null}};
const ready=env=>Boolean(publicURL(env))&&/^\d+:[\w-]+$/.test(env.BOT_TOKEN??'')&&/^[A-Za-z0-9_]{5,32}$/.test(env.BOT_USERNAME??'')&&/^[A-Za-z0-9_-]{32,256}$/.test(env.WEBHOOK_SECRET??'');
const rights={is_anonymous:false,can_manage_chat:true,can_delete_messages:false,can_manage_video_chats:false,can_restrict_members:false,can_promote_members:false,can_change_info:false,can_invite_users:false,can_post_messages:true,can_edit_messages:false,can_post_stories:false,can_edit_stories:false,can_delete_stories:false};
const admin=member=>member?.status==='creator'||(member?.status==='administrator'&&member.can_post_messages===true);
const same=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const fmtDate=x=>`${x.slice(8,10)}.${x.slice(5,7)}.${x.slice(0,4)}`;
const months=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
export function notification(e){return `${e.kind==='pay'?'✅ Ваш платёж учтён':'↩️ Отметка об оплате отменена'}\nПериод: ${months[Number(e.period.slice(5))-1]} ${e.period.slice(0,4)}\nДата: ${fmtDate(e.date)}\nКод: ${e.receipt.replaceAll('-','').slice(0,12).toUpperCase()}\nAstra AI Farms · тестовая версия`}
export function validEvent(e){return e&&['pay','reverse'].includes(e.kind)&&receiptId.test(e.receipt)&&e.id===`${e.kind}:${e.receipt}`&&/^\d{4}-(0[1-9]|1[0-2])$/.test(e.period)&&/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(e.date)}
async function telegram(env,method,body){let response;try{response=await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)})}catch{return {kind:'uncertain'}}
 let data;try{data=await response.json()}catch{return {kind:'uncertain'}}
 if(response.ok&&data.ok===true)return {kind:'sent',result:data.result};
 if(data.ok===false&&data.error_code===429)return {kind:'retry',after:now()+Math.min(3600,Math.max(5,Number(data.parameters?.retry_after)||30))*1000};
 if(data.ok===false&&[400,401,403,404].includes(data.error_code))return {kind:'blocked'};
 return {kind:'uncertain'};
}
export default {async fetch(request,env){const path=new URL(request.url).pathname;const origin=request.headers.get('Origin');const webhook=path==='/webhook';if(webhook&&!same(request.headers.get('X-Telegram-Bot-Api-Secret-Token'),env.WEBHOOK_SECRET))return error('Forbidden',403);
 if(!webhook&&origin!==env.APP_ORIGIN)return error('Forbidden',403);
 const cors={'Access-Control-Allow-Origin':env.APP_ORIGIN,'Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
 if(request.method==='OPTIONS'&&!webhook)return new Response(null,{status:204,headers:cors});
 let result;try{if(!ready(env))result=error('Сервис ещё не настроен.',503);else if(request.method!=='POST')result=error('Method not allowed',405);else if(!['/pair','/status','/confirm','/event','/disconnect','/webhook'].includes(path))result=error('Not found',404);else{const raw=await request.text();if(raw.length>32768)result=error('Request too large',413);else{const headers=new Headers({'Content-Type':'application/json','Authorization':request.headers.get('Authorization')??'','X-Rate-Key':await hash(request.headers.get('CF-Connecting-IP')??'unknown')});result=await env.GATEWAY.get(env.GATEWAY.idFromName('pilot-v1')).fetch(new Request(`https://internal${path}`,{method:'POST',headers,body:raw}))}}}catch{result=error('Сервис временно недоступен.',503)}
 if(webhook)return result;const headers=new Headers(result.headers);for(const [k,v] of Object.entries(cors))headers.set(k,v);return new Response(result.body,{status:result.status,headers});}};
export class Gateway {
 constructor(ctx,env){this.db=ctx.storage;this.env=env}
 async limit(key,max,window){return this.db.transaction(async t=>{const k=`limit:${key}`;let r=await t.get(k);if(!r||r.until<=now())r={count:0,until:now()+window};if(r.count>=max)return false;r.count++;await t.put(k,r);return true})}
 async auth(req){const m=/^Bearer ([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(req.headers.get('Authorization')??'');if(!m)return null;const s=await this.db.get(`session:${m[1]}`);return s&&same(s.secretHash,await hash(m[2]))?s:null}
 async fetch(req){const route=new URL(req.url).pathname;let body;try{body=await req.json()}catch{return error('Invalid JSON')}
 if(route==='/webhook')return this.webhook(body);
 if(route==='/pair'){
  if(!await this.limit(`ip:${req.headers.get('X-Rate-Key')}`,12,3600000))return error('Слишком много попыток. Попробуйте позже.',429);
  // Register the dedicated bot's webhook once per secret/URL configuration; no token is exposed to the browser.
  const registration=await hash(this.env.BOT_TOKEN+'|'+this.env.WEBHOOK_SECRET+'|'+publicURL(this.env)+'|'+this.env.BOT_USERNAME);
  const installed=await this.db.get('webhook-registration');
  if(installed?.hash!==registration||installed.at<now()-6*3600000){
   const me=await telegram(this.env,'getMe',{});
   if(me.kind!=='sent'||me.result.username?.toLowerCase()!==this.env.BOT_USERNAME.toLowerCase())return error('Сервис: проверьте настройки бота.',503);
   const setup=await telegram(this.env,'setWebhook',{url:publicURL(this.env)+'/webhook',secret_token:this.env.WEBHOOK_SECRET,allowed_updates:['message'],drop_pending_updates:false});
   if(setup.kind!=='sent'||setup.result!==true)return error('Сервис: не удалось подключить бота.',503);
   await this.db.put('webhook-registration',{hash:registration,at:now()});
  }
  const id=bytes(16),secret=bytes(32),expiresAt=now()+15*60*1000,s={id,secretHash:await hash(secret),status:'pending',expiresAt};await this.db.put(`session:${id}`,s);
  return json({session:id,secret,expiresAt,url:`https://t.me/${this.env.BOT_USERNAME}?start=${id}`});
 }
 const s=await this.auth(req);if(!s)return error('Подключение не найдено.',401);if(!await this.limit(`session:${s.id}`,120,60000))return error('Слишком много запросов. Попробуйте позже.',429);
 if(route==='/status')return json(this.publicStatus(s));
 if(route==='/disconnect'){await this.db.transaction(async t=>{const old=await t.get(`session:${s.id}`);await t.put(`session:${s.id}`,{...old,status:'revoked'})});return json({status:'revoked'})}
 if(route==='/confirm'){
  if(s.status==='connected')return json({...this.publicStatus(s),delivery:'sent'});
  if(s.status!=='selected'||s.expiresAt<=now())return error('Выберите канал в Telegram заново.',409);
  // The test is a real post only after explicit approval in the PWA. Same idempotent key on retries.
  const result=await this.deliver(s,'test',`✅ Astra AI Farms · тестовое подключение.\nСообщения пока предназначены только для проверки.`,'selected');
  if(result.status==='sent')await this.db.transaction(async t=>{const current=await t.get(`session:${s.id}`);if(current.status==='selected')await t.put(`session:${s.id}`,{...current,status:'connected'})});
  return json({...this.publicStatus(await this.db.get(`session:${s.id}`)),delivery:result.status,after:result.after??0});
 }
 if(route==='/event'){
  if(s.status!=='connected')return json({status:'blocked',reason:'Подключение отключено'});
  if(!validEvent(body))return error('Некорректная запись');
  // A reversal can follow a sent or uncertain payment, but never a non-existing one.
  if(body.kind==='reverse'){const prior=await this.db.get(`event:${s.id}:pay:${body.receipt}`);if(!prior||!['sent','uncertain'].includes(prior.status))return json({status:'blocked',reason:'Нет подтверждённой или неопределённой исходной отправки'})}
  return json(await this.deliver(s,body.id,notification(body),'connected',body.retryBlocked===true));
 }
 return error('Not found',404)}
 publicStatus(s){const expired=['pending','selected'].includes(s.status)&&s.expiresAt<=now();return {status:expired?'expired':s.status,title:s.title??'',expiresAt:s.expiresAt}}
 async deliver(s,id,message,required,retryBlocked=false){const key=`event:${s.id}:${id}`,fingerprint=await hash(message);const claim=await this.db.transaction(async t=>{const current=await t.get(`session:${s.id}`);if(current?.status!==required||current.channel!==s.channel)return {status:'blocked',reason:'Подключение изменилось'};const old=await t.get(key);if(old&&old.fingerprint!==fingerprint)return {status:'blocked',reason:'Код записи уже использован'};
  if(old?.status==='sending'){if(now()-old.at<45000)return {status:'retry',after:now()+5000};const stale={...old,status:'uncertain',reason:'Ответ Telegram не получен'};await t.put(key,stale);return stale}
  if(old&&(['sent','uncertain'].includes(old.status)||(old.status==='blocked'&&!retryBlocked)))return old;
  if(old?.after>now())return old;
  await t.put(key,{fingerprint,status:'sending',at:now()});return {status:'claim'};});
  if(claim.status!=='claim')return {status:claim.status,after:claim.after??0,reason:claim.reason??''};
  const result=await telegram(this.env,'sendMessage',{chat_id:s.channel,text:message});const final={fingerprint,status:result.kind,after:result.after??0,at:now(),reason:result.kind==='blocked'?'Telegram отказал в публикации':result.kind==='uncertain'?'Неизвестно, дошло ли сообщение':''};
  await this.db.put(key,final);return {status:final.status,after:final.after,reason:final.reason};
 }
 async webhook(update){const m=update?.message;if(!m||m.chat?.type!=='private'||!Number.isSafeInteger(m.from?.id)||m.from.id!==m.chat.id)return json({ok:true});const user=String(m.from.id);const start=/^\/start(?:@\w+)? ([a-f0-9]{32})$/.exec(m.text??'');
  if(start){const id=start[1];const requestId=crypto.getRandomValues(new Uint32Array(1))[0]&0x7fffffff;
   const claimed=await this.db.transaction(async t=>{const s=await t.get(`session:${id}`);if(!s||s.status!=='pending'||s.expiresAt<=now()||(s.user&&s.user!==user))return false;await t.put(`session:${id}`,{...s,user,requestId});await t.put(`user:${user}`,id);return true});
   if(claimed)await telegram(this.env,'sendMessage',{chat_id:m.chat.id,text:'Выберите свой закрытый канал для тестовых уведомлений Astra. Если канала нет, создайте его в Telegram и вернитесь к этой кнопке.',reply_markup:{keyboard:[[{text:'Выбрать канал',request_chat:{request_id:requestId,chat_is_channel:true,chat_is_created:true,chat_has_username:false,user_administrator_rights:{...rights,can_promote_members:true},bot_administrator_rights:rights,request_title:true}}]],resize_keyboard:true,one_time_keyboard:true}});
   return json({ok:true});
  }
  if(m.chat_shared){const id=await this.db.get(`user:${user}`);if(!sessionId.test(id??''))return json({ok:true});const s=await this.db.get(`session:${id}`);if(!s||s.user!==user||s.status!=='pending'||s.expiresAt<=now()||m.chat_shared.request_id!==s.requestId||!Number.isSafeInteger(m.chat_shared.chat_id))return json({ok:true});const channel=m.chat_shared.chat_id;
   const me=await telegram(this.env,'getMe',{});const chat=await telegram(this.env,'getChat',{chat_id:channel});const owner=await telegram(this.env,'getChatMember',{chat_id:channel,user_id:m.from.id});const bot=me.kind==='sent'?await telegram(this.env,'getChatMember',{chat_id:channel,user_id:me.result.id}):null;
   if(chat.kind!=='sent'||chat.result.type!=='channel'||chat.result.username||chat.result.active_usernames?.length||owner.kind!=='sent'||owner.result.status!=='creator'||bot?.kind!=='sent'||!admin(bot.result)){await telegram(this.env,'sendMessage',{chat_id:m.chat.id,text:'Не удалось проверить закрытый канал и права публикации. Вернитесь в приложение и начните подключение заново.'});return json({ok:true})}
   const selected=await this.db.transaction(async t=>{const latest=await t.get(`session:${id}`);if(latest?.status!=='pending'||latest.user!==user||latest.requestId!==s.requestId||latest.expiresAt<=now())return false;await t.put(`session:${id}`,{...latest,channel,title:String(chat.result.title??'Канал').slice(0,250),status:'selected'});return true});
   if(selected)await telegram(this.env,'sendMessage',{chat_id:m.chat.id,text:'Канал выбран. Вернитесь в Astra AI Farms и подтвердите пробное сообщение.',reply_markup:{remove_keyboard:true}});
  }
  return json({ok:true});
 }
}
