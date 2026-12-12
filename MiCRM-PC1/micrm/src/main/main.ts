import { app, BrowserWindow, ipcMain, dialog, shell, session, safeStorage } from 'electron';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { ensureStructure, moduleSizes } from './storage';
import { openDatabase } from './db';
import { ClientService } from './clients';
import { createBackup, listBackups, verifyBackup, restoreBackup } from './backup';
import { AIConfigStore } from './aiconfig';
import { ChatStore } from './chat';
import { InteractionService } from './interactions';
import { Logger } from './logger';
import { listModels, testConnection, type ProviderId } from '../shared/ai';
import { runAssistant, executeProposal, type Proposal } from '../shared/assistant';
import type Database from 'better-sqlite3';

let db: Database.Database;
let clients: ClientService;
let root: string;
let aiStore: AIConfigStore;
let chatStore: ChatStore;
let interactions: InteractionService;
let log: Logger | undefined;
let mainWin: BrowserWindow | null = null;
const pending = new Map<string, Proposal>(); // acciones propuestas por la IA, a la espera de confirmación

/** Instalación y datos separados: la carpeta de datos vive fuera del programa. */
function resolveRoot(): string {
  const pointer = path.join(app.getPath('userData'), 'location.json');
  try {
    const p = JSON.parse(fs.readFileSync(pointer, 'utf8')).root;
    if (typeof p === 'string' && fs.existsSync(p)) return p;
  } catch { /* primera ejecución */ }
  const base = process.env.LOCALAPPDATA ?? app.getPath('userData');
  return path.join(base, 'MiCRM');
}

function createWindow() {
  const win = mainWin = new BrowserWindow({
    width: 1280, height: 800, minWidth: 980, minHeight: 640, show: false,
    backgroundColor: '#05100f', title: 'MiCRM', icon: path.join(__dirname, '..', '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true
    }
  });
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { mainWin = null; });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  if (process.env.VITE_DEV_URL) win.loadURL(process.env.VITE_DEV_URL);
  else win.loadFile(path.join(__dirname, '..', '..', 'dist-ui', 'index.html'));
}

const handle = <T extends z.ZodTypeAny>(ch: string, schema: T, fn: (a: z.infer<T>) => unknown | Promise<unknown>) =>
  ipcMain.handle(ch, async (_e, raw) => {
    try { return { ok: true, data: await fn(schema.parse(raw)) }; }
    catch (err: any) {
      if (!(err instanceof z.ZodError)) log?.error(`IPC ${ch}`, err);
      return { ok: false, error: err instanceof z.ZodError ? err.issues.map(i => i.message).join('; ') : String(err.message ?? err) };
    }
  });

