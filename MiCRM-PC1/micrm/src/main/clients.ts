import type Database from 'better-sqlite3';
import { z } from 'zod';
import { CLIENT_STATUSES, type Client } from '../shared/types';

export const ClientInput = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(200),
  company: z.string().trim().max(200).nullish(),
  email: z.string().trim().email('Correo no válido').max(200).nullish().or(z.literal('').transform(() => null)),
  phone: z.string().trim().max(50).nullish(),
  status: z.enum(CLIENT_STATUSES).default('nuevo'),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  notes: z.string().max(5000).nullish(),
  next_followup: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha AAAA-MM-DD').nullish()
});
export type ClientInputT = z.input<typeof ClientInput>;

export class ClientService {
  constructor(private db: Database.Database) {}

  private audit(actor: string, action: string, id: number | null, detail?: string) {
    this.db.prepare('INSERT INTO audit_log(actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?)')
      .run(actor, action, 'client', id, detail ?? null);
  }
  private hydrate(row: any): Client {
    const tags = this.db.prepare('SELECT tag FROM client_tags WHERE client_id=? ORDER BY tag').all(row.id).map((t: any) => t.tag);
    const { deleted_at, ...rest } = row;
    return { ...rest, tags };
  }

  create(input: unknown, actor = 'usuario'): Client {
    const d = ClientInput.parse(input);
    return this.db.transaction(() => {
      const r = this.db.prepare(`INSERT INTO clients(name,company,email,phone,status,notes,next_followup) VALUES (?,?,?,?,?,?,?)`)
        .run(d.name, d.company ?? null, d.email ?? null, d.phone ?? null, d.status, d.notes ?? null, d.next_followup ?? null);
      const id = Number(r.lastInsertRowid);
      this.setTags(id, d.tags);
      this.audit(actor, 'create', id, d.name);
      return this.get(id)!;
    })();
  }

  update(id: number, input: unknown, actor = 'usuario'): Client {
    const d = ClientInput.parse(input);
    return this.db.transaction(() => {
      const r = this.db.prepare(`UPDATE clients SET name=?,company=?,email=?,phone=?,status=?,notes=?,next_followup=?,
        updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND deleted_at IS NULL`)
        .run(d.name, d.company ?? null, d.email ?? null, d.phone ?? null, d.status, d.notes ?? null, d.next_followup ?? null, id);
      if (r.changes === 0) throw new Error('Cliente no encontrado');
      this.setTags(id, d.tags);
      this.audit(actor, 'update', id, d.name);
      return this.get(id)!;
    })();
  }

  private setTags(id: number, tags: string[]) {
    this.db.prepare('DELETE FROM client_tags WHERE client_id=?').run(id);
    const ins = this.db.prepare('INSERT OR IGNORE INTO client_tags(client_id,tag) VALUES (?,?)');
    for (const t of tags) ins.run(id, t.toLowerCase());
  }

  get(id: number): Client | null {
    const row = this.db.prepare('SELECT * FROM clients WHERE id=? AND deleted_at IS NULL').get(id);
    return row ? this.hydrate(row) : null;
  }

  list(opts: { search?: string; status?: string; tag?: string } = {}): Client[] {
    const where = ['c.deleted_at IS NULL']; const args: any[] = [];
    if (opts.search?.trim()) {
      const q = `%${opts.search.trim().replace(/[\\%_]/g, m => '\\' + m)}%`;
      where.push(`(c.name LIKE ? ESCAPE '\\' OR c.company LIKE ? ESCAPE '\\' OR c.email LIKE ? ESCAPE '\\' OR c.phone LIKE ? ESCAPE '\\')`);
      args.push(q, q, q, q);
    }
    if (opts.status) { where.push('c.status = ?'); args.push(opts.status); }
    if (opts.tag) { where.push('EXISTS (SELECT 1 FROM client_tags t WHERE t.client_id=c.id AND t.tag=?)'); args.push(opts.tag.toLowerCase()); }
    const rows = this.db.prepare(`SELECT c.* FROM clients c WHERE ${where.join(' AND ')} ORDER BY c.updated_at DESC, c.id DESC`).all(...args);
    return rows.map(r => this.hydrate(r));
  }

  /** Borrado lógico (recuperable); la confirmación se exige en la capa de UI/IPC. */
  remove(id: number, actor = 'usuario'): void {
    const r = this.db.prepare(`UPDATE clients SET deleted_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND deleted_at IS NULL`).run(id);
    if (r.changes === 0) throw new Error('Cliente no encontrado');
    this.audit(actor, 'delete', id);
  }

  pendingFollowups(today: string): Client[] {
    const rows = this.db.prepare(`SELECT * FROM clients WHERE deleted_at IS NULL AND next_followup IS NOT NULL AND next_followup <= ? ORDER BY next_followup`).all(today);
    return rows.map(r => this.hydrate(r));
  }

  countByStatus(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const r of this.db.prepare('SELECT status, COUNT(*) n FROM clients WHERE deleted_at IS NULL GROUP BY status').all() as any[]) out[r.status] = r.n;
    return out;
  }

  /** Clientes nuevos por mes (últimos n meses, incluyendo el actual; meses sin altas = 0). */
  monthlyNew(months: number, today = new Date().toISOString().slice(0, 10)): { month: string; count: number }[] {
    const [y, m] = today.split('-').map(Number); const out: { month: string; count: number }[] = [];
    for (let i = months - 1; i >= 0; i--) { const d = new Date(Date.UTC(y, m - 1 - i, 1)); out.push({ month: d.toISOString().slice(0, 7), count: 0 }); }
    const rows = this.db.prepare(`SELECT substr(created_at,1,7) ym, COUNT(*) n FROM clients WHERE deleted_at IS NULL AND substr(created_at,1,7) >= ? GROUP BY ym`).all(out[0].month) as any[];
    for (const r of rows) { const o = out.find(x => x.month === r.ym); if (o) o.count = r.n; }
    return out;
  }

  /** Actividad reciente (altas, cambios, bajas e interacciones) con el nombre del cliente. */
  recentActivity(limit = 8): { at: string; action: string; client: string | null; detail: string | null }[] {
    return this.db.prepare(`SELECT a.at, a.action, c.name AS client, a.detail FROM audit_log a LEFT JOIN clients c ON c.id = a.entity_id AND a.entity='client'
      WHERE a.entity='client' ORDER BY a.id DESC LIMIT ?`).all(limit) as any;
  }

  overdueCount(today: string): number {
    return (this.db.prepare('SELECT COUNT(*) n FROM clients WHERE deleted_at IS NULL AND next_followup IS NOT NULL AND next_followup < ?').get(today) as any).n;
  }

  /** Otros contactos de la misma empresa (comparación sin distinguir mayúsculas). */
  peers(id: number): Client[] {
    const c = this.get(id); if (!c?.company?.trim()) return [];
    const rows = this.db.prepare('SELECT * FROM clients WHERE deleted_at IS NULL AND id<>? AND lower(trim(company)) = lower(trim(?)) ORDER BY name LIMIT 20').all(id, c.company);
    return rows.map(r => this.hydrate(r));
  }
}
