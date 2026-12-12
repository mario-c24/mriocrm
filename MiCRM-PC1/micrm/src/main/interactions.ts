import type Database from 'better-sqlite3';
import { z } from 'zod';

export const INTERACTION_KINDS = ['nota', 'llamada', 'correo', 'reunion', 'mensaje'] as const;
export const InteractionInput = z.object({
  kind: z.enum(INTERACTION_KINDS),
  summary: z.string().trim().min(1, 'Escribe un resumen').max(2000),
  occurred_at: z.string().regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/, 'Fecha no válida').optional()
});
export interface Interaction { id: number; client_id: number; kind: typeof INTERACTION_KINDS[number]; summary: string; occurred_at: string }

export class InteractionService {
  constructor(private db: Database.Database) {}
  add(clientId: number, input: unknown, actor = 'usuario'): Interaction {
    const d = InteractionInput.parse(input);
    if (!this.db.prepare('SELECT 1 FROM clients WHERE id=? AND deleted_at IS NULL').get(clientId)) throw new Error('Cliente no encontrado');
    return this.db.transaction(() => {
      const r = this.db.prepare(`INSERT INTO interactions(client_id, kind, summary, occurred_at) VALUES (?,?,?,COALESCE(?, strftime('%Y-%m-%dT%H:%M:%fZ','now')))`)
        .run(clientId, d.kind, d.summary, d.occurred_at ?? null);
      const id = Number(r.lastInsertRowid);
      this.db.prepare('INSERT INTO audit_log(actor,action,entity,entity_id,detail) VALUES (?,?,?,?,?)').run(actor, 'interaction', 'client', clientId, d.kind);
      this.db.prepare(`UPDATE clients SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`).run(clientId);
      return this.db.prepare('SELECT id, client_id, kind, summary, occurred_at FROM interactions WHERE id=?').get(id) as Interaction;
    })();
  }
  list(clientId: number, limit = 100): Interaction[] {
    return this.db.prepare('SELECT id, client_id, kind, summary, occurred_at FROM interactions WHERE client_id=? ORDER BY occurred_at DESC, id DESC LIMIT ?').all(clientId, limit) as Interaction[];
  }
  remove(id: number) {
    const r = this.db.prepare('DELETE FROM interactions WHERE id=?').run(id);
    if (r.changes === 0) throw new Error('Interacción no encontrada');
  }
  countSince(isoDate: string): number {
    return (this.db.prepare('SELECT COUNT(*) n FROM interactions WHERE occurred_at >= ?').get(isoDate) as any).n;
  }
}
