import {TELEGRAM_GATEWAY} from './telegram-config.js';
export const enabled=Boolean(TELEGRAM_GATEWAY);
const tokenPattern=/^[a-f0-9]{64}$/;
const sessionPattern=/^[a-f0-9]{32}$/;
const receiptPattern=/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i;
export function safeBotLink(raw,session){try{const u=new URL(raw);return u.origin==='https://t.me'&&!u.username&&!u.password&&!u.hash&&/^\/[A-Za-z0-9_]{5,32}$/.test(u.pathname)&&u.search===`?start=${session}`?u.href:null}catch{return null}}
export function validateTelegram(t){
 if(t===undefined||t===null)return;
 if(!t||!sessionPattern.test(t.session)||!tokenPattern.test(t.secret)||!['pending','connected','revoked'].includes(t.status)||!safeBotLink(t.botUrl,t.session)||typeof t.title!=='string'||t.title.length>250||typeof t.paused!=='boolean'||!Number.isFinite(t.expiresAt)||!Array.isArray(t.events)||t.events.length>200000)throw Error('Некорректные данные Telegram.');
 const ids=new Set();for(const e of t.events){if(!e||!receiptPattern.test(e.receipt)||!['pay','reverse'].includes(e.kind)||e.id!==`${e.kind}:${e.receipt}`||ids.has(e.id)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(e.period)||!/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(e.date)||!['queued','sent','uncertain','blocked','skipped','reviewed'].includes(e.status)||(e.retryBlocked!==undefined&&typeof e.retryBlocked!=='boolean')||typeof e.reason!=='string'||e.reason.length>150||!Number.isFinite(e.after))throw Error('Некорректная очередь Telegram.');ids.add(e.id)}
}
export function enqueue(s,kind,period,receipt,date){const t=s.telegram;if(!t||t.status!=='connected'||!receiptPattern.test(receipt))return false;
 // Only retract receipts that this connection queued; never notify about imported or pre-link payments.
 if(kind==='reverse'&&!t.events.some(e=>e.kind==='pay'&&e.receipt===receipt&&e.status!=='skipped'))return false;
 const id=`${kind}:${receipt}`;if(t.events.some(e=>e.id===id))return false;
 // Never block a local payment because the optional delivery queue is full.
 if(t.events.length>=200000){t.paused=true;return false}
 t.events.push({id,kind,receipt,period,date,status:'queued',reason:'',after:0});return true;
}
export function queueCounts(t){return {pending:t?.events.filter(e=>e.status==='queued').length??0,attention:t?.events.filter(e=>['uncertain','blocked'].includes(e.status)).length??0}}
export function nextEvent(t,now=Date.now()){if(!t||t.status!=='connected'||t.paused)return null;const e=t.events.find(e=>e.status==='queued'||e.status==='blocked');return e?.status==='queued'&&e.after<=now?e:null}
export function backupData(s){const copy=structuredClone(s);delete copy.telegram;return copy}
export function restoredData(data,current){const copy=backupData(data);if(current.telegram){copy.telegram=structuredClone(current.telegram);copy.telegram.paused=true}return copy}
export async function api(route,body={},connection=null){if(!enabled)throw Error('Сервис Telegram ещё не запущен.');let response;try{response=await fetch(`${TELEGRAM_GATEWAY.replace(/\/$/,'')}/${route}`,{method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json',...(connection?{Authorization:`Bearer ${connection.session}.${connection.secret}`}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)})}catch{throw Error('Сервис недоступен. Местные записи сохранены. Попробуйте позже.')}
 let value;try{value=await response.json()}catch{throw Error('Сервис временно недоступен.')}if(!response.ok)throw Error(value.error||'Запрос не выполнен.');return value;
}
