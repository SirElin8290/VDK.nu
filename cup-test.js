const root=document.querySelector('#cup');
const base=window.VDK_CONFIG?.apiBase||'';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key='vdk-cup-2027';
let token=sessionStorage.getItem(key)||'', attempt, answers=[], index=0, lastResult;
async function api(path='',body){
 const response=await fetch(base+'/api/cup-test'+path,{
  method:body?'POST':'GET',headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{'X-Cup-Token':token}:{})},
  body:body?JSON.stringify(body):undefined,cache:'no-store'
 });
 const data=await response.json();
 if(!response.ok)throw Object.assign(Error(data.error||'Något gick fel.'),{status:response.status});
 return data;
}
function show(html){
 root.innerHTML=html+'<p class="error" role="alert"></p>';
 const heading=root.querySelector('h1,h2');heading?.setAttribute('tabindex','-1');heading?.focus();
 window.scrollTo(0,0);
}
function report(error){root.querySelector('[role=alert]').textContent=error.message;}
function click(id,fn){
 root.querySelector('#'+id).onclick=async e=>{
  const button=e.currentTarget;button.disabled=true;
  try{await fn();}catch(error){report(error);}finally{button.disabled=false;}
 };
}
function submit(fn){
 root.querySelector('form').onsubmit=async e=>{
  e.preventDefault();const button=e.submitter;button.disabled=true;
  try{await fn(new FormData(e.target));}catch(error){report(error);}finally{button.disabled=false;}
 };
}
async function intro(){
 const info=await api();
 show(`<p class="eyebrow">Gratis regelutmaning · 2–4 januari</p><h1>Klarar du domarens beslut?</h1>
 <p>20 frågor. 18 rätt för godkänt i quizet. Nya frågor varje cupdag.</p>
 ${!info.official?`<p class="notice">${info.closed?'Cupquizet är avslutat.':'Cupquizet öppnar den 2 januari.'}</p>`:''}
 ${info.official?`<section class="card"><h2>Starta cupquizet</h2><form>
 <label>Förnamn<input name="name" autocomplete="given-name" maxlength="40" required></label>
 <label>Mobilnummer<input name="phone" type="tel" autocomplete="tel" placeholder="070 123 45 67" required></label>
 <p>På resultattavlan visas ditt förnamn, mobilnumrets fyra sista siffror och antal rätt. Värmlands Domarkollektiv använder mobilnumret för att varje nummer bara ska kunna registreras en gång. Ditt första inskickade försök räknas. Vill du spela igen kan du ange samma namn och nummer. Då blir det ett träningsförsök.</p>
 <p>Resultattavlan stängs och deltagaruppgifterna för quizet raderas den 5 januari 2027 kl. 00.00 svensk tid. Inget SMS skickas. <a href="/#/integritet">Integritetsinformation</a> · <a href="mailto:kontakt@vdk.nu">kontakt@vdk.nu</a></p>
 <label class="check"><input name="consent" type="checkbox" required> Jag har läst informationen.</label>
 <button>Starta quizet</button></form></section>`:''}`);
 if(!info.official)return;
 submit(async f=>{
  const registration={name:f.get('name'),phone:f.get('phone'),consent:f.has('consent')};
  token=(await api('/register',registration)).token;
  sessionStorage.setItem(key,token);
  await start();
 });
}
async function start(){
 attempt=await api('/start',{});
 const draft=JSON.parse(sessionStorage.getItem(key+'-answers')||'null');
 answers=draft?.id===attempt.id?draft.answers:[];
 index=Math.min(answers.length,attempt.questions.length-1);
 question();
}
function question(){
 const q=attempt.questions[index],total=attempt.questions.length;
 show(`<p class="eyebrow">Dag ${attempt.day} · ${attempt.official?'Tävlingsförsök':'Omspel'}</p><h1>Fråga ${index+1} av ${total}</h1>
 <progress value="${index}" max="${total}" aria-label="Besvarade frågor"></progress><form class="card"><fieldset><legend>${esc(q.q)}</legend>
 ${q.a.map((label,i)=>`<label class="option"><input type="radio" name="answer" value="${i}" required ${answers[index]===i?'checked':''}><span>${esc(label)}</span></label>`).join('')}
 </fieldset><div class="actions">${index?'<button type="button" class="outline" id="back">Tillbaka</button>':''}<button>${index===total-1?'Skicka svar':'Nästa fråga'}</button></div></form>`);
 function save(value){answers[index]=Number(value);sessionStorage.setItem(key+'-answers',JSON.stringify({id:attempt.id,answers}));}
 if(index)click('back',()=>{const selected=root.querySelector('input:checked');if(selected)save(selected.value);index--;question();});
 submit(async f=>{
  save(f.get('answer'));
  if(index<total-1){index++;question();return;}
  lastResult=await api('/submit',{id:attempt.id,answers});sessionStorage.removeItem(key+'-answers');result(lastResult);
 });
}
function scoreMessage(score){
 if(score===20)return 'Full pott! Den här matchen dömde du som ett proffs.';
 if(score>=18)return 'Snyggt dömt! Du klarade gränsen på 18 rätt.';
 if(score===17)return 'Så nära! Bara ett rätt till godkänt. Du är med i matchen!';
 if(score>=14)return 'Stark match! Med lite regelträning är godkänt inom räckhåll.';
 if(score>=10)return 'Bra spelat! Du är på väg mot toppdomarformen. Ta en träningsrunda till!';
 if(score>=5)return 'Bra kämpat! Reglerna sitter bättre för varje match. Prova gärna igen!';
 return 'Matchen har bara börjat! Kul att du testade. Nästa runda har du redan matchvana.';
}
function result(d){
 show(`<p class="eyebrow">Slutsignal · Ditt resultat</p>
 <h1>${d.passed?'Godkänd i domarutmaningen!':'Bra jobbat!'}</h1>
 <section class="card result-card" aria-label="Dina poäng">
 <p class="score">${d.score} <span class="muted">/ ${d.total} rätt</span></p>
 <p class="score-message">${scoreMessage(d.score)}</p>
 <p class="muted">${d.official?'Ditt första resultat är sparat på tavlan.':'Det här var ett omspel. Ditt första resultat står kvar på tavlan.'}</p>
 </section>
 <section class="card membership"><h2>Träna regler med VDK</h2>
 <p>Värmlands Domarkollektiv samlar innebandydomare och hjälper fler att utvecklas som domare.</p>
 <p>Som stödmedlem får du tillgång till VDK:s regelgenerator på Mina sidor och kan träna regler när du vill och hur mycket du vill.</p>
 <p><strong>Stödmedlem kostar 100 kr för säsongen 2026/27.</strong></p><button class="outline" id="membership-info">Så blir du stödmedlem</button></section>
 <button class="primary-action" id="standings">Se resultattavlan</button>`);
 click('standings',leaderboard);
 click('membership-info',membershipInfo);
}
function membershipInfo(){
 show(`<p class="eyebrow">Cupquizet · Värmlands Domarkollektiv</p><h1>Stödmedlem</h1>
 <p>För dig som vill stötta domarna och bidra till en positiv innebandymiljö i Värmland.</p>
 <section class="card membership"><h2>Du behöver inte stå på planen för att göra skillnad</h2><p>Som stödmedlem hjälper du VDK att skapa gemenskap, uppmuntra domare och arbeta för respekt i hallarna. Du kan vara förälder, ledare, tidigare domare eller helt enkelt någon som tycker att domarnas arbete är viktigt.</p><h2>Förslag och idéer är välkomna</h2><p>Du har möjlighet att komma med förslag och bidra med dina erfarenheter. Stödmedlemskapet ger ingen rösträtt. Medlemsrättigheterna regleras i VDK:s stadgar.</p><h2>Varför ditt stöd är viktigt</h2><p>Bakom varje match finns människor som behöver känna sig trygga i sitt uppdrag. Ditt stöd hjälper oss att bygga ett nätverk där domare får uppmuntran, kunskapsutbyte och kollegor att vända sig till.</p>
 <h2>Träna regler när du vill</h2><p>Som stödmedlem har du tillgång till VDK:s regelgenerator på Mina sidor.</p>
 <p><strong>100 kr för säsongen 2026/27.</strong></p><a class="button outline" href="/#/medlemskap/stodmedlem" target="_blank" rel="noopener">Ansök om stödmedlemskap (ny flik)</a></section>
 <button class="primary-action" id="standings">Till resultattavlan</button>`);
 click('standings',leaderboard);
}
async function leaderboard(){
 const {standings}=await api('/leaderboard');
 show(`<p class="eyebrow">Cupquizet</p><h1>Resultattavla</h1><section class="card"><p>Första inskickade försöket räknas. Lika poäng ger delad placering.</p>
 ${standings.map(r=>`<p${r.isYou?' class="notice"':''}><strong>${r.rank}. ${esc(r.name)}${r.isYou?' (du)':''}</strong> · •••• ${esc(r.last_four)} · ${r.score}/20</p>`).join('')}</section>
 <div class="actions"><button id="again">Spela igen</button><a class="button outline" href="/">Gå till VDK:s startsida</a></div>`);
 click('again',start);
}
async function quizAdmin(message=''){
 const {profiles,resultCount}=await api('/admin/profiles');
 show(`<h1>Administrera cupquizet</h1>
 <p role="status">${esc(message)}</p>
 <section class="card"><h2>Resultattavla</h2>
 <p>${resultCount===0?'Resultattavlan är tom.':resultCount+' registrerade resultat.'}</p>
 ${resultCount?'<button class="outline" id="reset-leaderboard">Nollställ resultattavlan</button>':''}
 <p><a href="/#/admin">Till VDK:s administration</a></p></section>
 <section class="card"><h2>Quizprofiler</h2>
 ${profiles.length?profiles.map(p=>`<p><strong>${esc(p.name)}</strong> · •••• ${esc(p.last_four)} <button class="outline" id="remove-${p.id}">Ta bort ${esc(p.name)}</button></p>`).join(''):'<p>Inga quizprofiler kvar.</p>'}
 </section>`);
 if(resultCount)click('reset-leaderboard',async()=>{
  if(!window.confirm('Ta bort alla resultat från cupquizets resultattavla? Quizprofilerna finns kvar.'))return;
  await api('/admin/reset-leaderboard',{confirm:true});
  await quizAdmin('Resultattavlan har nollställts.');
 });
 for(const p of profiles)click('remove-'+p.id,async()=>{
  if(!window.confirm(`Ta bort quizprofilen och resultatet för ${p.name}, nummer som slutar på ${p.last_four}?`))return;
  await api('/admin/remove-profile',{id:p.id,name:p.name,lastFour:p.last_four});
  await quizAdmin(`Quizprofilen för ${p.name} har tagits bort.`);
 });
}
(async()=>{
 try{
  if(location.hash==='#quiz-admin'&&base===''){await quizAdmin();return;}
  if(token){try{await start();return;}catch(error){if(![401,410].includes(error.status))throw error;sessionStorage.removeItem(key);token='';}}
  await intro();
 }catch(error){show('<h1>Cupquizet kunde inte laddas</h1>');report(error);}
})();
