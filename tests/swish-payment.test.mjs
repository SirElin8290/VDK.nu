import {test} from 'node:test';
import assert from 'node:assert/strict';
import {swishDetails,swishLink,swishQrRequest} from '../swish-payment.js';
test('App link preserves spaces, Swedish letters and references in Swish URI format',()=>{
 const d={payee:'1231494988',amount:100,message:'Stödmedlem 26/27 VDK-ABC123'};
 assert.equal(swishLink(d),'https://app.swish.nu/1/p/sw/?sw=1231494988&amt=100&cur=SEK&msg=St%C3%B6dmedlem%2026%2F27%20VDK-ABC123&src=qr');
});
test('Swish link and externally requested QR use identical payment details for every category',()=>{
 for(const [category,fee] of [['active',100],['support',100],['club',1500],['business',1000],['gift',20]]){
  const d=swishDetails(category,{fee,season:'2026/27',reference:category==='gift'?'':'VDK-ABC12345',swishNumber:'123 149 49 88'}),u=new URL(swishLink(d)),q=swishQrRequest(d);
  assert.equal(u.origin,'https://app.swish.nu');assert.equal(u.pathname,'/1/p/sw/');assert.equal(u.searchParams.get('sw'),q.payee);assert.equal(Number(u.searchParams.get('amt')),q.amount.value);assert.equal(u.searchParams.get('msg'),q.message.value);assert.equal(d.amount,fee);assert.equal(q.amount.editable,false);assert.equal(q.message.editable,false);assert(d.message.length<=50);assert(d.message.includes(category==='gift'?'Julgåva VDK 2026':'26/27 VDK-ABC12345'));
 }
});
test('Invalid recipients, amounts and oversized references cannot become payment links',()=>{
 for(const fee of [0,-1,1.5,NaN,150001])assert.throws(()=>swishDetails('gift',{fee}));
 assert.throws(()=>swishDetails('active',{swishNumber:'https://example.com'}));assert.throws(()=>swishDetails('active',{reference:'x'.repeat(60)}));
});
