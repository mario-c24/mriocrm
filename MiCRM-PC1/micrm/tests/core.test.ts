import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { ensureStructure, safeJoin, moduleSizes, FOLDERS } from '../src/main/storage';
import { openDatabase as realOpen } from '../src/main/db';
import { ClientService } from '../src/main/clients';
import { createBackup, verifyBackup, restoreBackup, listBackups } from '../src/main/backup';

let root: string;
// Windows no deja borrar un archivo SQLite abierto: se cierran todas las conexiones antes de limpiar.
const opened: ReturnType<typeof realOpen>[] = [];
const openDatabase = (r: string) => { const d = realOpen(r); opened.push(d); return d; };
beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'micrm-')); ensureStructure(root); });
afterEach(() => {
  for (const d of opened.splice(0)) { try { d.close(); } catch { /* ya cerrada */ } }
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe('almacenamiento', () => {
  it('crea toda la estructura de carpetas', () => {
    for (const f of FOLDERS) expect(fs.statSync(path.join(root, f)).isDirectory()).toBe(true);
  });
  it('bloquea path traversal', () => {
    expect(() => safeJoin(root, '..', 'etc')).toThrow();
    expect(() => safeJoin(root, 'Documents/../../x')).toThrow();
    expect(safeJoin(root, 'Documents', 'a.pdf').startsWith(root)).toBe(true);
  });
  it('calcula tamaño por módulo', () => {
    fs.writeFileSync(path.join(root, 'Documents/General/a.txt'), 'x'.repeat(100));
    expect(moduleSizes(root).Documents).toBe(100);
  });
});

describe('base de datos y clientes', () => {
  it('migra una sola vez (idempotente)', () => {
    openDatabase(root).close();
    const db = openDatabase(root);
    expect(db.prepare('SELECT COUNT(*) n FROM schema_migrations').get()).toEqual({ n: 2 });
  });
  it('CRUD, etiquetas, filtros y auditoría', () => {
    const s = new ClientService(openDatabase(root));
    const a = s.create({ name: 'Pedro', email: 'p@x.com', tags: ['VIP', 'vip', 'mayorista'], status: 'activo' });
    expect(a.tags).toEqual(['mayorista', 'vip']);
    s.create({ name: 'Ana', company: 'Acme' });
    expect(s.list({ search: 'acme' }).map(c => c.name)).toEqual(['Ana']);
    expect(s.list({ status: 'activo' })).toHaveLength(1);
    expect(s.list({ tag: 'VIP' })).toHaveLength(1);
    s.update(a.id, { name: 'Pedro P.', status: 'recurrente', tags: [] });
    expect(s.get(a.id)!.tags).toEqual([]);
    s.remove(a.id);
    expect(s.get(a.id)).toBeNull();
    expect(s.list()).toHaveLength(1);
  });
  it('valida entradas y resiste inyección SQL', () => {
    const s = new ClientService(openDatabase(root));
    expect(() => s.create({ name: '   ' })).toThrow();
    expect(() => s.create({ name: 'X', email: 'no-es-correo' })).toThrow();
    expect(() => s.create({ name: 'X', status: 'hack' as any })).toThrow();
    s.create({ name: "Robert'); DROP TABLE clients;--" });
    expect(s.list({ search: "'; DROP TABLE clients;--" })).toHaveLength(0);
    expect(s.list()).toHaveLength(1);
  });
  it('seguimientos pendientes', () => {
    const s = new ClientService(openDatabase(root));
    s.create({ name: 'A', next_followup: '2026-12-01' }); s.create({ name: 'B', next_followup: '2027-01-01' });
    expect(s.pendingFollowups('2026-12-10').map(c => c.name)).toEqual(['A']);
  });
});

describe('copias de seguridad', () => {
  it('respalda con la BD en uso, verifica y restaura', async () => {
    const db = openDatabase(root); const s = new ClientService(db);
    s.create({ name: 'Antes' });
    const { dir } = await createBackup(db, root);
    expect(verifyBackup(dir).ok).toBe(true);
    expect(listBackups(root)).toHaveLength(1);
    s.create({ name: 'Despues' }); db.close();
    restoreBackup(dir, root);
    const s2 = new ClientService(openDatabase(root));
    expect(s2.list().map(c => c.name)).toEqual(['Antes']);
  });
  it('detecta respaldo corrupto', async () => {
    const db = openDatabase(root);
    const { dir } = await createBackup(db, root);
    fs.appendFileSync(path.join(dir, 'crm.sqlite'), 'basura');
    const v = verifyBackup(dir);
    expect(v.ok).toBe(false);
    expect(() => restoreBackup(dir, root)).toThrow(/dañado/);
  });
});

import { AIConfigStore } from '../src/main/aiconfig';
describe('configuración de IA', () => {
  const box = { available: () => true, encrypt: (s: string) => Buffer.from('ENC:' + s.split('').reverse().join('')), decrypt: (b: Buffer) => b.toString().slice(4).split('').reverse().join('') };
  it('cifra la clave, no la expone y la recupera solo internamente', () => {
    const st = new AIConfigStore(root, box);
    st.save({ provider: 'nvidia', model: 'm', apiKey: 'nvapi-SECRETA' });
    expect(fs.readFileSync(path.join(root, 'Config/ai.json'), 'utf8')).not.toContain('nvapi-SECRETA');
    expect(JSON.stringify(st.getPublic())).not.toContain('SECRETA'); expect(st.getPublic().hasKey).toEqual({ gemini: false, nvidia: true });
    expect(st.resolve().apiKey).toBe('nvapi-SECRETA');
    st.save({ provider: 'nvidia', model: 'm2' }); expect(st.resolve().apiKey).toBe('nvapi-SECRETA'); // guardar sin clave no la borra
    st.clearKey('nvidia'); expect(st.getPublic().hasKey.nvidia).toBe(false);
  });
  it('si no se puede cifrar, no guarda en texto plano', () => {
    const st = new AIConfigStore(root, { ...box, available: () => false });
    expect(() => st.save({ provider: 'gemini', model: 'm', apiKey: 'AIza123' })).toThrow(/no se guardará en texto plano/);
  });
});
