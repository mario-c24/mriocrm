import type { Client, StorageInfo, Stats, Interaction, ChatRow } from '../shared/types';
import type { ChatMsg, ProviderId } from '../shared/ai';
import { localApi } from './localApi';

export interface PublicAIConfig { provider: ProviderId; model: string; baseUrl: string; hasKey: Record<ProviderId, boolean>; canEncrypt: boolean }
export interface ChatReply { reply: string; proposals: { id: string; summary: string }[] }
export interface AiParams { provider: ProviderId; model: string; baseUrl?: string; apiKey?: string }
export interface Api {
  mobile: boolean;
  listClients(f?: { search?: string; status?: string }): Promise<Client[]>;
  createClient(d: unknown): Promise<Client>;
  updateClient(id: number, d: unknown): Promise<Client>;
  removeClient(id: number): Promise<{ cancelled: boolean }>;
  stats(): Promise<Stats>;
  peers(id: number): Promise<Client[]>;
  interactions(clientId: number): Promise<Interaction[]>; addInteraction(clientId: number, d: unknown): Promise<Interaction>; removeInteraction(id: number): Promise<boolean>;
  aiHistory(): Promise<ChatRow[]>; aiClearHistory(): Promise<boolean>;
  storage(): Promise<StorageInfo>; openFolder(): Promise<boolean>;
  createBackup(): Promise<{ createdAt: string }>; listBackups(): Promise<{ name: string; ok: boolean; errors: string[] }[]>; restoreBackup(n: string): Promise<{ cancelled: boolean }>;
  aiConfig(): Promise<PublicAIConfig>; aiSave(p: AiParams): Promise<PublicAIConfig>; aiClearKey(p: ProviderId): Promise<PublicAIConfig>;
  aiModels(p: Omit<AiParams, 'model'>): Promise<string[]>; aiTest(p: AiParams): Promise<string>;
  aiChat(text: string, history: ChatMsg[]): Promise<ChatReply>; aiConfirm(id: string): Promise<string>; aiReject(id: string): Promise<boolean>;
  openKeyPage(t: 'gemini-key' | 'nvidia-key'): Promise<boolean>;
}

declare global { interface Window { micrm?: { invoke: (c: string, p?: unknown) => Promise<{ ok: boolean; data?: any; error?: string }> } } }
async function call<T>(ch: string, p?: unknown): Promise<T> {
  const r = await window.micrm!.invoke(ch, p);
  if (!r.ok) throw new Error(r.error ?? 'Error desconocido');
  return r.data as T;
}
const ipcApi: Api = {
  mobile: false,
  listClients: f => call('clients:list', f ?? {}), createClient: d => call('clients:create', d), updateClient: (id, data) => call('clients:update', { id, data }),
  removeClient: id => call('clients:remove', { id }), stats: () => call('dashboard:stats'), peers: id => call('clients:peers', { id }),
  interactions: clientId => call('interactions:list', { clientId }), addInteraction: (clientId, data) => call('interactions:add', { clientId, data }), removeInteraction: id => call('interactions:remove', { id }),
  aiHistory: () => call('ai:history'), aiClearHistory: () => call('ai:clearHistory'), storage: () => call('storage:info'), openFolder: () => call('storage:openFolder'),
  createBackup: () => call('backup:create'), listBackups: () => call('backup:list'), restoreBackup: name => call('backup:restore', { name }),
  aiConfig: () => call('ai:getConfig'), aiSave: p => call('ai:saveConfig', p), aiClearKey: provider => call('ai:clearKey', { provider }),
  aiModels: p => call('ai:listModels', p), aiTest: p => call('ai:test', p), aiChat: (text, history) => call('ai:chat', { text, history }),
  aiConfirm: id => call('ai:confirm', { id }), aiReject: id => call('ai:reject', { id }), openKeyPage: target => call('app:openExternal', { target })
};
/** En la PC (Electron) usa el proceso principal; en el teléfono (APK) usa almacenamiento local. */
export const api: Api = typeof window !== 'undefined' && window.micrm ? ipcApi : localApi;
