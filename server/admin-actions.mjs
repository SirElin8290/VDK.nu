export function canGrantAdmin(user, ownerEmail) {
  return !!ownerEmail && user.roles.includes('ADMIN') && user.email.toLowerCase() === ownerEmail.trim().toLowerCase();
}

export function reactivateMembership(db, id, season, admin, fail, transaction, audit) {
  const membership = db.prepare('SELECT m.*,u.password_hash FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.id=? AND m.season=?').get(id, season);
  if (!membership) fail(404, 'Medlemskapet hittades inte.');
  if (membership.status !== 'expired') fail(409, 'Endast avslutade medlemskap kan återaktiveras.');
  if (!membership.paid || !membership.approved_at || !membership.password_hash || membership.category === 'business') fail(409, 'Återaktivering kräver ett tidigare godkänt och betalt medlemskap med aktiverat konto.');
  transaction(db, () => {
    db.prepare("UPDATE memberships SET status='active' WHERE id=?").run(membership.id);
    audit(db, admin.id, 'membership_reactivated', membership.id);
  });
}

export function grantAdmin(db, id, admin, ownerEmail, season, fail, transaction, audit) {
  if (!canGrantAdmin(admin, ownerEmail)) fail(403, 'Endast kontoägaren kan utse administratörer.');
  if (id === admin.id) fail(400, 'Ändra inte din egen behörighet här.');
  if (!db.prepare('SELECT id FROM users WHERE id=?').get(id)) fail(404, 'Användaren hittades inte.');
  if (!db.prepare("SELECT 1 FROM memberships WHERE user_id=? AND season=? AND status='active' AND paid=1").get(id, season)) fail(409, 'Ett aktivt och betalt medlemskap krävs.');
  transaction(db, () => {
    const result = db.prepare("INSERT OR IGNORE INTO roles VALUES (?,'ADMIN')").run(id);
    if (result.changes) audit(db, admin.id, 'role_ADMIN', id);
  });
}

// Remove account-owned rows and their dependent files/records in one transaction.
// Discover foreign keys so uploads and future dependent tables are cleaned as well.
function eraseApplicant(db, userId) {
  const quote = value => '"'+value.replaceAll('"','""')+'"';
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'").all().map(row => ({name:row.name,columns:db.prepare('PRAGMA table_info('+quote(row.name)+')').all(),keys:db.prepare('PRAGMA foreign_key_list('+quote(row.name)+')').all()}));
  const visited = new Set();
  function remove(table, row) {
    const key=table.name+':'+row.__erase_rowid;
    if(visited.has(key))return;
    visited.add(key);
    for(const child of tables)for(const fk of child.keys.filter(f=>f.table===table.name)) {
      const target=fk.to||table.columns.find(c=>c.pk)?.name;
      if(row[target]==null)continue;
      const column=child.columns.find(c=>c.name===fk.from);
      if(!column.notnull&&!column.pk&&child.name!=='audit') {
        db.prepare('UPDATE '+quote(child.name)+' SET '+quote(fk.from)+'=NULL WHERE '+quote(fk.from)+'=?').run(row[target]);
      } else for(const dependent of db.prepare('SELECT rowid AS __erase_rowid,* FROM '+quote(child.name)+' WHERE '+quote(fk.from)+'=?').all(row[target]))remove(child,dependent);
    }
    db.prepare('DELETE FROM '+quote(table.name)+' WHERE rowid=?').run(row.__erase_rowid);
  }
  // Some activity tables intentionally do not declare a foreign key.
  for(const table of tables)if(table.columns.some(c=>c.name==='user_id')&&!table.keys.some(k=>k.from==='user_id'&&k.table==='users')) {
    for(const row of db.prepare('SELECT rowid AS __erase_rowid,* FROM '+quote(table.name)+' WHERE user_id=?').all(userId))remove(table,row);
  }
  const membershipIds=db.prepare('SELECT id FROM memberships WHERE user_id=?').all(userId);
  for(const {id} of membershipIds)db.prepare("DELETE FROM audit WHERE target_id=? AND action IN ('payment_verified','membership_approved','membership_rejected','membership_closed','membership_reactivated','business_gift_confirmed')").run(id);
  const users=tables.find(t=>t.name==='users');
  remove(users,db.prepare('SELECT rowid AS __erase_rowid,* FROM users WHERE id=?').get(userId));
}

export function rejectMembership(db, id, season, admin, fail, transaction, audit) {
  const membership = db.prepare('SELECT * FROM memberships WHERE id=? AND season=?').get(id, season);
  if (!membership) fail(404, 'Ansökan hittades inte.');
  if (membership.user_id === admin.id || db.prepare("SELECT 1 FROM roles WHERE user_id=? AND role='ADMIN'").get(membership.user_id)) fail(400, 'Administratörskonton kan inte raderas genom en medlemsansökan.');
  if (membership.status !== 'pending') fail(409, 'Endast väntande ansökningar kan avslås.');
  transaction(db, () => eraseApplicant(db,membership.user_id));
}
