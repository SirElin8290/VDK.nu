import {canReadVdkHistory,vdkHistory} from './vdk-history.mjs';
import {initializeCupTest,cupTestAction} from './cup-test.mjs';
import {privateAdventBank} from '../server/advent.mjs';
import {initializeCommunity,communityAction} from '../server/community.mjs';
import {journeyAction} from '../cloudflare/journey.mjs';
import {initializeBoardroom,boardroomAction} from '../cloudflare/boardroom.mjs';
import {initializeMeetings,meetingsAction} from '../cloudflare/meetings.mjs';
import {initializeMemberTools,memberToolsAction} from './member-tools.mjs';
import {canGrantAdmin,reactivateMembership,grantAdmin,rejectMembership} from './admin-actions.mjs';
import {startStatsScheduler} from './stats-scheduler.mjs';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname, sep } from 'node:path';
import { openStore, digest, hashPassword, verifyPassword, newToken, transaction, getRoles, publicUser, hasMembership, audit, statistics, importMatch } from './store.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new HttpError(status,message);};
function text(v,min,max){if(typeof v!=='string'||v.trim().length<min||v.length>max)fail(400,'Kontrollera att alla fält är korrekt ifyllda.');return v.trim();}
function email(v){v=text(v,3,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))fail(400,'Ange en giltig e-postadress.');return v;}
function password(v){if(typeof v!=='string'||v.length<12||v.length>256)fail(400,'Lösenordet måste ha 12–256 tecken.');return v;}
function httpsUrl(v,optional=false){if(optional&&!v)return '';try{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)throw Error();return u.href;}catch{fail(400,'Ange en giltig https-länk.');}}
async function readBody(req,limit=32768){let size=0;const chunks=[];for await(const chunk of req){size+=chunk.length;if(size>limit)fail(413,'För mycket data.');chunks.push(chunk);}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}');}catch{fail(400,'Ogiltigt formulär.');}}
const defaultMailer=async({to,subject,html})=>{if(!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)fail(503,'E-posttjänsten är inte konfigurerad.');const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.EMAIL_FROM,to:[to],subject,html})});if(!response.ok)fail(502,'E-post kunde inte skickas. Försök igen.');};
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function createApp(options={}){
  const db=options.db||openStore(process.env.DB_PATH||resolve(root,'data/vdk.sqlite'));
  initializeCupTest(db);initializeMemberTools(db);initializeCommunity(db);initializeMeetings(db);initializeBoardroom(db);
  const season=options.season||process.env.SEASON||'2026/27';
  const origin=options.origin||process.env.PUBLIC_ORIGIN||'http://localhost:3000';
  const swishNumber=options.swishNumber||process.env.SWISH_NUMBER||'';
  const mailer=options.mailer||defaultMailer;
  const mailReady=!!options.mailer||!!(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM);
  const secure=new URL(origin).protocol==='https:';
  const allowed=new Set([origin,...(process.env.ALLOWED_ORIGINS||'').split(',').filter(Boolean)]);
  const limits=new Map();
  const ownerAdminEmail=options.ownerAdminEmail||process.env.OWNER_ADMIN_EMAIL;
  const dummyHash=hashPassword(newToken());
  function rate(req,key,max){const id=key+':'+req.socket.remoteAddress;const now=Date.now();let bucket=limits.get(id);if(!bucket||bucket.until<now){bucket={count:0,until:now+15*60*1000};limits.set(id,bucket);}if(++bucket.count>max)fail(429,'För många försök. Vänta 15 minuter innan du försöker igen.');if(limits.size>10000)for(const [k,v]of limits)if(v.until<now)limits.delete(k);}
  function auth(req,role){const match=(req.headers.cookie||'').match(/(?:^|;\s*)vdk_session=([A-Za-z0-9_-]+)/);if(!match)fail(401,'Logga in för att fortsätta.');const session=db.prepare('SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?').get(digest(match[1]),Date.now());if(!session)fail(401,'Din inloggning har gått ut. Logga in igen.');const user=publicUser(db,session.user_id,season);if(!hasMembership(db,user.id,season))fail(403,'Ett aktivt medlemskap för säsongen krävs.');if(role&&!user.roles.includes(role))fail(403,'Du har inte behörighet till den här funktionen.');return user;}
  function coachingList(where,params){return db.prepare(`SELECT c.*,m.home,m.away,m.season,u.name AS coach_name FROM coachings c JOIN matches m ON m.id=c.match_id JOIN users u ON u.id=c.coach_id WHERE ${where} ORDER BY c.id DESC`).all(...params).map(c=>({...c,clips:db.prepare('SELECT * FROM clips WHERE coaching_id=? ORDER BY start_seconds,id').all(c.id)}));}
  function requireCoach(req,id){const user=auth(req,'VIDEO_COACH');const c=db.prepare('SELECT * FROM coachings WHERE id=? AND coach_id=?').get(id,user.id);if(!c)fail(404,'Uppdraget finns inte.');if(c.status!=='draft')fail(409,'Publicerade coachningar kan inte ändras.');return {user,c};}
  async function activation(member,admin){if(!mailReady)fail(503,'E-post måste konfigureras innan ett medlemskap kan aktiveras.');const token=newToken();db.prepare("INSERT INTO tokens(token_hash,user_id,membership_id,kind,expires_at) VALUES (?,?,?,'activation',?)").run(digest(token),member.user_id,member.id,Date.now()+48*60*60*1000);const link=`${origin}/#/aktivera?token=${token}`;try{await mailer({to:member.email,subject:'Aktivera ditt medlemskonto hos VDK',html:`<p>Välkommen till VDK. Ditt medlemskap för ${escapeHtml(season)} är godkänt.</p><p><a href="${escapeHtml(link)}">Välj ditt lösenord och aktivera Mina sidor</a></p><p>Länken gäller i 48 timmar.</p>`});}catch(e){db.prepare('DELETE FROM tokens WHERE token_hash=?').run(digest(token));throw e;}transaction(db,()=>{db.prepare("UPDATE memberships SET status='approved',approved_at=? WHERE id=? AND status!='active'").run(new Date().toISOString(),member.id);audit(db,admin.id,'membership_approved',member.id);});}
  const server=createServer(async(req,res)=>{
    const requestOrigin=req.headers.origin;
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
    if(secure)res.setHeader('Strict-Transport-Security','max-age=31536000');
    const json=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
    try{
      const url=new URL(req.url,origin);const path=url.pathname;const method=req.method;
      if(path.startsWith('/api/')){
        if(requestOrigin){if(!allowed.has(requestOrigin))fail(403,'Webbplatsens ursprung är inte tillåtet.');res.setHeader('Access-Control-Allow-Origin',requestOrigin);res.setHeader('Access-Control-Allow-Credentials','true');res.setHeader('Vary','Origin');}
        if(method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-Cup-Token'});return res.end();}
        if(!['GET','POST'].includes(method))fail(405,'Metoden stöds inte.');
        if(method==='POST'){
          if(!requestOrigin||!allowed.has(requestOrigin))fail(403,'Begäran måste komma från VDK:s webbplats.');
          if(!(req.headers['content-type']||'').startsWith('application/json'))fail(415,'JSON krävs.');
        }
        const body=method==='POST'?await readBody(req,path==='/api/profile/photo'?2800000:(path==='/api/boardroom/documents'||/^\/api\/meetings\/[0-9a-f-]{36}\/documents$/.test(path))?7500000:32768):{};
        if(await cupTestAction({db,path,method,body,req,env:options.env||process.env,json:(status,data)=>{json(status,data);return true;},fail,rate,auth,now:options.now?.()??Date.now()}))return;
        if(communityAction({db,path,method,body,req,requireMembership:auth,json,fail,url,now:options.now?.()??Date.now(),adventBank:privateAdventBank(options.env||process.env)}))return;
        if(await journeyAction({db,path,req,auth,json,fail,body}))return;
        if(await boardroomAction({db,path,method,body,req,requireMembership:auth,fail,json,res}))return;
        if(await meetingsAction({db,path,method,body,req,res,requireMembership:auth,fail,json,url,env:options.env||process.env,rate}))return;
        if(memberToolsAction({db,path,method,body,req,auth,requireMembership:auth,season,fail,res,json,url}))return;
        if(path==='/api/rules/access'&&method==='GET'){const u=auth(req);if(!u.roles.includes('ADMIN')&&!db.prepare("SELECT 1 FROM memberships WHERE user_id=? AND season=? AND category IN ('active','club','support') AND status='active' AND paid=1").get(u.id,season))fail(403,'Fullversionen kräver ett godkänt aktivt medlemskap, stödmedlemskap eller föreningsmedlemskap.');return json(200,{ok:true});}
        if(path==='/api/health'&&method==='GET')return json(200,{ok:true});
        if(path==='/api/settings'&&method==='GET')return json(200,{season,fee:100,applicationsOpen:!!swishNumber&&mailReady});
        if(path==='/api/applications'&&method==='POST'){
          rate(req,'application',10);if(!swishNumber||!mailReady)fail(503,'Medlemsansökan har inte öppnat ännu. Kontakta VDK.');
          const name=text(body.name,2,120),mail=email(body.email);if(body.consent!==true||body.season!==season)fail(400,'Bekräfta medlemskapet för aktuell säsong.');
          const category=body.category||'active';if(!['active','support','club','business'].includes(category))fail(400,'Välj en giltig medlemskategori.');
          const organization=['club','business'].includes(category)?text(body.organization,2,160):'';
          const amount=category==='club'?1500:category==='business'?Number(body.amount):100;
          if(!Number.isSafeInteger(amount)||amount<(category==='business'?1000:100)||amount>10000000)fail(400,'Företagsstödet ska vara ett helt belopp på minst 1 000 kr.');
          const initialPassword=category!=='business'&&body.password?hashPassword(password(body.password)):null;
          const reference='VDK-'+newToken().slice(0,8).toUpperCase();
          transaction(db,()=>{const existing=db.prepare('SELECT id FROM users WHERE email=?').get(mail);const userId=existing?.id||Number(db.prepare('INSERT INTO users(name,email,password_hash) VALUES (?,?,?)').run(name,mail,initialPassword).lastInsertRowid);if(db.prepare('SELECT 1 FROM memberships WHERE user_id=? AND season=?').get(userId,season))fail(409,'Det finns redan en ansökan eller ett medlemskap för den här säsongen. Kontakta VDK.');db.prepare('INSERT INTO memberships(user_id,season,payment_reference,consented_at,category,amount,organization) VALUES (?,?,?,?,?,?,?)').run(userId,season,reference,new Date().toISOString(),category,amount,organization);});
          return json(201,{paymentReference:reference,swishNumber,fee:amount,category,season});
        }
        if(path==='/api/auth/activate'&&method==='POST'){
          rate(req,'activate',20);const token=text(body.token,20,100),pass=password(body.password);const row=db.prepare("SELECT * FROM tokens WHERE token_hash=? AND kind='activation' AND expires_at>?").get(digest(token),Date.now());if(!row)fail(400,'Länken är ogiltig eller har gått ut. Be VDK om en ny aktiveringslänk.');
          const membership=db.prepare("SELECT * FROM memberships WHERE id=? AND status='approved' AND paid=1").get(row.membership_id);if(!membership)fail(400,'Medlemskapet är inte godkänt.');
          transaction(db,()=>{db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(pass),row.user_id);db.prepare("UPDATE memberships SET status='active' WHERE id=?").run(row.membership_id);db.prepare("INSERT OR IGNORE INTO roles VALUES (?,'MEMBER')").run(row.user_id);db.prepare('DELETE FROM tokens WHERE user_id=?').run(row.user_id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.user_id);});return json(200,{ok:true});
        }
        if(path==='/api/auth/login'&&method==='POST'){
          rate(req,'login',20);const mail=email(body.email);if(typeof body.password!=='string'||!body.password.length||body.password.length>256)fail(400,'Ange ditt lösenord.');const pass=body.password;const row=db.prepare('SELECT * FROM users WHERE email=?').get(mail);const valid=verifyPassword(pass,row?.password_hash||dummyHash);if(!row||!valid)fail(401,'Fel e-postadress eller lösenord.');if(!hasMembership(db,row.id,season))fail(403,'Ett godkänt och betalt medlemskap för aktuell säsong krävs.');
          const token=newToken();db.prepare('DELETE FROM sessions WHERE expires_at<?').run(Date.now());db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(token),row.id,Date.now()+8*60*60*1000);res.setHeader('Set-Cookie',[`vdk_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=28800${secure?'; Secure':''}`,`vdk_session=; HttpOnly; Path=/api; SameSite=Lax; Max-Age=0${secure?'; Secure':''}`]);return json(200,{user:publicUser(db,row.id,season)});
        }
        if(path==='/api/auth/logout'&&method==='POST'){const match=(req.headers.cookie||'').match(/(?:^|;\s*)vdk_session=([A-Za-z0-9_-]+)/);if(match)db.prepare('DELETE FROM sessions WHERE token_hash=?').run(digest(match[1]));res.setHeader('Set-Cookie',[`vdk_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure?'; Secure':''}`,`vdk_session=; HttpOnly; Path=/api; SameSite=Lax; Max-Age=0${secure?'; Secure':''}`]);return json(200,{ok:true});}
        if(path==='/api/auth/request-reset'&&method==='POST'){
          rate(req,'reset',10);const mail=email(body.email);if(!mailReady)fail(503,'E-posttjänsten är inte ansluten ännu.');const row=db.prepare('SELECT id,password_hash FROM users WHERE email=?').get(mail);if(row?.password_hash){const token=newToken();db.prepare("INSERT INTO tokens(token_hash,user_id,kind,expires_at) VALUES (?,?,'reset',?)").run(digest(token),row.id,Date.now()+60*60*1000);try{await mailer({to:mail,subject:'Återställ ditt VDK-lösenord',html:`<p><a href="${escapeHtml(origin)}/#/nytt-losenord?token=${token}">Välj ett nytt lösenord</a></p><p>Länken gäller i en timme. Har du inte bett om den kan du bortse från meddelandet.</p>`});}catch(e){db.prepare('DELETE FROM tokens WHERE token_hash=?').run(digest(token));throw e;}}return json(200,{ok:true});
        }
        if(path==='/api/auth/reset'&&method==='POST'){rate(req,'reset-token',20);const token=text(body.token,20,100),pass=password(body.password);const row=db.prepare("SELECT * FROM tokens WHERE token_hash=? AND kind='reset' AND expires_at>?").get(digest(token),Date.now());if(!row)fail(400,'Återställningslänken är ogiltig eller har gått ut.');transaction(db,()=>{db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(pass),row.user_id);db.prepare('DELETE FROM tokens WHERE user_id=?').run(row.user_id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.user_id);});return json(200,{ok:true});}
        if(path==='/api/profile/photo'&&method==='POST'){
          const u=auth(req);rate(req,'profile-photo',10);
          if(body.remove===true){db.prepare('DELETE FROM profile_photos WHERE user_id=?').run(u.id);return json(200,{ok:true});}
          if(!['image/png','image/jpeg'].includes(body.mime)||typeof body.data!=='string'||!body.data.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.data))fail(400,'Välj en PNG- eller JPEG-bild.');
          const bytes=Buffer.from(body.data,'base64');if(bytes.length>2*1024*1024)fail(413,'Bilden får vara högst 2 MB.');
          const png=bytes.length>45&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString('ascii',12,16)==='IHDR'&&bytes.toString('ascii',bytes.length-8,bytes.length-4)==='IEND';
          const jpeg=bytes.length>20&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217;
          if(!(body.mime==='image/png'?png:jpeg))fail(400,'Filen är inte en giltig PNG- eller JPEG-bild.');
          db.prepare('INSERT INTO profile_photos VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET mime=excluded.mime,data=excluded.data,updated_at=excluded.updated_at').run(u.id,body.mime,bytes,new Date().toISOString());return json(200,{ok:true});
        }
        if(path==='/api/profile/photo'&&method==='GET'){const u=auth(req);const photo=db.prepare('SELECT mime,data FROM profile_photos WHERE user_id=?').get(u.id);if(!photo)fail(404,'Ingen profilbild uppladdad.');res.writeHead(200,{'Content-Type':photo.mime,'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'"});return res.end(Buffer.from(photo.data));}
        if(path==='/api/me'&&method==='GET'){const user=auth(req);return json(200,{user:{...user,canReadVdkHistory:canReadVdkHistory(db,user,ownerAdminEmail)}});}
        if(path==='/api/admin/vdk-history'&&method==='GET'){
          const user=auth(req,'ADMIN');
          if(!canReadVdkHistory(db,user,ownerAdminEmail))fail(403,'Tidslinjen och arkivet är privata.');
          res.setHeader('Cache-Control','private, no-store');
          return json(200,vdkHistory());
        }
        if(path==='/api/membership'&&method==='GET'){const u=auth(req);return json(200,{memberships:db.prepare('SELECT season,status,paid,category,amount,organization FROM memberships WHERE user_id=? ORDER BY season DESC').all(u.id),coachApplication:db.prepare('SELECT status FROM coach_applications WHERE user_id=?').get(u.id)||null});}
        if(path==='/api/dashboard'&&method==='GET'){const u=auth(req);return json(200,{counts:{matches:db.prepare('SELECT count(*) AS n FROM match_members WHERE user_id=?').get(u.id).n,coachings:db.prepare("SELECT count(*) AS n FROM coachings WHERE member_id=? AND status='published'").get(u.id).n},notifications:db.prepare('SELECT message,created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 30').all(u.id)});}
        if(path==='/api/matches'&&method==='GET'){const u=auth(req);return json(200,{matches:db.prepare('SELECT m.*,mm.colleague,(SELECT count(*) FROM penalties p WHERE p.match_id=m.id) AS penalty_count FROM matches m JOIN match_members mm ON mm.match_id=m.id WHERE mm.user_id=? AND m.excluded=0 ORDER BY m.starts_at DESC').all(u.id)});}
        if(path==='/api/statistics'&&method==='GET'){const u=auth(req);const selected=url.searchParams.get('season')||season;return json(200,{lastUpdate:db.prepare('SELECT finished_at,status FROM sync_runs WHERE finished_at IS NOT NULL ORDER BY id DESC LIMIT 1').get()||null,...statistics(db,{season:selected,userId:u.id,colleague:url.searchParams.get('colleague')||'',team:url.searchParams.get('team')||'',against:url.searchParams.get('against')==='true',competition:url.searchParams.get('competition')||''}),seasons:db.prepare('SELECT DISTINCT m.season FROM matches m JOIN match_members mm ON mm.match_id=m.id WHERE mm.user_id=? AND m.excluded=0 ORDER BY m.season DESC').all(u.id).map(x=>x.season),colleagues:db.prepare("SELECT DISTINCT mm.colleague FROM match_members mm JOIN matches m ON m.id=mm.match_id WHERE mm.user_id=? AND (m.season=? OR ?='all') AND mm.colleague!='' ORDER BY mm.colleague").all(u.id,selected,selected).map(x=>x.colleague)});}
        if(path==='/api/coachings'&&method==='GET'){const u=auth(req);return json(200,{coachings:coachingList("c.member_id=? AND c.status='published'",[u.id])});}
        if(path==='/api/coach-applications'&&method==='POST'){const u=auth(req);const motivation=text(body.motivation,10,3000);if(getRoles(db,u.id).includes('VIDEO_COACH'))fail(409,'Du är redan videocoach.');if(db.prepare('SELECT 1 FROM coach_applications WHERE user_id=?').get(u.id))fail(409,'Du har redan skickat en ansökan.');db.prepare('INSERT INTO coach_applications(user_id,motivation) VALUES (?,?)').run(u.id,motivation);return json(201,{ok:true});}
        if(path==='/api/coach/work'&&method==='GET'){const u=auth(req,'VIDEO_COACH');return json(200,{coachings:coachingList('c.coach_id=?',[u.id])});}
        let match;
        if((match=path.match(/^\/api\/coach\/work\/(\d+)\/clips$/))&&method==='POST'){const {u,c}=(()=>{const r=requireCoach(req,Number(match[1]));return {u:r.user,c:r.c};})();const start=body.startSeconds,end=body.endSeconds;if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>86400)fail(400,'Sluttiden måste vara efter starttiden.');db.prepare('INSERT INTO clips(coaching_id,start_seconds,end_seconds,category,comment,audio_url) VALUES (?,?,?,?,?,?)').run(c.id,start,end,text(body.category,2,100),text(body.comment,2,5000),httpsUrl(body.audioUrl,true));audit(db,u.id,'clip_created',c.id);return json(201,{ok:true});}
        if((match=path.match(/^\/api\/coach\/work\/(\d+)\/publish$/))&&method==='POST'){const {user:u,c}=requireCoach(req,Number(match[1]));if(!db.prepare('SELECT 1 FROM clips WHERE coaching_id=?').get(c.id))fail(400,'Lägg till minst en situation före publicering.');transaction(db,()=>{db.prepare("UPDATE coachings SET status='published',published_at=? WHERE id=?").run(new Date().toISOString(),c.id);const count=db.prepare('SELECT count(*) AS n FROM clips WHERE coaching_id=?').get(c.id).n;db.prepare('INSERT INTO notifications(user_id,message) VALUES (?,?)').run(c.member_id,`Ny videocoachning: ${count} situationer har kommenterats från din match.`);audit(db,u.id,'coaching_published',c.id);});return json(200,{ok:true});}
        if(path.startsWith('/api/admin/')){
          const admin=auth(req,'ADMIN');
          if(path==='/api/admin/members'&&method==='GET')return json(200,{canGrantAdmin:canGrantAdmin(admin,ownerAdminEmail),applications:db.prepare('SELECT m.*,u.name,u.email FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.season=? ORDER BY m.id DESC').all(season),members:db.prepare('SELECT id,name,email FROM users ORDER BY name').all().map(u=>({...u,roles:getRoles(db,u.id)}))});
          if((match=path.match(/^\/api\/admin\/applications\/(\d+)\/payment$/))&&method==='POST'){const m=db.prepare("SELECT * FROM memberships WHERE id=? AND season=? AND status='pending'").get(Number(match[1]),season);if(!m)fail(404,'Ansökan hittades inte.');db.prepare('UPDATE memberships SET paid=1,paid_at=?,paid_by=? WHERE id=?').run(new Date().toISOString(),admin.id,m.id);audit(db,admin.id,'payment_verified',m.id);return json(200,{ok:true});}
          if((match=path.match(/^\/api\/admin\/applications\/(\d+)\/approve$/))&&method==='POST'){const member=db.prepare("SELECT m.*,u.email FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.id=? AND m.season=? AND m.status IN ('pending','approved')").get(Number(match[1]),season);if(!member)fail(404,'Ansökan hittades inte.');if(!member.paid)fail(409,'Verifiera betalningen före godkännande.');if(member.category==='business'){transaction(db,()=>{db.prepare("UPDATE memberships SET status='active',approved_at=? WHERE id=?").run(new Date().toISOString(),member.id);audit(db,admin.id,'business_gift_confirmed',member.id);});return json(200,{ok:true,donation:true});}await activation(member,admin);return json(200,{ok:true});}
          if((match=path.match(/^\/api\/admin\/applications\/(\d+)\/reject$/))&&method==='POST'){rejectMembership(db,Number(match[1]),season,admin,fail,transaction,audit);return json(200,{ok:true});}
          if((match=path.match(/^\/api\/admin\/applications\/(\d+)\/close$/))&&method==='POST'){const membership=db.prepare('SELECT * FROM memberships WHERE id=? AND season=?').get(Number(match[1]),season);if(!membership)fail(404,'Medlemskapet hittades inte.');if(membership.user_id===admin.id)fail(400,'Du kan inte avsluta ditt eget administratörsmedlemskap.');transaction(db,()=>{db.prepare("UPDATE memberships SET status='expired' WHERE id=?").run(membership.id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(membership.user_id);db.prepare('DELETE FROM tokens WHERE membership_id=?').run(membership.id);audit(db,admin.id,'membership_closed',membership.id);});return json(200,{ok:true});}
          if(path==='/api/admin/coach-applications'&&method==='GET')return json(200,{applications:db.prepare('SELECT c.*,u.name FROM coach_applications c JOIN users u ON u.id=c.user_id ORDER BY c.id DESC').all()});
          if((match=path.match(/^\/api\/admin\/coach-applications\/(\d+)$/))&&method==='POST'){if(!['approved','rejected'].includes(body.status))fail(400,'Ogiltigt beslut.');const row=db.prepare("SELECT * FROM coach_applications WHERE id=? AND status='pending'").get(Number(match[1]));if(!row)fail(404,'Ansökan hittades inte.');if(body.status==='approved'&&!hasMembership(db,row.user_id,season))fail(409,'Coachen måste vara aktiv domare.');transaction(db,()=>{db.prepare('UPDATE coach_applications SET status=? WHERE id=?').run(body.status,row.id);if(body.status==='approved')db.prepare("INSERT OR IGNORE INTO roles VALUES (?,'VIDEO_COACH')").run(row.user_id);audit(db,admin.id,'coach_application_'+body.status,row.id);});return json(200,{ok:true});}
          if((match=path.match(/^\/api\/admin\/applications\/(\d+)\/reactivate$/))&&method==='POST'){reactivateMembership(db,Number(match[1]),season,admin,fail,transaction,audit);return json(200,{ok:true});}
          if((match=path.match(/^\/api\/admin\/members\/(\d+)\/grant-admin$/))&&method==='POST'){grantAdmin(db,Number(match[1]),admin,ownerAdminEmail,season,fail,transaction,audit);return json(200,{ok:true});}
          if((match=path.match(/^\/api\/admin\/members\/(\d+)\/role$/))&&method==='POST'){const id=Number(match[1]);if(!['MEMBER','VIDEO_COACH'].includes(body.role))fail(400,'Administratörsroller hanteras i serverns kontoarbete.');if(id===admin.id)fail(400,'Ändra inte din egen behörighet här.');if(!hasMembership(db,id,season))fail(409,'Ett aktivt medlemskap krävs.');if(body.role==='VIDEO_COACH')db.prepare("INSERT OR IGNORE INTO roles VALUES (?,'VIDEO_COACH')").run(id);else db.prepare("DELETE FROM roles WHERE user_id=? AND role='VIDEO_COACH'").run(id);audit(db,admin.id,'role_'+body.role,id);return json(200,{ok:true});}
          if(path==='/api/admin/coaching-options'&&method==='GET')return json(200,{matches:db.prepare("SELECT * FROM matches WHERE level='senior' ORDER BY starts_at DESC").all(),coaches:db.prepare("SELECT u.id,u.name FROM users u JOIN roles r ON r.user_id=u.id WHERE r.role='VIDEO_COACH'").all().filter(u=>hasMembership(db,u.id,season)),members:db.prepare("SELECT u.id,u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.season=? AND m.status='active' AND m.paid=1").all(season)});
          if(path==='/api/admin/coachings'&&method==='GET')return json(200,{coachings:coachingList('1=1',[])});
          if(path==='/api/admin/coachings'&&method==='POST'){const m=db.prepare("SELECT * FROM matches WHERE id=? AND level='senior'").get(body.matchId);if(!m)fail(400,'Videocoachning är endast för verifierade seniormatcher.');if(!hasMembership(db,body.coachId,season)||!getRoles(db,body.coachId).includes('VIDEO_COACH'))fail(400,'Välj en aktiv videocoach.');if(!hasMembership(db,body.memberId,season)||!db.prepare('SELECT 1 FROM match_members WHERE match_id=? AND user_id=?').get(m.id,body.memberId))fail(400,'Medlemmen måste ha dömt matchen.');if(body.rightsConfirmed!==true)fail(400,'Videorättigheten måste bekräftas.');const result=db.prepare('INSERT INTO coachings(match_id,coach_id,member_id,video_url,rights_note) VALUES (?,?,?,?,?)').run(m.id,body.coachId,body.memberId,httpsUrl(body.videoUrl),text(body.rightsNote,5,1000));audit(db,admin.id,'coaching_assigned',Number(result.lastInsertRowid));return json(201,{ok:true});}
          if(path==='/api/admin/statistics'&&method==='GET'){const selected=url.searchParams.get('season')||season;return json(200,{statistics:{...statistics(db,{season:selected}),members:db.prepare("SELECT count(*) AS n FROM memberships WHERE season=? AND category='active' AND status='active' AND paid=1").get(selected).n}});}
          if(path==='/api/admin/import-match'&&method==='POST'){try{const id=importMatch(db,body);audit(db,admin.id,'match_imported',id);return json(201,{id});}catch(e){fail(400,e.message);}}
        }
        fail(404,'Funktionen hittades inte.');
      }
      if(method!=='GET'&&method!=='HEAD')fail(405,'Metoden stöds inte.');
      // Only the public files are exposed; server source, database and environment never are.
      const publicFiles=new Set(['/cup-wfc-2027/','/cup-wfc-2027/index.html','/cup-test.html','/cup-test.js','/cup-test.css','/','/index.html','/styles.css','/app.js','/config.js','/theme.js','/demo-questions.js','/development.js','/statutes.js','/faq.js','/board-data.js','/domartavla.js','/home-membership.js','/swish-payment.js','/community.js','/profile-journey.js','/journey-review.js','/journey.js','/boardroom.js','/meetings.js','/meeting-audio.js','/meeting-documents.js','/journey-map.js','/journey-map-data.js','/advent.js','/advent-story.js','/today-matches.js','/match-calendar.js']);
      if(path==='/innebandyregler'){res.writeHead(301,{Location:'/innebandyregler/'});return res.end();}
      if(path==='/member-rules'){res.writeHead(302,{Location:'/member-rules/'});return res.end();}
      if(path.startsWith('/member-rules/')){const u=auth(req);if(!u.roles.includes('ADMIN')&&!db.prepare("SELECT 1 FROM memberships WHERE user_id=? AND season=? AND category IN ('active','club','support') AND status='active' AND paid=1").get(u.id,season))fail(403,'Fullversionen kräver aktivt medlemskap, stödmedlemskap eller föreningsmedlemskap.');res.setHeader('Cache-Control','private, no-store');}
      if(!publicFiles.has(path)&&!path.startsWith('/assets/')&&!['/innebandyregler/','/innebandyregler/index.html'].includes(path)&&!path.startsWith('/member-rules/'))fail(404,'Sidan hittades inte.');
      const file=resolve(root,path.startsWith('/cup-wfc-2027/')?'cup-test.html':path==='/'?'index.html':['/innebandyregler/','/innebandyregler/index.html'].includes(path)?'rule-demo/index.html':path.startsWith('/member-rules/')?'innebandyregler/'+(path.slice('/member-rules/'.length)||'index.html'):'.'+decodeURIComponent(path));if(!file.startsWith(root.endsWith(sep)?root:root+sep))fail(403,'Åtkomst nekad.');
      if(path.startsWith('/assets/')&&!file.startsWith(resolve(root,'assets')+sep))fail(404,'Filen hittades inte.');
      if(path.startsWith('/member-rules/')&&!file.startsWith(resolve(root,'innebandyregler')+sep))fail(404,'Filen hittades inte.');
      const info=await stat(file);if(!info.isFile())fail(404,'Filen hittades inte.');
      const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.pdf':'application/pdf','.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
      res.setHeader('Content-Security-Policy',`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' https://api.swish.nu ${[...allowed].join(' ')}; media-src https:; object-src 'self'; base-uri 'self'; frame-ancestors ${extname(file)==='.pdf'?"'self'":"'none'"}`);
      if(extname(file)==='.pdf')res.setHeader('X-Frame-Options','SAMEORIGIN');
      res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':path.startsWith('/member-rules/')?'private, no-store':'no-cache'});res.end(method==='HEAD'?undefined:await readFile(file));
    }catch(e){const status=e.status|| (e.code==='ENOENT'?404:500);if(status===500)console.error('VDK request failed:',e.message);json(status,{error:status===500?'Ett serverfel inträffade. Försök igen.':e.message});}
  });return {server,db};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const {server,db}=createApp();if(process.env.STATS_SYNC_ENABLED==='true')startStatsScheduler(db,{seasonIds:(process.env.STATS_SEASON_IDS||'40,41,42,43,44').split(',').map(Number),federationIds:(process.env.STATS_FEDERATION_IDS||'11,1').split(',').map(Number)});const port=Number(process.env.PORT||3000);server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log(`VDK är igång på port ${port}`));}
