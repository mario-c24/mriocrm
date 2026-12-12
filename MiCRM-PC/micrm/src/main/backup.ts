import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';

export function sha256(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** Copia consistente con la API de backup de SQLite (válida con la BD en uso). */
export async function createBackup(db: Database.Database, root: string, label = 'manual') {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(root, 'Backups', `${stamp}_${label}`);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'crm.sqlite');
  await db.backup(file);
  const manifest = { app: 'MiCRM', createdAt: new Date().toISOString(), label, files: { 'crm.sqlite': sha256(file) } };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return { dir, manifest };
}

export function verifyBackup(dir: string): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  try {
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    for (const [f, h] of Object.entries<string>(m.files)) {
      const p = path.join(dir, f);
      if (!fs.existsSync(p)) errors.push(`Falta ${f}`);
      else if (sha256(p) !== h) errors.push(`Hash distinto en ${f}`);
    }
    const db = new Database(path.join(dir, 'crm.sqlite'), { readonly: true });
    const r = db.pragma('integrity_check', { simple: true });
    db.close();
    if (r !== 'ok') errors.push(`integrity_check: ${r}`);
  } catch (e: any) { errors.push(e.message); }
  return { ok: errors.length === 0, errors };
}

export function listBackups(root: string): string[] {
  const d = path.join(root, 'Backups');
  return fs.existsSync(d) ? fs.readdirSync(d).filter(n => fs.existsSync(path.join(d, n, 'manifest.json'))).sort().reverse() : [];
}

/** Restaura: verifica, guarda copia de seguridad previa de la BD actual y reemplaza. Requiere BD cerrada. */
export function restoreBackup(dir: string, root: string): void {
  const v = verifyBackup(dir);
  if (!v.ok) throw new Error('Respaldo dañado: ' + v.errors.join('; '));
  const target = path.join(root, 'Database', 'crm.sqlite');
  if (fs.existsSync(target)) fs.copyFileSync(target, path.join(root, 'Backups', `pre-restore_${Date.now()}.sqlite`));
  for (const ext of ['-wal', '-shm']) fs.rmSync(target + ext, { force: true });
  fs.copyFileSync(path.join(dir, 'crm.sqlite'), target);
}
