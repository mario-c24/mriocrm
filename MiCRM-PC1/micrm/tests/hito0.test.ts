import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { ensureStructure } from '../src/main/storage';
import { openDatabase } from '../src/main/db';
import { ClientService } from '../src/main/clients';
import { ChatStore } from '../src/main/chat';
import { InteractionService } from '../src/main/interactions';
import { Logger } from '../src/main/logger';

let root: string; let db: ReturnType<typeof openDatabase>;
beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'micrm-h0-')); ensureStructure(root); db = openDatabase(root); });
afterEach(() => { try { db.close(); } catch { /* cerrada */ } fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); });

describe('historial de chat persistente', () => {
  it('guarda en orden, sobrevive a reabrir la base y se puede borrar', () => {
    const c = new ChatStore(db); c.add('user', 'hola'); c.add('assistant', '¡Hola!');
    db.close(); db = openDatabase(root);
    const h = new ChatStore(db).history();
    expect(h.map(m => [m.role, m.content])).toEqual([['user', 'hola'], ['assistant', '¡Hola!']]);
    new ChatStore(db).clear(); expect(new ChatStore(db).history()).toHaveLength(0);
  });
  it('limita y separa conversaciones', () => {
    const c = new ChatStore(db); for (let i = 0; i < 10; i++) c.add('user', 'm' + i); c.add('user', 'otro', 'proyecto-1');
    expect(c.history(3).map(m => m.content)).toEqual(['m7', 'm8', 'm9']); expect(c.history(10, 'proyecto-1')).toHaveLength(1);
  });
});

describe('interacciones y ficha de cliente', () => {
  it('agrega, lista (más reciente primero), valida y audita', () => {
    const cs = new ClientService(db); const is = new InteractionService(db); const a = cs.create({ name: 'Ana' });
    is.add(a.id, { kind: 'llamada', summary: 'Pidió cotización', occurred_at: '2026-12-01' });
    is.add(a.id, { kind: 'nota', summary: 'Prefiere WhatsApp', occurred_at: '2026-12-05' });
    expect(is.list(a.id).map(i => i.kind)).toEqual(['nota', 'llamada']);
    expect(() => is.add(a.id, { kind: 'x', summary: 'a' })).toThrow(); expect(() => is.add(a.id, { kind: 'nota', summary: '  ' })).toThrow();
    expect(() => is.add(9999, { kind: 'nota', summary: 'a' })).toThrow(/no encontrado/);
    expect(cs.recentActivity(5)[0]).toMatchObject({ action: 'interaction', client: 'Ana' });
  });
  it('se borran con el cliente y se pueden eliminar', () => {
    const cs = new ClientService(db); const is = new InteractionService(db); const a = cs.create({ name: 'Ana' });
    const i = is.add(a.id, { kind: 'nota', summary: 'x' }); is.remove(i.id); expect(is.list(a.id)).toHaveLength(0);
    expect(() => is.remove(i.id)).toThrow();
    is.add(a.id, { kind: 'nota', summary: 'y' }); db.prepare('DELETE FROM clients WHERE id=?').run(a.id);
    expect(db.prepare('SELECT COUNT(*) n FROM interactions').get()).toEqual({ n: 0 });
  });
  it('empresas relacionadas sin distinguir mayúsculas ni eliminados', () => {
    const cs = new ClientService(db); const a = cs.create({ name: 'Ana', company: 'Acme SRL' });
    const b = cs.create({ name: 'Beto', company: ' acme srl ' }); const c = cs.create({ name: 'Cora', company: 'Acme SRL' }); cs.create({ name: 'Dora', company: 'Otra' });
    cs.remove(c.id); expect(cs.peers(a.id).map(x => x.name)).toEqual(['Beto']); expect(cs.peers(b.id).map(x => x.name)).toEqual(['Ana']);
    expect(cs.peers(cs.create({ name: 'Sin empresa' }).id)).toEqual([]);
  });
});

describe('estadísticas del panel', () => {
  it('altas por mes con meses vacíos y atrasados', () => {
    const cs = new ClientService(db); cs.create({ name: 'A', next_followup: '2026-12-01' }); cs.create({ name: 'B', next_followup: '2026-12-20' });
    db.prepare(`UPDATE clients SET created_at='2026-10-15T10:00:00.000Z' WHERE name='A'`).run();
    const m = cs.monthlyNew(4, '2026-12-12');
    expect(m.map(x => x.month)).toEqual(['2026-09', '2026-10', '2026-11', '2026-12']); expect(m.map(x => x.count)).toEqual([0, 1, 0, 1]);
    expect(cs.overdueCount('2026-12-12')).toBe(1);
  });
  it('cruza el cambio de año', () => { expect(new ClientService(db).monthlyNew(3, '2027-01-10').map(x => x.month)).toEqual(['2026-11', '2026-12', '2027-01']); });
});

describe('registro de errores', () => {
  it('escribe, rota por tamaño y nunca lanza', () => {
    const lg = new Logger(path.join(root, 'Logs'), 300);
    for (let i = 0; i < 12; i++) lg.error('falla ' + i, new Error('boom'));
    expect(fs.existsSync(path.join(root, 'Logs', 'app.1.log'))).toBe(true);
    expect(fs.readFileSync(path.join(root, 'Logs', 'app.log'), 'utf8')).toContain('[error]');
    fs.writeFileSync(path.join(root, 'archivo.txt'), 'x'); // un archivo no puede ser carpeta: el registro falla en silencio
    expect(() => new Logger(path.join(root, 'archivo.txt', 'Logs')).error('x')).not.toThrow();
  });
});
