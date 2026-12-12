import { describe, it, expect, beforeEach } from 'vitest';
class LS { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } }
let localApi: any;
beforeEach(async () => { (globalThis as any).localStorage = new LS(); (globalThis as any).window = { confirm: () => true, open: () => null }; localApi = (await import('../src/renderer/localApi')).localApi; });
describe('versión del teléfono (almacenamiento local)', () => {
  it('crea, busca, edita, elimina y valida', async () => {
    const a = await localApi.createClient({ name: 'Rosa', email: 'r@x.com', tags: ['VIP'], status: 'activo' });
    await localApi.createClient({ name: 'Tomás', next_followup: '2020-01-01' });
    expect((await localApi.listClients({ search: 'rosa' })).map((c: any) => c.name)).toEqual(['Rosa']);
    expect((await localApi.stats()).followups).toHaveLength(1);
    await localApi.updateClient(a.id, { name: 'Rosa M.', status: 'recurrente', tags: [] });
    expect((await localApi.listClients({ status: 'recurrente' }))[0].name).toBe('Rosa M.');
    await localApi.removeClient(a.id); expect(await localApi.listClients()).toHaveLength(1);
    await expect(localApi.createClient({ name: ' ' })).rejects.toThrow();
  });
  it('guarda la configuración de IA y no devuelve la clave', async () => {
    const c = await localApi.aiSave({ provider: 'gemini', model: 'm', apiKey: 'AIzaX' });
    expect(c.hasKey.gemini).toBe(true); expect(JSON.stringify(c)).not.toContain('AIzaX');
  });
});