function registerIpc() {
  const none = z.undefined().or(z.null());
  handle('clients:list', z.object({ search: z.string().max(200).optional(), status: z.string().max(40).optional(), tag: z.string().max(40).optional() }).optional().default({}),
    a => clients.list(a));
  handle('clients:create', z.unknown(), a => clients.create(a));
  handle('clients:update', z.object({ id: z.number().int().positive(), data: z.unknown() }), a => clients.update(a.id, a.data));
  handle('clients:remove', z.object({ id: z.number().int().positive() }), async a => {
    const c = clients.get(a.id); if (!c) throw new Error('Cliente no encontrado');
    const r = await dialog.showMessageBox({ type: 'warning', buttons: ['Cancelar', 'Eliminar'], defaultId: 0, cancelId: 0,
      title: 'Eliminar cliente', message: `¿Eliminar a "${c.name}"?`, detail: 'Se puede recuperar desde la base de datos; se registra en la auditoría.' });
    if (r.response !== 1) return { cancelled: true };
    clients.remove(a.id); return { cancelled: false };
  });

  const Prov = z.enum(['gemini', 'nvidia']);
  handle('ai:getConfig', none, () => aiStore.getPublic());
  handle('ai:saveConfig', z.object({ provider: Prov, model: z.string().max(200), baseUrl: z.string().max(300).optional(), apiKey: z.string().max(500).optional() }), a => { aiStore.save(a); return aiStore.getPublic(); });
  handle('ai:clearKey', z.object({ provider: Prov }), a => { aiStore.clearKey(a.provider as ProviderId); return aiStore.getPublic(); });
  handle('ai:listModels', z.object({ provider: Prov, baseUrl: z.string().max(300).optional(), apiKey: z.string().max(500).optional() }),
    a => listModels(aiStore.resolve({ provider: a.provider, baseUrl: a.baseUrl || undefined, apiKey: a.apiKey?.trim() || undefined })));
  handle('ai:test', z.object({ provider: Prov, model: z.string().max(200), baseUrl: z.string().max(300).optional(), apiKey: z.string().max(500).optional() }),
    a => testConnection(aiStore.resolve({ provider: a.provider, model: a.model, baseUrl: a.baseUrl || undefined, apiKey: a.apiKey?.trim() || undefined })));
  handle('ai:chat', z.object({ text: z.string().min(1).max(4000), history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) })).max(20) }), async a => {
    const r = await runAssistant(aiStore.resolve(), a.history, a.text, clients);
    chatStore.add('user', a.text); chatStore.add('assistant', r.reply);
    return { reply: r.reply, proposals: r.proposals.map(p => { const id = crypto.randomUUID(); pending.set(id, p); setTimeout(() => pending.delete(id), 15 * 60_000); return { id, summary: p.summary }; }) };
  });
  handle('ai:confirm', z.object({ id: z.string().uuid() }), async a => {
    const p = pending.get(a.id); if (!p) throw new Error('La acción venció o ya se ejecutó');
    pending.delete(a.id); return executeProposal(p, clients);
  });
  handle('ai:reject', z.object({ id: z.string().uuid() }), a => { pending.delete(a.id); return true; });
  handle('app:openExternal', z.object({ target: z.enum(['gemini-key', 'nvidia-key']) }), async a => {
    await shell.openExternal(a.target === 'gemini-key' ? 'https://aistudio.google.com/apikey' : 'https://build.nvidia.com/'); return true;
  });
  handle('dashboard:stats', none, () => {
    const today = new Date().toISOString().slice(0, 10);
    return {
      byStatus: clients.countByStatus(), followups: clients.pendingFollowups(today), total: clients.list().length,
      overdue: clients.overdueCount(today), monthly: clients.monthlyNew(6, today), recent: clients.recentActivity(8),
      interactions30: interactions.countSince(new Date(Date.now() - 30 * 86400000).toISOString())
    };
  });
  handle('clients:peers', z.object({ id: z.number().int().positive() }), a => clients.peers(a.id));
  handle('interactions:list', z.object({ clientId: z.number().int().positive() }), a => interactions.list(a.clientId));
  handle('interactions:add', z.object({ clientId: z.number().int().positive(), data: z.unknown() }), a => interactions.add(a.clientId, a.data));
  handle('interactions:remove', z.object({ id: z.number().int().positive() }), a => { interactions.remove(a.id); return true; });
  handle('ai:history', none, () => chatStore.history(60));
  handle('ai:clearHistory', none, () => { chatStore.clear(); return true; });
  handle('storage:info', none, () => {
    const modules = moduleSizes(root);
    return { root, modules, totalBytes: Object.values(modules).reduce((a, b) => a + b, 0) };
  });
  handle('storage:openFolder', none, async () => { const e = await shell.openPath(root); if (e) throw new Error(e); return true; });
  handle('backup:create', none, async () => (await createBackup(db, root, 'manual')).manifest);
  handle('backup:list', none, () => listBackups(root).map(n => ({ name: n, ...verifyBackup(path.join(root, 'Backups', n)) })));
  handle('backup:restore', z.object({ name: z.string().regex(/^[\w.\-]+$/) }), async a => {
    const dir = path.join(root, 'Backups', a.name);
    const v = verifyBackup(dir); if (!v.ok) throw new Error('Respaldo dañado: ' + v.errors.join('; '));
    const r = await dialog.showMessageBox({ type: 'warning', buttons: ['Cancelar', 'Restaurar y reiniciar'], defaultId: 0, cancelId: 0,
      title: 'Restaurar respaldo', message: 'Se reemplazarán los datos actuales por este respaldo.', detail: 'Antes se guarda una copia de los datos actuales.' });
    if (r.response !== 1) return { cancelled: true };
    db.close(); restoreBackup(dir, root); app.relaunch(); app.exit(0); return { cancelled: false };
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit(); // ya hay una MiCRM abierta: evita que dos copias compitan por la base de datos
else app.on('second-instance', () => { if (mainWin) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); } });

if (gotLock) app.whenReady().then(() => {
  root = resolveRoot(); ensureStructure(root);
  log = new Logger(path.join(root, 'Logs'));
  process.on('uncaughtException', e => log?.error('uncaughtException', e));
  process.on('unhandledRejection', e => log?.error('unhandledRejection', e as any));
  log.info(`MiCRM ${app.getVersion()} iniciada`);
  db = openDatabase(root); clients = new ClientService(db); chatStore = new ChatStore(db); interactions = new InteractionService(db);
  aiStore = new AIConfigStore(root, { available: () => safeStorage.isEncryptionAvailable(), encrypt: s => safeStorage.encryptString(s), decrypt: b => safeStorage.decryptString(b) });
  // CSP y cero permisos por defecto
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  session.defaultSession.webRequest.onHeadersReceived((d, cb) => cb({ responseHeaders: { ...d.responseHeaders,
    'Content-Security-Policy': ["default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"] } }));
  registerIpc(); createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { try { db?.close(); } catch { /* ya cerrada */ } });
