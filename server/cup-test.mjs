import {randomBytes,createHash} from 'node:crypto';
import bank from './cup-questions.json' with {type:'json'};
const hash=s=>createHash('sha256').update(s).digest('hex');
export const cupDates=['2027-01-02','2027-01-03','2027-01-04'];
export function cupDay(now=Date.now()){
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
 const index=cupDates.indexOf(date);return {day:index<0?(date<cupDates[0]?1:3):index+1,official:index>=0,date};
}
export function initializeCupTest(db){db.exec(`
 CREATE TABLE IF NOT EXISTS cup_participants(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE COLLATE NOCASE,consented_at TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS cup_sessions(token_hash TEXT PRIMARY KEY,participant_id INTEGER NOT NULL REFERENCES cup_participants(id),expires_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS cup_questions(day INTEGER NOT NULL,position INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(day,position));
 CREATE TABLE IF NOT EXISTS cup_attempts(id INTEGER PRIMARY KEY,participant_id INTEGER NOT NULL REFERENCES cup_participants(id),day INTEGER NOT NULL,official INTEGER NOT NULL,questions TEXT NOT NULL,answers TEXT,score INTEGER,started_at TEXT NOT NULL,completed_at TEXT);
 CREATE INDEX IF NOT EXISTS cup_attempt_owner ON cup_attempts(participant_id,day,official);
 `);for(const [i,questions]of bank.entries())for(const [j,q]of questions.entries())db.prepare('INSERT OR IGNORE INTO cup_questions VALUES(?,?,?)').run(i+1,j+1,JSON.stringify(q));}
export function cupTestAction({db,path,method,body,req,json,fail,rate,auth,now=Date.now()}){
 if(!path.startsWith('/api/cup-test'))return false;
 const timing=cupDay(now);
 const participant=()=>{const token=req.headers['x-cup-token'];if(typeof token!=='string'||token.length>100)fail(401,'Starta testet med namn och mejl.');const p=db.prepare('SELECT p.* FROM cup_sessions s JOIN cup_participants p ON p.id=s.participant_id WHERE s.token_hash=? AND s.expires_at>?').get(hash(token),now);if(!p)fail(401,'Din testsession har gått ut. Registrera dig igen.');return p;};
 if(path==='/api/cup-test'&&method==='GET')return json(200,{...timing,dates:cupDates,total:10});
 if(path==='/api/cup-test/admin'&&method==='GET'){
  auth(req,'ADMIN');return json(200,{participants:db.prepare(`SELECT p.id,p.name,p.email,p.created_at,
   (SELECT count(*) FROM cup_attempts a WHERE a.participant_id=p.id AND a.completed_at IS NOT NULL AND a.official=1) AS attempts,
   (SELECT json_group_array(json_object('day',a.day,'score',a.score)) FROM cup_attempts a WHERE a.participant_id=p.id AND a.completed_at IS NOT NULL AND a.official=1 AND a.id=(SELECT min(b.id) FROM cup_attempts b WHERE b.participant_id=p.id AND b.day=a.day AND b.official=1 AND b.completed_at IS NOT NULL)) AS results,
   m.status AS membership_status,m.paid,m.category FROM cup_participants p LEFT JOIN users u ON u.email=p.email LEFT JOIN memberships m ON m.user_id=u.id AND m.season='2026/27' ORDER BY p.id DESC LIMIT 3000`).all()});
 }
 if(path==='/api/cup-test/register'&&method==='POST'){
  rate(req,'cup-register',30);
  const name=typeof body.name==='string'?body.name.trim():'';const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
  if(name.length<3||name.length>120||!name.includes(' ')||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||body.consent!==true)fail(400,'Fyll i förnamn, efternamn och en giltig mejladress samt godkänn informationen.');
  const stamp=new Date(now).toISOString();db.prepare('INSERT OR IGNORE INTO cup_participants(name,email,consented_at,created_at) VALUES(?,?,?,?)').run(name,email,stamp,stamp);
  const p=db.prepare('SELECT id FROM cup_participants WHERE email=?').get(email),token=randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM cup_sessions WHERE expires_at<?').run(now);db.prepare('INSERT INTO cup_sessions VALUES(?,?,?)').run(hash(token),p.id,now+24*60*60*1000);
  // Never return previous results or personal details based only on an email address.
  return json(201,{token,...timing});
 }
 if(path==='/api/cup-test/start'&&method==='POST'){
  rate(req,'cup-start',100);const p=participant();
  const completed=db.prepare('SELECT 1 FROM cup_attempts WHERE participant_id=? AND day=? AND official=? AND completed_at IS NOT NULL').get(p.id,timing.day,Number(timing.official));
  const questions=db.prepare('SELECT data FROM cup_questions WHERE day=? ORDER BY position').all(timing.day).map(r=>JSON.parse(r.data));
  if(questions.length!==10)fail(503,'Dagens frågor är inte färdiga ännu.');
  const shuffled=questions.map(q=>{const choices=q.a.map((label,i)=>({label,correct:i===q.x}));for(let i=choices.length-1;i>0;i--){const j=randomBytes(1)[0]%(i+1);[choices[i],choices[j]]=[choices[j],choices[i]];}return {...q,a:choices.map(c=>c.label),x:choices.findIndex(c=>c.correct)};});
  const official=timing.official&&!completed;
  const id=Number(db.prepare('INSERT INTO cup_attempts(participant_id,day,official,questions,started_at) VALUES(?,?,?,?,?)').run(p.id,timing.day,Number(official),JSON.stringify(shuffled),new Date(now).toISOString()).lastInsertRowid);
  return json(201,{id,day:timing.day,official,questions:shuffled.map(q=>({q:q.q,a:q.a}))});
 }
 if(path==='/api/cup-test/submit'&&method==='POST'){
  rate(req,'cup-submit',100);const p=participant();if(!Number.isSafeInteger(body.id))fail(400,'Ogiltigt test.');
  const a=db.prepare('SELECT * FROM cup_attempts WHERE id=? AND participant_id=?').get(body.id,p.id);if(!a)fail(404,'Testet hittades inte.');
  const questions=JSON.parse(a.questions);if(!Array.isArray(body.answers)||body.answers.length!==10||body.answers.some((v,i)=>!Number.isInteger(v)||v<0||v>=questions[i].a.length))fail(400,'Svara på alla tio frågor.');
  if(!a.completed_at){
   const first=db.prepare('SELECT 1 FROM cup_attempts WHERE participant_id=? AND day=? AND official=1 AND completed_at IS NOT NULL').get(p.id,a.day);
   const official=!!a.official&&!first&&timing.official&&timing.day===a.day;
   db.prepare('UPDATE cup_attempts SET answers=?,score=?,completed_at=?,official=? WHERE id=? AND completed_at IS NULL').run(JSON.stringify(body.answers),questions.filter((q,i)=>q.x===body.answers[i]).length,new Date(now).toISOString(),Number(official),a.id);
  }
  const result=db.prepare('SELECT * FROM cup_attempts WHERE id=?').get(a.id);return json(200,{score:result.score,total:10,official:!!result.official,day:a.day,review:questions.map((q,i)=>({question:q.q,answer:q.a[JSON.parse(result.answers)[i]],correct:q.a[q.x],explanation:q.e,source:q.s}))});
 }
 fail(404,'Sidan hittades inte.');
}
