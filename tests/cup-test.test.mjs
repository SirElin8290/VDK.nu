import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudStore} from './cloud-fixture.mjs';
import {createApp} from '../cloudflare/api.mjs';
import {cupDay,cupCloses,purgeCupTest} from '../server/cup-test.mjs';
import bank from '../server/cup-questions.json' with {type:'json'};

test('60 distinct questions are balanced and the cup follows Stockholm midnight',()=>{
 assert.equal(new Set(bank.flat().map(q=>q.id)).size,60);
 for(const day of bank)assert.deepEqual(['easy','medium','hard'].map(level=>day.filter(q=>q.difficulty===level).length),[10,8,2]);
 const early=cupDay(Date.parse('2026-12-30T12:00:00Z'));
 assert.equal(early.day,1);
 assert.equal(early.official,true);
 assert.equal(cupDay(cupCloses-1).day,3);
 assert.equal(cupDay(cupCloses).closed,true);
});

test('one registration per number locks one result across days and replays remain private',async t=>{
 const db=cloudStore();t.after(()=>db.close());
 let now=Date.parse('2026-12-30T12:00:00Z');
 const env={PUBLIC_ORIGIN:'https://vdk.nu'};
 const {handler}=createApp({db,env,now:()=>now});
 let token='';
 async function request(path,body){
  let status,data;
  await handler({url:'/api/cup-test'+path,method:body?'POST':'GET',headers:{origin:'https://vdk.nu','content-type':'application/json','x-cup-token':token},socket:{remoteAddress:'test'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(body||{}));}},{setHeader(){},writeHead(s){status=s;},end(b){data=JSON.parse(b);}});
  return {status,data};
 }
 const entry={name:'Johan',phone:'070 111 48 21',consent:true};
 assert.equal((await request('/start',{})).status,401);
 const registered=await request('/register',entry);
 assert.equal(registered.status,201);
 token=registered.data.token;
 const first=(await request('/start',{})).data;
 assert.equal(first.questions.length,20);
 assert.ok(first.questions.every(q=>Object.keys(q).sort().join(',')==='a,q'));
 assert.equal((await request('/start',{})).data.id,first.id);
 const answer=(id,correct)=>db.prepare('SELECT questions FROM cup_runs WHERE id=?').get(id).questions && JSON.parse(db.prepare('SELECT questions FROM cup_runs WHERE id=?').get(id).questions).map(q=>correct?q.x:(q.x+1)%q.a.length);
 const a={id:first.id,answers:answer(first.id,false)};
 assert.deepEqual((await request('/submit',a)).data,{score:0,official:true,total:20,passed:false});
 assert.equal((await request('/submit',a)).status,200);
 now=Date.parse('2027-01-03T10:00:00Z');
 const firstToken=token;
 const practice=await request('/register',{...entry,name:'johan',phone:'+46701114821'});
 assert.equal(practice.status,201);
 token=practice.data.token;
 assert.equal((await request('/remove-profile',{})).status,403);
 assert.equal(db.prepare('SELECT count(*) AS n FROM cup_profiles').get().n,1);
 const replay=(await request('/start',{})).data;
 assert.equal(replay.official,false);
 assert.equal((await request('/submit',{id:replay.id,answers:answer(replay.id,true)})).data.score,20);
 const standings=(await request('/leaderboard')).data.standings;
 assert.deepEqual(standings.map(r=>({...r})),[{name:'Johan',last_four:'4821',score:0,rank:1,isYou:1}]);
 const second=await request('/register',{...entry,name:'Alfred',phone:'070 111 48 22'});
 assert.equal(second.status,201);
 token=firstToken;
 assert.equal((await request('/remove-profile',{})).status,200);
 assert.equal((await request('/start',{})).status,401);
 assert.equal(db.prepare('SELECT name FROM cup_profiles').get().name,'Alfred');
 assert.equal(db.prepare('SELECT count(*) AS n FROM cup_runs').get().n,0);
 assert.equal(db.prepare('SELECT count(*) AS n FROM cup_practice_access').get().n,0);
 purgeCupTest(db,cupCloses-1);
 assert.equal(db.prepare('SELECT count(*) AS n FROM cup_profiles').get().n,1);
 now=cupCloses;
 assert.equal((await request('/leaderboard')).status,410);
 purgeCupTest(db,now);
 for(const table of ['cup_profiles','cup_access','cup_runs'])assert.equal(db.prepare('SELECT count(*) AS n FROM '+table).get().n,0);
});
