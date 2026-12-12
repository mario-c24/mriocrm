import { ClientInput } from '../main/clients';
import { CLIENT_STATUSES, type Client, type Interaction, type ChatRow } from '../shared/types';
import { InteractionInput } from '../main/interactions';
import { listModels, testConnection, type AIConfig, type ProviderId } from '../shared/ai';
import { runAssistant, executeProposal, type ClientsPort, type Proposal } from '../shared/assistant';
import type { Api, AiParams, PublicAIConfig } from './api';

/** Versión del teléfono: datos en el propio dispositivo (no se sincronizan con la PC). */
const K = 'micrm.clients', KC = 'micrm.ai', KI = 'micrm.interactions', KH = 'micrm.chat';
const loadI = (): Interaction[] => { try { return JSON.parse(localStorage.getItem(KI) ?? '[]'); } catch { return []; } };
const loadH = (): ChatRow[] => { try { return JSON.parse(localStorage.getItem(KH) ?? '[]'); } catch { return []; } };
const now = () => new Date().toISOString();
const load = (): (Client & { deleted?: boolean })[] => { try { return JSON.parse(localStorage.getItem(K) ?? '[]'); } catch { return []; } };
const save = (a: unknown[]) => localStorage.setItem(K, JSON.stringify(a));
type Stored = { provider: ProviderId; model: string; baseUrl?: string; keys: Partial<Record<ProviderId, string>> };
const cfg = (): Stored => { try { return JSON.parse(localStorage.getItem(KC) ?? ''); } catch { return { provider: 'gemini', model: '', keys: {} }; } };

const port: ClientsPort = {
  list: (o = {}) => {
    const q = o.search?.trim().toLowerCase();
    return load().filter(c => !c.deleted && (!o.status || c.status === o.status) &&
      (!q || [c.name, c.company, c.email, c.phone].some(v => v?.toLowerCase().includes(q)))).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  },
  get: id => load().find(c => c.id === id && !c.deleted) ?? null,
  create: input => {
    const d = ClientInput.parse(input); const all = load(); const t = now();
    const c: Client = { id: all.reduce((m, x) => Math.max(m, x.id), 0) + 1, name: d.name, company: d.company ?? null, email: d.email ?? null, phone: d.phone ?? null,
      status: d.status, tags: [...new Set(d.tags.map(x => x.toLowerCase()))].sort(), notes: d.notes ?? null, next_followup: d.next_followup ?? null, created_at: t, updated_at: t };
    save([...all, c]); return c;
  },
  update: (id, input) => {
    const d = ClientInput.parse(input); const all = load(); const i = all.findIndex(c => c.id === id && !c.deleted);
    if (i < 0) throw new Error('Cliente no encontrado');
    all[i] = { ...all[i], name: d.name, company: d.company ?? null, email: d.email ?? null, phone: d.phone ?? null, status: d.status,
      tags: [...new Set(d.tags.map(x => x.toLowerCase()))].sort(), notes: d.notes ?? null, next_followup: d.next_followup ?? null, updated_at: now() };
    save(all); return all[i];
  },
  pendingFollowups: today => load().filter(c => !c.deleted && c.next_followup && c.next_followup <= today).sort((a, b) => a.next_followup!.localeCompare(b.next_followup!))
};
const resolve = (o: Partial<AiParams> = {}): AIConfig => { const s = cfg(); const provider = o.provider ?? s.provider;
  return { provider, apiKey: o.apiKey?.trim() || s.keys[provider] || '', model: o.model ?? s.model, baseUrl: (o.baseUrl ?? s.baseUrl) || undefined }; };
const pub = (): PublicAIConfig => { const s = cfg(); return { provider: s.provider, model: s.model, baseUrl: s.baseUrl ?? '', canEncrypt: false, hasKey: { gemini: !!s.keys.gemini, nvidia: !!s.keys.nvidia } }; };
const pending = new Map<string, Proposal>();
const nope = () => Promise.reject(new Error('No disponible en el teléfono'));

