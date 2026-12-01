import catalog from '../data-catalogs/journey-2026-27.json' with {type:'json'};
import {allowedCalendarSeries,calendarRange} from '../match-calendar.js';
import {swedishDay} from '../cloudflare/availability.mjs';
const hallNames=new Map(catalog.halls.flatMap(h=>[h.id,...(h.aliases||[])].map(id=>[Number(id),h.name])));
export function calendarFeed(db,params,now){
 const date=params.get('date')||swedishDay(now),period=params.get('period')||'day',{from,to}=calendarRange(date,period);
 const snap=db.prepare('SELECT * FROM availability_snapshot WHERE id=1').get(),data=snap?JSON.parse(snap.data):null;
 const rows=(Array.isArray(data?.rows)?data.rows:[]).filter(m=>m.day>=from&&m.day<=to&&allowedCalendarSeries(m.competition)),known=new Set(rows.map(m=>String(m.id)));
 const geo=!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='stats_geography'").get();
 const query=geo?`SELECT m.*,g.venue_id,json_extract(v.data,'$.Name') hall FROM matches m LEFT JOIN stats_geography g ON g.match_id=cast(m.external_match_id AS INTEGER) LEFT JOIN stats_venues v ON v.id=g.venue_id WHERE m.starts_at>=? AND m.starts_at<? AND m.excluded=0 AND (g.in_scope=1 OR (g.match_id IS NULL AND m.regional_eligible=1))`:`SELECT m.* FROM matches m WHERE m.starts_at>=? AND m.starts_at<? AND m.excluded=0 AND m.regional_eligible=1`;
 const end=new Date(to+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+1);
 for(const m of db.prepare(query).all(from,end.toISOString().slice(0,10))){if(known.has(String(m.external_match_id))||!allowedCalendarSeries(m.competition_name))continue;known.add(String(m.external_match_id));rows.push({id:m.external_match_id,day:m.starts_at.slice(0,10),starts_at:m.starts_at,home:m.home,away:m.away,competition:m.competition_name,venue:m.hall||hallNames.get(m.venue_id)||'',venueId:m.venue_id,referees:db.prepare('SELECT name FROM match_referees WHERE match_id=?').all(m.id).map(r=>r.name),source_url:m.source_url,hasFinalResult:true});}
 const venues=[...new Set([...(data?.rows||[]).map(m=>m.venue),...catalog.halls.map(h=>h.name)])].filter(Boolean).sort((a,b)=>a.localeCompare(b,'sv'));
 const referees=[...new Set([...(data?.rows||[]).flatMap(m=>m.referees||[]),...db.prepare('SELECT DISTINCT name FROM match_referees').all().map(r=>r.name)])].filter(Boolean).sort((a,b)=>a.localeCompare(b,'sv'));
 return {date,period,from,to,matches:rows.sort((a,b)=>a.starts_at.localeCompare(b.starts_at)),searchOptions:{venues,referees},updatedAt:snap?.updated_at||null,complete:data?.version===3&&data.status==='complete'&&from>=data.from&&to<=data.to,loading:!!db.prepare('SELECT 1 FROM availability_plan').get(),window:data?{from:data.from,to:data.to}:null};
}
