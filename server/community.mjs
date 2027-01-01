import {calendarFeed} from './match-calendar.mjs';
import {initializeAdvent,adventClosed,adventResults,adventQuestion,answerAdvent,ensureAdventNickname,adventParticipantAdmin} from './advent.mjs';
import {journeyView,badgeProgress} from '../cloudflare/journey.mjs';
import {swedishDay} from '../cloudflare/availability.mjs';
export const ADVENT_YEAR=2026;
export function unlockedAdventDay(now=Date.now(),year=ADVENT_YEAR){const day=swedishDay(now);return day<`${year}-12-01`?0:day>=`${year}-12-24`?24:Number(day.slice(-2));}
export function initializeCommunity(db){initializeAdvent(db);db.exec(`CREATE TABLE IF NOT EXISTS advent_openings(user_id INTEGER NOT NULL,year INTEGER NOT NULL,day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 24),opened_at TEXT NOT NULL,PRIMARY KEY(user_id,year,day));CREATE TABLE IF NOT EXISTS spectator_halls(user_id INTEGER NOT NULL,hall_key TEXT NOT NULL,visited_at TEXT NOT NULL,PRIMARY KEY(user_id,hall_key));`);}
export function spectatorJourney(db,user){const data=journeyView(db,user),keys=new Set(db.prepare('SELECT hall_key FROM spectator_halls WHERE user_id=?').all(user.id).map(x=>x.hall_key));const halls=data.halls.map(h=>({...h,selected:keys.has(h.key)}));return {halls,municipalities:data.municipalities,groups:Object.fromEntries(['active','legends'].map(scope=>{const list=halls.filter(h=>h.scope===scope);return [scope,{halls:list,progress:badgeProgress(list.filter(h=>h.selected).length,list.length)}];}))};}
export function communityAction({db,path,method,body,req,requireMembership,json,fail,url,now=Date.now(),adventBank={}}){
 if(!['/api/advent','/api/advent/open','/api/advent/answer','/api/advent/participants','/api/hall-visits','/api/today-matches'].includes(path))return false;
 const send=(status,data)=>{json(status,data);return true;};const u=requireMembership(req);
 if(path==='/api/advent/participants'&&method==='GET'){if(!u.roles?.includes('ADMIN'))fail(403,'Endast admin kan se vilka medlemmar som hör till smeknamnen.');return send(200,adventParticipantAdmin(db,u,now,adventBank));}
 if(path==='/api/advent'&&method==='GET'){const opened=db.prepare('SELECT day,opened_at FROM advent_openings WHERE user_id=? AND year=? ORDER BY day').all(u.id,ADVENT_YEAR);return send(200,{year:ADVENT_YEAR,archived:adventClosed(now),today:swedishDay(now),unlocked:unlockedAdventDay(now),opened,...adventResults(db,u,now,adventBank)});}
 if(path==='/api/advent/open'&&method==='POST'){const day=Number(body.day);if(!Number.isInteger(day)||day<1||day>24)fail(400,'Välj en lucka mellan 1 och 24.');if(day>unlockedAdventDay(now))fail(403,'Luckan kan öppnas först på sitt datum, klockan 00.00 svensk tid.');if(adventClosed(now))return send(200,adventQuestion(db,u,day,now,adventBank));db.prepare('INSERT OR IGNORE INTO advent_openings VALUES(?,?,?,?)').run(u.id,ADVENT_YEAR,day,new Date(now).toISOString());ensureAdventNickname(db,u.id);return send(200,adventQuestion(db,u,day,now,adventBank));}
 if(path==='/api/advent/answer'&&method==='POST')return send(200,answerAdvent({db,user:u,body,now,fail,questions:adventBank}));
 if(path==='/api/hall-visits'&&method==='POST'){const data=spectatorJourney(db,u);if(!data.halls.some(h=>h.key===body.key))fail(400,'Hallen finns inte i VDK:s granskade hallista.');if(typeof body.selected!=='boolean')fail(400,'Välj besökt eller inte besökt.');if(body.selected)db.prepare('INSERT OR IGNORE INTO spectator_halls VALUES(?,?,?)').run(u.id,body.key,new Date(now).toISOString());else db.prepare('DELETE FROM spectator_halls WHERE user_id=? AND hall_key=?').run(u.id,body.key);return send(200,spectatorJourney(db,u));}
 if(path==='/api/hall-visits'&&method==='GET')return send(200,spectatorJourney(db,u));
 if(path==='/api/today-matches'&&method==='GET'){try{return send(200,calendarFeed(db,url.searchParams,now));}catch(e){if(e.message.startsWith('Välj '))fail(400,e.message);throw e;}}
 fail(405,'Metoden stöds inte.');
}
