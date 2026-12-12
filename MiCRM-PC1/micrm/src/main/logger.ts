import fs from 'node:fs';
import path from 'node:path';

/** Registro de errores a archivo con rotación simple (app.log → app.1.log al superar el límite). */
export class Logger {
  constructor(private dir: string, private maxBytes = 1_000_000) { try { fs.mkdirSync(dir, { recursive: true }); } catch { /* sin registro, pero la app sigue */ } }
  private file() { return path.join(this.dir, 'app.log'); }
  write(level: 'info' | 'warn' | 'error', msg: string, extra?: unknown) {
    try {
      const f = this.file();
      if (fs.existsSync(f) && fs.statSync(f).size > this.maxBytes) fs.renameSync(f, path.join(this.dir, 'app.1.log'));
      const detail = extra instanceof Error ? ` | ${extra.stack ?? extra.message}` : extra ? ` | ${String(extra)}` : '';
      // nunca se registran claves ni contenido de chats: solo mensajes técnicos
      fs.appendFileSync(f, `${new Date().toISOString()} [${level}] ${msg.slice(0, 500)}${detail.slice(0, 2000)}\n`);
    } catch { /* el registro nunca debe romper la app */ }
  }
  error(msg: string, e?: unknown) { this.write('error', msg, e); }
  info(msg: string) { this.write('info', msg); }
}