export const localApi: Api = {
  mobile: true,
  listClients: async f => port.list(f) as Client[], createClient: async d => port.create(d) as Client, updateClient: async (id, d) => port.update(id, d) as Client,
  removeClient: async id => {
    if (!window.confirm('¿Eliminar este cliente?')) return { cancelled: true };
    save(load().map(c => c.id === id ? { ...c, deleted: true } : c)); return { cancelled: false };
  },
  stats: async () => {
    const l = port.list() as Client[]; const by: Record<string, number> = {}; for (const s of CLIENT_STATUSES) { const n = l.filter(c => c.status === s).length; if (n) by[s] = n; }
    const today = now().slice(0, 10); const [y, m] = today.split('-').map(Number);
    const monthly = Array.from({ length: 6 }, (_, k) => { const d = new Date(Date.UTC(y, m - 1 - (5 - k), 1)); const ym = d.toISOString().slice(0, 7);
      return { month: ym, count: l.filter(c => c.created_at.startsWith(ym)).length }; });
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    return { byStatus: by, followups: port.pendingFollowups(today) as Client[], total: l.length,
      overdue: l.filter(c => c.next_followup && c.next_followup < today).length, monthly,
      recent: [...l].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 8).map(c => ({ at: c.updated_at, action: c.created_at === c.updated_at ? 'create' : 'update', client: c.name, detail: c.name })),
      interactions30: loadI().filter(i => i.occurred_at >= since).length };
  },
  peers: async id => { const c = port.get(id) as Client | null; if (!c?.company?.trim()) return [];
    return (port.list() as Client[]).filter(x => x.id !== id && x.company?.trim().toLowerCase() === c.company!.trim().toLowerCase()); },
  interactions: async cid => loadI().filter(i => i.client_id === cid).sort((a, b) => b.occurred_at.localeCompare(a.occurred_at) || b.id - a.id),
  addInteraction: async (cid, input) => { const d = InteractionInput.parse(input); if (!port.get(cid)) throw new Error('Cliente no encontrado'); const all = loadI();
    const it: Interaction = { id: all.reduce((m, x) => Math.max(m, x.id), 0) + 1, client_id: cid, kind: d.kind, summary: d.summary, occurred_at: d.occurred_at ?? now() };
    localStorage.setItem(KI, JSON.stringify([...all, it])); return it; },
  removeInteraction: async id => { localStorage.setItem(KI, JSON.stringify(loadI().filter(i => i.id !== id))); return true; },
  aiHistory: async () => loadH(), aiClearHistory: async () => { localStorage.removeItem(KH); return true; },
  storage: nope, openFolder: nope, createBackup: nope, listBackups: nope, restoreBackup: nope,
  aiConfig: async () => pub(),
  aiSave: async p => { const s = cfg(); if (p.apiKey?.trim()) s.keys[p.provider] = p.apiKey.trim(); s.provider = p.provider; s.model = p.model; s.baseUrl = p.baseUrl?.trim() || undefined;
    localStorage.setItem(KC, JSON.stringify(s)); return pub(); },
  aiClearKey: async p => { const s = cfg(); delete s.keys[p]; localStorage.setItem(KC, JSON.stringify(s)); return pub(); },
  aiModels: p => listModels(resolve(p)), aiTest: p => testConnection(resolve(p)),
  aiChat: async (text, history) => { const r = await runAssistant(resolve(), history, text, port);
    const h = loadH(); const t = now(); const nid = h.reduce((m, x) => Math.max(m, x.id), 0);
    localStorage.setItem(KH, JSON.stringify([...h, { id: nid + 1, role: 'user', content: text, created_at: t }, { id: nid + 2, role: 'assistant', content: r.reply, created_at: t }].slice(-120)));
    return { reply: r.reply, proposals: r.proposals.map(p => { const id = crypto.randomUUID(); pending.set(id, p); return { id, summary: p.summary }; }) }; },
  aiConfirm: async id => { const p = pending.get(id); if (!p) throw new Error('La acción venció o ya se ejecutó'); pending.delete(id); return executeProposal(p, port); },
  aiReject: async id => { pending.delete(id); return true; },
  openKeyPage: async t => { window.open(t === 'gemini-key' ? 'https://aistudio.google.com/apikey' : 'https://build.nvidia.com/', '_blank'); return true; }
};
