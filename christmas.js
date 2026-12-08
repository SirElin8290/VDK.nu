// Decoration is only displayed in December, Swedish local time.
if(new Intl.DateTimeFormat('en',{timeZone:'Europe/Stockholm',month:'numeric'}).format(new Date())==='12'){
 const hat='<svg class="christmas-hat" viewBox="0 0 90 65" aria-hidden="true"><path d="M15 48Q24 8 53 9Q73 8 79 32L65 30Q59 18 51 24L60 48Z" fill="#c93838"/><path d="M12 46Q35 39 61 46L61 57Q35 50 12 57Z" fill="#fff7e8" stroke="#dacbb3"/><circle cx="78" cy="33" r="9" fill="#fff7e8"/></svg>';
 document.querySelectorAll('.brand').forEach(el=>el.insertAdjacentHTML('beforeend',hat));
 const stars=document.createElement('div');stars.className='christmas-stars';stars.setAttribute('aria-hidden','true');stars.innerHTML=Array.from({length:22},(_,i)=>`<span class="${i<7?'hanging-star':'glitter-star'}" style="--x:${[2,97,8,92,17,82,50,4,95,11,88,24,76,36,64,6,94,15,85,32,68,48][i]}%;--y:${[18,28,47,63,12,16,5,75,82,32,40,89,74,8,92,55,14,95,53,65,35,97][i]}%;--size:${i<7?24+i%3*8:8+i%4*3}px;--delay:${-i*.7}s">${i%3===0?'✧':'✦'}</span>`).join('');document.body.append(stars);
 const baubles=document.createElement('div');baubles.className='christmas-baubles';baubles.setAttribute('aria-hidden','true');
 baubles.innerHTML=[[3,22,25],[95,32,28],[3,51,23],[95,67,26]].map(([x,y,size])=>`<i class="christmas-bauble" style="--x:${x}%;--y:${y}%;--size:${size}px"></i>`).join('');document.body.append(baubles);
}

