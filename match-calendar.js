export const calendarLevels=['Pojkar röd','Flickor röd','H5','H4','H3','H2','D3','D2','D1','HJ17','DJ17','HJ18 JAS','DJ18 JAS','DM','Lilla VM'];
export const normalizeSearch=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export const arenaGroup='Karlstads Innebandyarena';
const groupAliases=[arenaGroup,'Karlstad Innebandy Arena','Karlstad Innebandyarena','KIA','Karlstad IBA'];
export const arenaCourts=[
 {name:'AllOffice Arena',ids:[1552],aliases:['All Office Arena','Allofficearenan']},
 {name:'ASP Arena',ids:[1587,3117],aliases:['ASP arenan','ASP hallen']},
 {name:'Klubbhuset Arena',ids:[1551,3118],aliases:['Klubbhusetarenan','Klubbhuset hallen']}
];
function closeWord(a,b){if(a.length<4||Math.abs(a.length-b.length)>1)return false;let i=0,j=0,n=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++n>1)return false;if(a.length>=b.length)i++;if(b.length>=a.length)j++;}return n+(i<a.length||j<b.length?1:0)<=1;}
export function textMatches(value,query){const v=normalizeSearch(value),q=normalizeSearch(query);if(!q)return true;if(v.includes(q)||v.replaceAll(' ','').includes(q.replaceAll(' ','')))return true;const words=v.split(' ');return q.split(' ').every(t=>words.some(w=>w.startsWith(t)||closeWord(t,w)));}
export function courtFor(venue,id){return arenaCourts.find(c=>c.ids.includes(Number(id))||[c.name,...c.aliases].some(a=>normalizeSearch(a)===normalizeSearch(venue)));}
export function venueMatches(venue,query,id){const c=courtFor(venue,id);return textMatches([venue,...(c?[c.name,...c.aliases,...groupAliases]:[])].join(' '),query);}
export function calendarLevel(name=''){
 if(/Lilla\s*VM/i.test(name))return 'Lilla VM';if(/\bDM\b|distriktsm[aä]sterskap/i.test(name))return 'DM';
 if(/juniorallsvenskan|\bJAS\b/i.test(name)){if(/DJ|dam|flick/i.test(name))return 'DJ18 JAS';if(/HJ|herr|pojk/i.test(name))return 'HJ18 JAS';return '';}
 if(/(?:Pojkar|Pojk).*Röd/i.test(name))return 'Pojkar röd';if(/(?:Flickor|Flick).*Röd/i.test(name))return 'Flickor röd';
 const h=name.match(/Herrar\s+Division\s+([2-5])\b|\bH([2-5])\b/i),d=name.match(/Damer\s+Division\s+([1-3])\b|\bD([1-3])\b/i);
 if(h)return 'H'+(h[1]||h[2]);if(d)return 'D'+(d[1]||d[2]);if(/(?:Herrjunior|HJ)\s*17\b/i.test(name))return 'HJ17';if(/(?:Damjunior|DJ)\s*17\b/i.test(name))return 'DJ17';return '';
}
export function allowedCalendarSeries(name=''){return !!calendarLevel(name)&&(!/SIBF/i.test(name)||/juniorallsvenskan|\bJAS\b/i.test(name));}
export function calendarRange(date,period='day'){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Välj ett giltigt datum.');const d=new Date(date+'T12:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==date)throw Error('Välj ett giltigt datum.');
 if(!['day','week'].includes(period))throw Error('Välj dag eller vecka.');if(period==='day')return {from:date,to:date};d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);const from=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);return {from,to:d.toISOString().slice(0,10)};
}
export const seriesColors={H2:['#2563eb','#dbeafe','#173c78'],H3:['#15803d','#dcfce7','#14532d'],H4:['#c2410c','#ffedd5','#7c2d12'],H5:['#7c3aed','#ede9fe','#4c1d95'],D1:['#0369a1','#e0f2fe','#0c4a6e'],D2:['#be185d','#fce7f3','#831843'],D3:['#a16207','#fef9c3','#713f12'],'HJ18 JAS':['#b91c1c','#fee2e2','#7f1d1d'],'DJ18 JAS':['#9d174d','#fce7f3','#831843'],DM:['#a16207','#fef3c7','#78350f'],'Lilla VM':['#0f766e','#ccfbf1','#134e4a']};
export function colorStyle(level){const [line,bg,ink]=seriesColors[level]||['#64748b','#e2e8f0','#1e293b'];return `--series-color:${line};--series-bg:${bg};--series-ink:${ink}`;}
export function matchSearch(m,q){return venueMatches(m.venue,q,m.venueId)||[m.home,m.away,m.competition,...(m.referees||[])].some(value=>textMatches(value,q));}
export function searchSuggestions(data,query){
 if(!normalizeSearch(query))return [];const options=[{value:arenaGroup,label:arenaGroup,kind:'Alla tre hallar',search:[...groupAliases,...arenaCourts.map(c=>c.name)].join(' ')}];
 for(const c of arenaCourts)options.push({value:c.name,label:c.name,kind:arenaGroup,search:[c.name,...c.aliases,...groupAliases].join(' ')});
 const halls=new Set([...(data.searchOptions?.venues||[]),...data.matches.map(m=>m.venue)].filter(Boolean));for(const name of halls)if(!courtFor(name))options.push({value:name,label:name,kind:'Hall',search:name});
 const refs=new Set([...(data.searchOptions?.referees||[]),...data.matches.flatMap(m=>m.referees||[])]);for(const name of refs)options.push({value:name,label:name,kind:'Domare',search:name});
 const teams=new Set(data.matches.flatMap(m=>[m.home,m.away]));for(const name of teams)if(name)options.push({value:name,label:name,kind:'Lag',search:name});
 return options.filter(o=>textMatches(o.search,query)).sort((a,b)=>Number(normalizeSearch(b.label).startsWith(normalizeSearch(query)))-Number(normalizeSearch(a.label).startsWith(normalizeSearch(query)))||a.label.localeCompare(b.label,'sv')).slice(0,12);
}
