/** Proveedores de IA (Gemini y compatibles con OpenAI como NVIDIA). Solo usa fetch: sirve en Electron y en el móvil. */
export type ProviderId = 'gemini' | 'nvidia';
export interface AIConfig { provider: ProviderId; apiKey: string; model: string; baseUrl?: string }
export interface ChatMsg { role: 'user' | 'assistant'; content: string }

export const DEFAULT_BASE: Record<ProviderId, string> = {
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  nvidia: 'https://integrate.api.nvidia.com/v1'
};

export class AIError extends Error { constructor(msg: string, public status?: number) { super(msg); } }

const base = (c: Pick<AIConfig, 'provider' | 'baseUrl'>) => (c.baseUrl?.trim() || DEFAULT_BASE[c.provider]).replace(/\/+$/, '');

async function http(url: string, init: RequestInit, key: string, timeoutMs = 60000): Promise<any> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal });
    const text = await res.text();
    if (!res.ok) {
      let detail = text.slice(0, 300);
      try { const j = JSON.parse(text); detail = j.error?.message ?? j.detail ?? j.title ?? j.message ?? detail; } catch { /* texto plano */ }
      detail = String(detail).split(key).join('***');
      const hint = res.status === 401 || res.status === 403 ? ' Revisa que la clave sea válida y tenga permiso de inferencia/chat.' : res.status === 429 ? ' Límite de uso alcanzado; espera un momento.' : '';
      throw new AIError(`El proveedor respondió ${res.status}: ${detail}.${hint}`, res.status);
    }
    try { return JSON.parse(text); } catch { throw new AIError('Respuesta no válida del proveedor'); }
  } catch (e: any) {
    if (e instanceof AIError) throw e;
    if (e?.name === 'AbortError') throw new AIError('Tiempo de espera agotado. Revisa tu conexión.');
    throw new AIError('No se pudo conectar: ' + String(e?.message ?? e).split(key).join('***'));
  } finally { clearTimeout(t); }
}

export async function listModels(c: Omit<AIConfig, 'model'>): Promise<string[]> {
  if (!c.apiKey) throw new AIError('Falta la clave API');
  if (c.provider === 'gemini') {
    const j = await http(`${base(c)}/models?pageSize=200`, { headers: { 'x-goog-api-key': c.apiKey } }, c.apiKey);
    return (j.models ?? []).filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
      .map((m: any) => String(m.name).replace(/^models\//, '')).sort();
  }
  const j = await http(`${base(c)}/models`, { headers: { Authorization: `Bearer ${c.apiKey}` } }, c.apiKey);
  return (j.data ?? []).map((m: any) => String(m.id)).sort();
}

export async function chat(c: AIConfig, system: string, msgs: ChatMsg[], opts: { json?: boolean } = {}): Promise<string> {
  if (!c.apiKey) throw new AIError('Falta la clave API');
  if (!c.model) throw new AIError('Elige un modelo');
  if (c.provider === 'gemini') {
    const body: any = { systemInstruction: { parts: [{ text: system }] },
      contents: msgs.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })) };
    if (opts.json) body.generationConfig = { responseMimeType: 'application/json' };
    const j = await http(`${base(c)}/models/${encodeURIComponent(c.model)}:generateContent`,
      { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': c.apiKey }, body: JSON.stringify(body) }, c.apiKey);
    const out = (j.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('');
    if (!out) throw new AIError('Gemini no devolvió texto' + (j.promptFeedback?.blockReason ? ` (bloqueado: ${j.promptFeedback.blockReason})` : ''));
    return out;
  }
  const j = await http(`${base(c)}/chat/completions`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.apiKey}` },
    body: JSON.stringify({ model: c.model, temperature: 0.2, max_tokens: 1024,
      messages: [{ role: 'system', content: system }, ...msgs] }) }, c.apiKey);
  const out = j.choices?.[0]?.message?.content;
  if (!out) throw new AIError('El modelo no devolvió texto');
  return String(out);
}

/** Prueba real: una consulta mínima (listar modelos no basta; a veces lista pero no responde). */
export async function testConnection(c: AIConfig): Promise<string> {
  const r = await chat(c, 'Responde solo con la palabra OK.', [{ role: 'user', content: 'Prueba de conexión' }]);
  return r.trim().slice(0, 80);
}
