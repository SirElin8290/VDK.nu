import test from 'node:test';import assert from 'node:assert/strict';
import {calendarRange,calendarLevel,allowedCalendarSeries,venueMatches,searchSuggestions,matchSearch,seriesColors} from '../match-calendar.js';
import {calendarFeed} from '../server/match-calendar.mjs';import {cloudStore} from './cloud-fixture.mjs';
import {startAvailability,runAvailability,availabilityResults,allowedCompetition} from '../cloudflare/availability.mjs';
test('calendar week follows Swedish Monday to Sunday through DST and year boundaries',()=>{
 assert.deepEqual(calendarRange('2026-03-29','week'),{from:'2026-03-23',to:'2026-03-29'});assert.deepEqual(calendarRange('2026-12-31','week'),{from:'2026-12-28',to:'2027-01-03'});assert.throws(()=>calendarRange('2026-02-31'));assert.throws(()=>calendarRange('2026-12-01','month'));
});
test('arena group search finds its courts, while court names do not select sibling courts',()=>{
 for(const name of ['AllOffice Arena','ASP Arena','Klubbhuset Arena'])assert(venueMatches(name,'kar'));
 assert(venueMatches('AllOffice Arena','All Office Arena'));assert(venueMatches('AllOffice Arena','Allofice Arena'));assert(!venueMatches('ASP Arena','Alloffice Arena'));assert(!venueMatches('Karlstad Sporthall','Karlstads Innebandyarena'));
 const data={matches:[],searchOptions:{referees:['Anders Leander','Alfred Särnehed'],venues:[]}};assert.equal(searchSuggestions(data,'kar').length,4);assert(searchSuggestions(data,'And Lea').some(o=>o.value==='Anders Leander'));assert(searchSuggestions(data,'sarnehed').some(o=>o.value==='Alfred Särnehed'));
 assert(!matchSearch({venue:'ASP Arena',referees:['Anders Svensson','Tim Leander']},'Anders Leander'));
});
test('calendar includes JAS and district cups, independently of withdrawal rules and senior colors',()=>{
 for(const name of ['Juniorallsvenskan E HJ18 (SIBF)','Juniorallsvenskan E DJ18','DM Herrjunior 18 Slutspel','DM Damer Grupp A','Lilla VM P13 Placeringsmatch']){assert(allowedCalendarSeries(name));assert(!allowedCompetition({Name:name,CompetitionTypeID:1}));}
 assert.equal(calendarLevel('DM Herrjunior 18 Slutspel'),'DM');assert.equal(calendarLevel('Juniorallsvenskan E HJ18'),'HJ18 JAS');assert.equal(calendarLevel('Juniorallsvenskan E DJ18'),'DJ18 JAS');assert(!allowedCalendarSeries('Damer Division 1 (SIBF)'));assert(!allowedCalendarSeries('Pojkar Blå 1'));
 assert.equal(new Set(['H2','H3','H4','H5','D1','D2','D3'].map(k=>seriesColors[k][0])).size,7);
});
test('week feed deduplicates matches and recovers hall names through verified geography',()=>{
 const db=cloudStore();try{
 const row={id:1,day:'2026-12-01',starts_at:'2026-12-01T18:00:00',competition:'Juniorallsvenskan E HJ18',venue:'AllOffice Arena',home:'A',away:'B',referees:['Anders Leander']};db.prepare('INSERT INTO availability_snapshot VALUES(1,?,?,?)').run('2026-12-01','now',JSON.stringify({version:3,from:'2026-11-30',to:'2026-12-30',status:'complete',rows:[row]}));
 for(const [id,date]of [[1,'2026-12-01'],[2,'2026-12-06'],[3,'2026-12-07'],[4,'2026-12-02']]){db.prepare("INSERT INTO matches(id,external_match_id,season,starts_at,home,away,level,source_url,competition_name) VALUES(?,?,'2026/27',?,'A','B','youth','https://stats.innebandy.se/','Juniorallsvenskan E HJ18')").run(id,String(id),date+'T18:00:00');db.prepare('INSERT INTO stats_geography VALUES(?,?,?,?)').run(id,1552,id===4?0:1,'test');}
 const feed=calendarFeed(db,new URLSearchParams('date=2026-12-01&period=week'),'2026-12-01');assert.equal(feed.matches.length,2);assert.equal(feed.matches[1].venue,'AllOffice Arena');assert.equal(feed.complete,true);assert.equal(feed.from,'2026-11-30');assert.equal(feed.to,'2026-12-06');assert.equal(calendarFeed(db,new URLSearchParams('date=2026-12-01'),'2026-12-01').matches.length,1);
 }finally{db.close();}
});
test('daily import discovers federal JAS and district tournaments but excludes out-of-area venues',async()=>{
 const db=cloudStore(),competitions={7:{CompetitionID:7,Name:'Herrar Division 2',CompetitionTypeID:1},8:{CompetitionID:8,Name:'Juniorallsvenskan E HJ18',CompetitionTypeID:1},9:{CompetitionID:9,Name:'DM Herrar Slutspel',CompetitionTypeID:2}};
 const matches=[{MatchID:1,CompetitionID:7,VenueID:1552,Venue:'AllOffice Arena',Referee1:'A',Referee2:'B',HasFinalResult:true},{MatchID:2,CompetitionID:8,VenueID:1552,Venue:'AllOffice Arena',Referee1:'A',Referee2:''},{MatchID:3,CompetitionID:8,VenueID:8,Venue:'Örebro',Referee1:'A',Referee2:'B'},{MatchID:4,CompetitionID:9,VenueID:1552,Venue:'AllOffice Arena',Referee1:'A',Referee2:'B'}].map(m=>({...m,MatchDateTime:'2026-12-01T18:00:00',HomeTeam:'A',AwayTeam:'B'}));
 const source={async get(path){if(path==='/seasons/44/federations/11/competitions')return [competitions[7]];if(path==='/seasons/44/federations/1/competitions')return [competitions[8]];if(path.endsWith('/11/tournaments'))return [{Name:'DM Herrar',CompetitionCategoryID:146}];if(path.endsWith('/1/tournaments'))return [];if(path.includes('/competitioncategories/'))return [competitions[9]];if(path.startsWith('/venues/'))return {Name:path.endsWith('1552')?'AllOffice Arena':'Örebro',City:path.endsWith('1552')?'Karlstad':'Örebro'};if(path.startsWith('/matches/'))return matches.find(m=>m.MatchID===Number(path.split('/').pop()));const id=Number(path.split('/')[2]);return path.endsWith('/matches')?matches.filter(m=>m.CompetitionID===id):competitions[id];}};
 const owner={db,sourceFactory:()=>source,ctx:{storage:{async setAlarm(){}}}};try{await startAvailability(owner,'2026-12-01');for(let i=0;i<5&&db.prepare('SELECT 1 FROM availability_plan').get();i++)await runAvailability(owner);const feed=calendarFeed(db,new URLSearchParams('date=2026-12-01&period=week'),'2026-12-01');assert.deepEqual(feed.matches.map(m=>m.id).sort(),[1,2,4]);assert.equal(feed.complete,true);assert.equal(availabilityResults(db,new URLSearchParams(),'2026-12-01').matches.length,0);assert.equal(JSON.parse(db.prepare('SELECT data FROM stats_venues WHERE id=1552').get().data).Name,'AllOffice Arena');}finally{db.close();}
});
