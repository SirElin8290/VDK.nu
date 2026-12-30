import {createHash,randomBytes,randomInt} from 'node:crypto';
import bank from './cup-questions.json' with {type:'json'};

export const cupDates=['2027-01-02','2027-01-03','2027-01-04'];
export const cupCloses=Date.parse('2027-01-04T23:00:00Z');
const hash=value=>createHash('sha256').update(value).digest('hex');
export function cupDay(now=Date.now()){
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const index=date<cupDates[0]?0:cupDates.indexOf(date);
 return {day:index+1,official:index>=0,date,closed:now>=cupCloses};
}
export function initializeCupTest(db){
 db.exec(`
 CREATE TABLE IF NOT EXISTS cup_profiles(id INTEGER PRIMARY KEY,name TEXT NOT NULL,phone TEXT NOT NULL UNIQUE,last_four TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS cup_access(token_hash TEXT PRIMARY KEY,profile_id INTEGER NOT NULL UNIQUE);
 CREATE TABLE IF NOT EXISTS cup_practice_access(id INTEGER PRIMARY KEY AUTOINCREMENT,token_hash TEXT NOT NULL UNIQUE,profile_id INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS cup_runs(id INTEGER PRIMARY KEY,profile_id INTEGER NOT NULL,day INTEGER NOT NULL,questions TEXT NOT NULL,score INTEGER,completed_at INTEGER,official INTEGER NOT NULL DEFAULT 0);
 CREATE UNIQUE INDEX IF NOT EXISTS cup_first_result ON cup_runs(profile_id) WHERE official=1;
 CREATE UNIQUE INDEX IF NOT EXISTS cup_open_run ON cup_runs(profile_id) WHERE completed_at IS NULL;
 `);
}
export function purgeCupTest(db,now=Date.now()){
 if(now<cupCloses)return;
 db.transaction(()=>{
  db.exec('DELETE FROM cup_practice_access; DELETE FROM cup_access; DELETE FROM cup_runs; DELETE FROM cup_profiles; DROP TABLE IF EXISTS cup_sessions; DROP TABLE IF EXISTS cup_attempts; DROP TABLE IF EXISTS cup_participants;');
 });
}
function removeCupProfile(db,id){
 db.prepare('DELETE FROM cup_runs WHERE profile_id=? OR profile_id IN (SELECT -id FROM cup_practice_access WHERE profile_id=?)').run(id,id);
 db.prepare('DELETE FROM cup_practice_access WHERE profile_id=?').run(id);
 db.prepare('DELETE FROM cup_access WHERE profile_id=?').run(id);
 db.prepare('DELETE FROM cup_profiles WHERE id=?').run(id);
}
export function clearCupTestProfilesBeforeOpening(db,now=Date.now()){
 if(now>=Date.parse('2027-01-01T23:00:00Z'))return;
 db.transaction(()=>{
  db.exec('CREATE TABLE IF NOT EXISTS cup_preopening_cleanup(id INTEGER PRIMARY KEY,removed INTEGER NOT NULL)');
  if(db.prepare('SELECT 1 FROM cup_preopening_cleanup WHERE id=1').get())return;
  const profiles=db.prepare('SELECT id,name FROM cup_profiles').all();
  let removed=0;
  for(const name of ['sören','alfred']){
   const matches=profiles.filter(profile=>profile.name.trim().toLocaleLowerCase('sv-SE').split(/\s+/)[0]===name);
   if(matches.length!==1)continue;
   removeCupProfile(db,matches[0].id);
   removed++;
  }
  db.prepare('INSERT INTO cup_preopening_cleanup(id,removed) VALUES(1,?)').run(removed);
 });
}
function cupResultCount(db){
 return Number(db.prepare('SELECT count(*) AS total FROM cup_runs WHERE official=1').get().total);
}
function normalizePhone(value){
 const digits=String(value??'').trim().replace(/[\s()-]/g,'').replace(/^00/,'+').replace(/^0(?=7)/,'+46');
 return /^\+[1-9]\d{7,14}$/.test(digits)?digits:null;
}
function shuffledQuestions(day){
 return bank[day-1].map(q=>{
  const choices=q.a.map((label,i)=>({label,correct:i===q.x}));
  for(let i=choices.length-1;i>0;i--){const j=randomInt(i+1);[choices[i],choices[j]]=[choices[j],choices[i]];}
  return {q:q.q,a:choices.map(c=>c.label),x:choices.findIndex(c=>c.correct)};
 });
}
export async function cupTestAction({db,path,method,body,req,json,fail,rate,auth,env,now=Date.now()}){
 if(path!=='/api/cup-test'&&!path.startsWith('/api/cup-test/'))return false;
 const timing=cupDay(now);
 if(path==='/api/cup-test'&&method==='GET'){
  const preopening=env?.CUP_PREOPENING_CLEANUP==='true'&&now<Date.parse('2027-01-01T23:00:00Z');
  if(preopening)clearCupTestProfilesBeforeOpening(db,now);
  const profilesCleared=preopening?db.prepare('SELECT removed FROM cup_preopening_cleanup WHERE id=1').get().removed:undefined;
  return json(200,{...timing,total:20,pass:18,resultCount:cupResultCount(db),profilesCleared});
 }
 if(!timing.official)fail(410,'Tävlingen är öppen 2–4 januari 2027.');
 if(path==='/api/cup-test/register'&&method==='POST'){
  rate(req,'cup-register',250);
  const phone=normalizePhone(body.phone),name=typeof body.name==='string'?body.name.trim():'';
  if(!phone||name.length<1||name.length>40||body.consent!==true)fail(400,'Ange förnamn, giltigt mobilnummer och läs informationen.');
  const token=randomBytes(32).toString('base64url');
  db.transaction(()=>{
   const created=db.prepare('INSERT OR IGNORE INTO cup_profiles(name,phone,last_four) VALUES(?,?,?)').run(name,phone,phone.slice(-4));
   if(!created.changes){
    const registered=db.prepare('SELECT id,name FROM cup_profiles WHERE phone=?').get(phone);
    const canonical=value=>value.normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('sv-SE');
    if(canonical(registered.name)!==canonical(name))fail(409,'Ange samma förnamn som vid första registreringen.');
    db.prepare('INSERT INTO cup_practice_access(token_hash,profile_id) VALUES(?,?)').run(hash(token),registered.id);
    return;
   }
   db.prepare('INSERT INTO cup_access VALUES(?,?)').run(hash(token),created.lastInsertRowid);
  });
  return json(201,{token});
 }
 if(path==='/api/cup-test/admin/profiles'&&method==='GET'){
  auth(req,'ADMIN');
  return json(200,{profiles:db.prepare('SELECT id,name,last_four FROM cup_profiles ORDER BY name,id').all(),resultCount:cupResultCount(db)});
 }
 if(path==='/api/cup-test/admin/remove-profile'&&method==='POST'){
  auth(req,'ADMIN');
  if(!Number.isSafeInteger(body.id))fail(400,'Välj en quizprofil.');
  db.transaction(()=>{
   const profile=db.prepare('SELECT id,name,last_four FROM cup_profiles WHERE id=?').get(body.id);
   if(!profile||profile.name!==body.name||profile.last_four!==body.lastFour)fail(404,'Quizprofilen hittades inte. Ladda om listan.');
   removeCupProfile(db,profile.id);
  });
  return json(200,{removed:true});
 }
 if(path==='/api/cup-test/admin/reset-leaderboard'&&method==='POST'){
  auth(req,'ADMIN');
  if(body.confirm!==true)fail(400,'Bekräfta nollställningen.');
  const removed=db.prepare('DELETE FROM cup_runs WHERE official=1').run().changes;
  return json(200,{removed});
 }
 const token=req.headers['x-cup-token'];
 const tokenHash=typeof token==='string'&&token.length===43?hash(token):null;
 const profile=tokenHash?db.prepare(`
   SELECT profile_id AS id,profile_id AS standing_id,0 AS practice FROM cup_access WHERE token_hash=?
   UNION ALL
   SELECT -id,profile_id,1 FROM cup_practice_access WHERE token_hash=?
 `).get(tokenHash,tokenHash):null;
 if(!profile)fail(401,'Registrera ditt mobilnummer för att fortsätta.');
 if(path==='/api/cup-test/start'&&method==='POST'){
  const result=db.transaction(()=>{
   db.prepare('DELETE FROM cup_runs WHERE profile_id=? AND completed_at IS NULL AND day<>?').run(profile.id,timing.day);
   const completed=db.prepare('SELECT 1 FROM cup_runs WHERE profile_id=? AND official=1').get(profile.id);
   let run=db.prepare('SELECT id,questions FROM cup_runs WHERE profile_id=? AND completed_at IS NULL').get(profile.id);
   if(!run){
    db.prepare('DELETE FROM cup_runs WHERE profile_id=? AND completed_at IS NOT NULL AND official=0').run(profile.id);
    const questions=JSON.stringify(shuffledQuestions(timing.day));
    const id=Number(db.prepare('INSERT INTO cup_runs(profile_id,day,questions) VALUES(?,?,?)').run(profile.id,timing.day,questions).lastInsertRowid);
    run={id,questions};
   }
   return {id:run.id,day:timing.day,official:!profile.practice&&!completed,questions:JSON.parse(run.questions).map(({q,a})=>({q,a}))};
  });
  return json(200,result);
 }
 if(path==='/api/cup-test/submit'&&method==='POST'){
  if(!Number.isSafeInteger(body.id))fail(400,'Ogiltigt försök.');
  const result=db.transaction(()=>{
   const run=db.prepare('SELECT * FROM cup_runs WHERE id=? AND profile_id=?').get(body.id,profile.id);
   if(!run)fail(404,'Försöket hittades inte.');
   if(run.completed_at!==null)return {score:run.score,official:!!run.official};
   if(run.day!==timing.day)fail(409,'En ny cupdag har börjat. Starta dagens quiz.');
   const questions=JSON.parse(run.questions);
   if(!Array.isArray(body.answers)||body.answers.length!==20||body.answers.some((v,i)=>!Number.isInteger(v)||v<0||v>=questions[i].a.length))fail(400,'Besvara alla 20 frågor.');
   const score=questions.filter((q,i)=>q.x===body.answers[i]).length;
   const official=!profile.practice&&!db.prepare('SELECT 1 FROM cup_runs WHERE profile_id=? AND official=1').get(profile.id);
   db.prepare("UPDATE cup_runs SET score=?,official=?,completed_at=?,questions='[]' WHERE id=?").run(score,Number(official),now,run.id);
   return {score,official};
  });
  return json(200,{...result,total:20,passed:result.score>=18});
 }
 if(path==='/api/cup-test/leaderboard'&&method==='GET'){
  const standings=db.prepare(`WITH ranked AS (
   SELECT r.profile_id,p.name,p.last_four,r.score,RANK() OVER(ORDER BY r.score DESC) AS rank
   FROM cup_runs r JOIN cup_profiles p ON p.id=r.profile_id WHERE r.official=1
  ) SELECT name,last_four,score,rank,(profile_id=?) AS isYou FROM ranked
    WHERE rank<=100 OR profile_id=? ORDER BY rank,name,profile_id`).all(profile.standing_id,profile.standing_id);
  return json(200,{standings});
 }
 fail(404,'Sidan hittades inte.');
}
