import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudStore} from './cloud-fixture.mjs';
import {createApp} from '../cloudflare/api.mjs';
import {cupDay} from '../server/cup-test.mjs';
function fixture(t){const db=cloudStore();t.after(()=>db.close());let now=Date.parse('2027-01-02T10:00:00Z');const {handler}=createApp({db,env:{SEASON:'2026/27',PUBLIC_ORIGIN:'https://vdk.nu'},now:()=>now});return {db,setNow:n=>now=Date.parse(n),async request(path,body,token){let status,data;await handler({url:'/api/cup-test'+path,method:body?'POST':'GET',headers:{origin:'https://vdk.nu','content-type':'application/json',...(token?{'x-cup-token':token}:{})},socket:{remoteAddress:'test'},async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(body||{}));}},{setHeader(){},writeHead(s){status=s;},end(b){data=JSON.parse(b);}});return {status,data};}};}
test('cup days change at Stockholm midnight',()=>{assert.equal(cupDay(Date.parse('2027-01-01T22:59:59Z')).official,false);assert.equal(cupDay(Date.parse('2027-01-01T23:00Z')).day,1);assert.equal(cupDay(Date.parse('2027-01-02T23:00Z')).day,2);assert.equal(cupDay(Date.parse('2027-01-04T23:00Z')).official,false);});
test('anonymous sessions protect attempts; answers remain private until completion; practice cannot replace first result',async t=>{const f=fixture(t);assert.equal((await f.request('/start',{})).status,401);assert.equal((await f.request('/register',{name:'Test Person',email:'a@example.test'})).status,400);
 const register=async email=>(await f.request('/register',{name:'Test Person',email,consent:true})).data.token;
 const a=await register('a@example.test'),b=await register('b@example.test');const start=(await f.request('/start',{},a)).data;assert.equal(start.questions.length,10);assert.equal(start.official,true);assert.ok(start.questions.every(q=>!('x'in q)&&!('e'in q)));
 assert.equal((await f.request('/submit',{id:start.id,answers:Array(10).fill(0)},b)).status,404);
 assert.equal((await f.request('/submit',{id:start.id,answers:[0]},a)).status,400);
 const result=(await f.request('/submit',{id:start.id,answers:Array(10).fill(0)},a)).data;assert.equal(result.review.length,10);
 const again=(await f.request('/submit',{id:start.id,answers:Array(10).fill(1)},a)).data;assert.equal(again.score,result.score);
 assert.equal((await f.request('/start',{},a)).data.official,false);assert.equal((await f.request('/admin')).status,401);
 assert.equal(f.db.prepare('SELECT count(*) n FROM users').get().n,0,'test participation never creates membership');
 f.setNow('2027-01-03T10:00Z');const fresh=await register('a@example.test');const next=(await f.request('/start',{},fresh)).data;assert.equal(next.day,2);assert.equal(next.official,true);assert.notDeepEqual(next.questions.map(q=>q.q),start.questions.map(q=>q.q));
});
test('parallel attempts count only one daily result and expired day submissions become practice',async t=>{const f=fixture(t),token=(await f.request('/register',{name:'Test Person',email:'a@example.test',consent:true})).data.token;const a=(await f.request('/start',{},token)).data,b=(await f.request('/start',{},token)).data;await f.request('/submit',{id:a.id,answers:Array(10).fill(0)},token);assert.equal((await f.request('/submit',{id:b.id,answers:Array(10).fill(0)},token)).data.official,false);f.setNow('2027-01-02T22:58Z');const c=(await f.request('/start',{},token)).data;f.setNow('2027-01-02T23:01Z');assert.equal((await f.request('/submit',{id:c.id,answers:Array(10).fill(0)},token)).data.official,false);});
