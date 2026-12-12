import fs from 'node:fs';
import path from 'node:path';
import type { AIConfig, ProviderId } from '../shared/ai';

export interface SecretBox { available(): boolean; encrypt(s: string): Buffer; decrypt(b: Buffer): string }
interface Stored { provider: ProviderId; model: string; baseUrl?: string; keys: Partial<Record<ProviderId, string>> /* base64 cifrado */ }
export interface PublicAIConfig { provider: ProviderId; model: string; baseUrl: string; hasKey: Record<ProviderId, boolean>; canEncrypt: boolean }

/** Guarda la configuración de IA. Las claves van cifradas (DPAPI en Windows vía safeStorage); nunca en texto plano. */
export class AIConfigStore {
  constructor(private root: string, private box: SecretBox) {}
  private file() { return path.join(this.root, 'Config', 'ai.json'); }
  private read(): Stored {
    try { return JSON.parse(fs.readFileSync(this.file(), 'utf8')); } catch { return { provider: 'gemini', model: '', keys: {} }; }
  }
  getPublic(): PublicAIConfig {
    const s = this.read();
    return { provider: s.provider, model: s.model, baseUrl: s.baseUrl ?? '', canEncrypt: this.box.available(),
      hasKey: { gemini: !!s.keys.gemini, nvidia: !!s.keys.nvidia } };
  }
  save(p: { provider: ProviderId; model: string; baseUrl?: string; apiKey?: string }) {
    if (!['gemini', 'nvidia'].includes(p.provider)) throw new Error('Proveedor no válido');
    const s = this.read();
    if (p.baseUrl && !/^https?:\/\/[^\s]+$/.test(p.baseUrl)) throw new Error('La URL base no es válida');
    if (p.apiKey?.trim()) {
      if (!this.box.available()) throw new Error('Este equipo no permite cifrar la clave; no se guardará en texto plano.');
      s.keys[p.provider] = this.box.encrypt(p.apiKey.trim()).toString('base64');
    }
    s.provider = p.provider; s.model = p.model; s.baseUrl = p.baseUrl?.trim() || undefined;
    fs.mkdirSync(path.dirname(this.file()), { recursive: true });
    fs.writeFileSync(this.file(), JSON.stringify(s, null, 2));
  }
  clearKey(provider: ProviderId) { const s = this.read(); delete s.keys[provider]; fs.writeFileSync(this.file(), JSON.stringify(s, null, 2)); }
  /** Solo para uso interno del proceso principal. */
  resolve(overrides: Partial<AIConfig> = {}): AIConfig {
    const s = this.read(); const provider = overrides.provider ?? s.provider;
    const enc = s.keys[provider];
    const apiKey = overrides.apiKey ?? (enc ? this.box.decrypt(Buffer.from(enc, 'base64')) : '');
    return { provider, apiKey, model: overrides.model ?? s.model, baseUrl: overrides.baseUrl ?? s.baseUrl };
  }
}
