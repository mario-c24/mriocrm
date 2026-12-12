import fs from 'node:fs';
import path from 'node:path';

/** Estructura de carpetas de MiCRM (sección 4 de la especificación). */
export const FOLDERS = [
  'Database', 'AI_Memory/Knowledge', 'AI_Memory/Documents_Index', 'AI_Memory/Context',
  'Documents/Clients', 'Documents/Sales', 'Documents/Invoices', 'Documents/General', 'Images',
  'Communications/Telegram', 'Communications/Future_Integrations',
  'Calls/Transcriptions', 'Calls/Summaries',
  'Reports', 'Backups', 'Config', 'Security', 'Automation', 'Logs', 'Exports', 'Manifest'
] as const;

export function ensureStructure(root: string): void {
  for (const f of FOLDERS) fs.mkdirSync(path.join(root, f), { recursive: true });
}

/** Resuelve una ruta relativa dentro de root; lanza error si intenta salir (path traversal). */
export function safeJoin(root: string, ...parts: string[]): string {
  const base = path.resolve(root);
  const target = path.resolve(base, ...parts);
  if (target !== base && !target.startsWith(base + path.sep)) throw new Error('Ruta fuera de la carpeta de MiCRM');
  return target;
}

export function dirSize(dir: string): number {
  let total = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) total += dirSize(p);
    else if (e.isFile()) total += fs.statSync(p).size;
  }
  return total;
}

/** Tamaño por carpeta de primer nivel (módulo). */
export function moduleSizes(root: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of fs.readdirSync(root, { withFileTypes: true })) {
    if (e.isDirectory()) out[e.name] = dirSize(path.join(root, e.name));
  }
  return out;
}
