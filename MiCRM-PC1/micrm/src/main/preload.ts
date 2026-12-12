import { contextBridge, ipcRenderer } from 'electron';

const CHANNELS = ['clients:list','clients:create','clients:update','clients:remove','dashboard:stats',
  'storage:info','storage:openFolder','backup:create','backup:list','backup:restore',
  'ai:getConfig','ai:saveConfig','ai:clearKey','ai:listModels','ai:test','ai:chat','ai:confirm','ai:reject','app:openExternal',
  'clients:peers','interactions:list','interactions:add','interactions:remove','ai:history','ai:clearHistory'] as const;

contextBridge.exposeInMainWorld('micrm', {
  invoke: (channel: string, payload?: unknown) => {
    if (!(CHANNELS as readonly string[]).includes(channel)) return Promise.resolve({ ok: false, error: 'Canal no permitido' });
    return ipcRenderer.invoke(channel, payload);
  }
});
