const esc=(v='')=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={active:'Aktiv medlem',support:'Stödmedlem',club:'Föreningsmedlem',business:'Företagsgåva',gift:'Julgåva VDK'};
export const swishQrService='https://api.swish.nu/qr/v2/prefilled';
export function swishDetails(category,payment={}){
 const payee=String(payment.swishNumber||'1231494988').replace(/\s/g,'');
 const amount=Number(payment.fee??(category==='club'?1500:category==='business'?1000:100));
 if(!/^123\d{7}$/.test(payee)||!Number.isSafeInteger(amount)||amount<1||amount>150000)throw Error('Kontrollera Swishnummer och belopp (1–150 000 kr).');
 const season=String(payment.season||'2026/27').replace(/^(\d{2})(\d{2})\/(\d{2})$/,'$2/$3');
 const message=[(category==='active'&&payment.activeLabel)||labels[category]||labels.active,category==='gift'?'2026':season,payment.reference||''].filter(Boolean).join(' ');
 if(message.length>50)throw Error('Betalningsmeddelandet är för långt.');
 return {payee,amount,message};
}
// Match the URL bytes produced by Swish's QR service. App links do not
// necessarily apply HTML form decoding (where '+' means a space).
export function swishLink(d){return 'https://app.swish.nu/1/p/sw/?'+Object.entries({sw:d.payee,amt:String(d.amount),cur:'SEK',msg:d.message,src:'qr'}).map(([key,value])=>`${key}=${encodeURIComponent(value)}`).join('&');}
export function swishQrRequest(d){return {format:'png',size:500,payee:d.payee,amount:{value:d.amount,editable:false},message:{value:d.message,editable:false}};}
export function swishPayment(category,payment){
 const d=swishDetails(category,payment),amount=new Intl.NumberFormat('sv-SE').format(d.amount);
 return `<aside class="card swish-payment" data-swish-payment data-payee="${esc(d.payee)}" data-amount="${d.amount}" data-message="${esc(d.message)}"><h2>Betala med Swish</h2><a class="button full-width swish-launch" href="${esc(swishLink(d))}">Öppna Swish · ${amount} kr</a><p class="swish-help">På mobilen: tryck på knappen. Mottagare, belopp och meddelande är förifyllda. Kontrollera uppgifterna och godkänn i Swish.</p><details class="swish-qr"><summary>Visa QR-kod för betalning med en annan mobil</summary><p>Öppna Swish på mobilen och skanna koden.</p><p data-swish-qr-status role="status">Hämtar QR-kod från Swish…</p><img data-swish-qr-image hidden alt="Swish-kod till VDK, ${amount} kronor" width="300" height="300"><button type="button" class="button button-outline" data-swish-retry hidden>Försök hämta QR-koden igen</button><small>QR-koden skapas av Swishs egen QR-tjänst.</small></details><div class="swish-manual"><strong>${amount} kr till ${esc(d.payee.replace(/^(\d{3})(\d{3})(\d{2})(\d{2})$/,'$1 $2 $3 $4'))}</strong><span>Meddelande: <strong>${esc(d.message)}</strong></span></div><p class="swish-help">Öppnas inte Swish? Öppna appen själv och använd uppgifterna ovan. VDK kontrollerar betalningen manuellt.</p></aside>`;
}
let cleanup=()=>{};
export function mountSwishPayments(root=document){
 cleanup();const dispose=[];
 for(const card of root.querySelectorAll('[data-swish-payment]')){
  const details=card.querySelector('details'),status=card.querySelector('[data-swish-qr-status]'),img=card.querySelector('img'),retry=card.querySelector('[data-swish-retry]');
  const controller=new AbortController();let pending=false,loaded=false,url;
  const load=async()=>{if(pending||loaded||!details.open)return;pending=true;retry.hidden=true;status.hidden=false;status.textContent='Hämtar QR-kod från Swish…';
   try{const response=await fetch(swishQrService,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(swishQrRequest({payee:card.dataset.payee,amount:Number(card.dataset.amount),message:card.dataset.message})),credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});if(!response.ok||!response.headers.get('content-type')?.startsWith('image/png'))throw Error();const blob=await response.blob();if(!card.isConnected)return;url=URL.createObjectURL(blob);img.src=url;img.hidden=false;status.hidden=true;loaded=true;}
   catch(e){if(e.name!=='AbortError'){status.textContent='QR-koden kunde inte hämtas. Försök igen eller använd Swishnumret och meddelandet nedan.';retry.hidden=false;}}finally{pending=false;}
  };
  details.addEventListener('toggle',load);retry.addEventListener('click',load);
  if(!matchMedia('(max-width: 760px)').matches)details.open=true;
  load();dispose.push(()=>{controller.abort();details.removeEventListener('toggle',load);retry.removeEventListener('click',load);if(url)URL.revokeObjectURL(url);});
 }
 cleanup=()=>dispose.forEach(fn=>fn());return cleanup;
}
