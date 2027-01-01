const milestones=[
  ['2026','2026','VDK grundas','Värmlands Domarkollektiv startar som en oberoende ideell förening för gemenskap, utveckling och trygghet för domare. Det exakta bildandedatumet är ännu inte fastställt i underlaget.'],
  ['2026-10-04','4 oktober 2026','VDK:s webbplats och medlemstjänst','Webbplatsen och Mina sidor byggs upp. Regelgeneratorn får också en plats på sajten.'],
  ['2026-12-01','1 december 2026','Julmatchen öppnar','VDK lanserar sin första adventskalender med 24 luckor, julrim och innebandyfrågor.'],
  ['2026-12-12','12 december 2026','VDK möter domare och publik i Karlstad','Vid träffen i Karlstad Innebandyarena tillkommer sex nya medlemmar. Lotteriet ger omkring 5 000 kr till föreningen.'],
  ['2027-01-01','1 januari 2027','Julmatchen går till arkivet','Adventstävlingen är avslutad. Ingen deltagare svarade på alla 24 frågor.']
 ];
const julmatchen="24 luckor med julrim, julklappstips och innebandyfrågor. Tävlingen är avslutad. Ingen deltagare svarade på alla 24 frågor. Besked om tävlingens utfall kommer separat.";

export function canReadVdkHistory(db,user,ownerAdminEmail){
 if(!user?.roles?.includes('ADMIN'))return false;
 if(ownerAdminEmail&&user.email?.trim().toLowerCase()===ownerAdminEmail.trim().toLowerCase())return true;
 const matches=db.prepare("SELECT u.id,u.name FROM users u JOIN roles r ON r.user_id=u.id WHERE r.role='ADMIN'").all().filter(account=>account.name.trim().toLocaleLowerCase('sv-SE')==='alfred särnehed');
 return matches.length===1&&matches[0].id===user.id;
}

export function vdkHistory(){return {milestones,julmatchen};}
