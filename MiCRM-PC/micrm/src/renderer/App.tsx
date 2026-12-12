import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api } from './api';
import { CLIENT_STATUSES, type Client, type StorageInfo } from '../shared/types';
import { AiSettings, Assistant, type Turn } from './AiPages';

type Page = 'panel' | 'clientes' | 'asistente' | 'ia' | 'almacenamiento';
const fmt = (b: number) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`;
const label = (s: string) => s.replace(/_/g, ' ');

export default function App() {
  const [page, setPage] = useState<Page>('panel');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (localStorage.getItem('theme') as any) ?? 'dark');
  const [toast, setToast] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('theme', theme); }, [theme]);
  const say = useCallback((m: string) => { setToast(m); setTimeout(() => setToast(''), 3200); }, []);
  const nav: [Page, string][] = [['panel', '▦ Panel'], ['clientes', '☺ Clientes'], ['asistente', '✦ Asistente'], ['ia', '⚙ Conexión IA'], ...(api.mobile ? [] : [['almacenamiento', '▤ Almacenamiento'] as [Page, string]])];
  return (
    <div className="app">
      <aside className="glass side" aria-label="Navegación">
        <div className="brand">MiCRM</div>
        {nav.map(([k, t]) => <button key={k} className={'nav' + (page === k ? ' on' : '')} aria-current={page === k} onClick={() => setPage(k)}>{t}</button>)}
        <div className="spacer" />
        <button className="nav" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '☀ Modo claro' : '☾ Modo oscuro'}</button>
        <div className="lbl" style={{ padding: '6px 12px' }}>por Mario. A. L. Crea</div>
      </aside>
      <main className="glass">
        <AnimatePresence mode="wait">
          <motion.div key={page} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .18 }}>
            {page === 'panel' && <Panel go={setPage} />}
            {page === 'clientes' && <Clients say={say} />}
            {page === 'asistente' && <Assistant say={say} goSettings={() => setPage('ia')} turns={turns} setTurns={setTurns} />}
            {page === 'ia' && <AiSettings say={say} />}
            {page === 'almacenamiento' && <Storage say={say} />}
          </motion.div>
        </AnimatePresence>
      </main>
      {toast && <div className="glass toast" role="status">{toast}</div>}
    </div>
  );
}

function Panel({ go }: { go: (p: Page) => void }) {
  const [s, setS] = useState<Awaited<ReturnType<typeof api.stats>> | null>(null);
  useEffect(() => { api.stats().then(setS).catch(() => setS(null)); }, []);
  if (!s) return <p className="sub">Cargando…</p>;
  return <>
    <h1>Panel</h1><p className="sub">Resumen de tu negocio. Los módulos de ventas, inventario y finanzas llegan en las próximas fases.</p>
    <div className="grid">
      <div className="glass card"><div className="num">{s.total}</div><div className="lbl">Clientes</div></div>
      <div className="glass card"><div className="num">{s.byStatus.activo ?? 0}</div><div className="lbl">Activos</div></div>
      <div className="glass card"><div className="num">{s.byStatus.potencial ?? 0}</div><div className="lbl">Potenciales</div></div>
      <div className="glass card"><div className="num">{s.followups.length}</div><div className="lbl">Seguimientos pendientes</div></div>
    </div>
    <h2>Seguimientos pendientes</h2>
    {s.followups.length === 0 ? <div className="empty">Sin seguimientos pendientes.</div> :
      <table><thead><tr><th>Cliente</th><th>Fecha</th><th>Estado</th></tr></thead><tbody>
        {s.followups.map(c => <tr key={c.id}><td>{c.name}</td><td>{c.next_followup}</td><td><span className="pill">{label(c.status)}</span></td></tr>)}
      </tbody></table>}
    <p><button className="btn pri" onClick={() => go('clientes')}>Ir a clientes</button></p>
  </>;
}

function Clients({ say }: { say: (m: string) => void }) {
  const [list, setList] = useState<Client[]>([]);
  const [q, setQ] = useState(''); const [st, setSt] = useState('');
  const [edit, setEdit] = useState<Partial<Client> | null>(null);
  const load = useCallback(() => { api.listClients({ search: q || undefined, status: st || undefined }).then(setList).catch(e => say(e.message)); }, [q, st, say]);
  useEffect(() => { const t = setTimeout(load, 150); return () => clearTimeout(t); }, [load]);
  const del = async (c: Client) => { try { const r = await api.removeClient(c.id); if (!r.cancelled) { say('Cliente eliminado'); load(); } } catch (e: any) { say(e.message); } };
  return <>
    <h1>Clientes</h1><p className="sub">Ficha, estado, etiquetas y seguimiento.</p>
    <div className="row">
      <input aria-label="Buscar" placeholder="Buscar por nombre, empresa, correo o teléfono" value={q} onChange={e => setQ(e.target.value)} />
      <select aria-label="Estado" value={st} onChange={e => setSt(e.target.value)}><option value="">Todos los estados</option>{CLIENT_STATUSES.map(s => <option key={s} value={s}>{label(s)}</option>)}</select>
      <button className="btn pri" onClick={() => setEdit({ status: 'nuevo', tags: [] })}>+ Nuevo cliente</button>
    </div>
    {list.length === 0 ? <div className="empty">No hay clientes. Crea el primero con “Nuevo cliente”.</div> :
      <table><thead><tr><th>Nombre</th><th>Contacto</th><th>Estado</th><th>Etiquetas</th><th></th></tr></thead><tbody>
        {list.map(c => <tr key={c.id}>
          <td><b>{c.name}</b><div className="lbl">{c.company}</div></td>
          <td>{c.email}<div className="lbl">{c.phone}</div></td>
          <td><span className="pill">{label(c.status)}</span></td>
          <td>{c.tags.map(t => <span className="tag" key={t}>#{t}</span>)}</td>
          <td><button className="btn" onClick={() => setEdit(c)}>Editar</button> <button className="btn dng" onClick={() => del(c)}>Eliminar</button></td>
        </tr>)}
      </tbody></table>}
    {edit && <ClientForm initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); say('Cliente guardado'); }} />}
  </>;
}

function ClientForm({ initial, onClose, onSaved }: { initial: Partial<Client>; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: initial.name ?? '', company: initial.company ?? '', email: initial.email ?? '', phone: initial.phone ?? '',
    status: initial.status ?? 'nuevo', tags: (initial.tags ?? []).join(', '), notes: initial.notes ?? '', next_followup: initial.next_followup ?? '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true); setErr('');
    const data = { ...f, company: f.company || null, email: f.email || null, phone: f.phone || null, notes: f.notes || null,
      next_followup: f.next_followup || null, tags: f.tags.split(',').map(t => t.trim()).filter(Boolean) };
    try { initial.id ? await api.updateClient(initial.id, data) : await api.createClient(data); onSaved(); }
    catch (e: any) { setErr(e.message); setBusy(false); }
  };
  return <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Cliente" onKeyDown={e => e.key === 'Escape' && onClose()}>
    <div className="glass modal">
      <h2>{initial.id ? 'Editar cliente' : 'Nuevo cliente'}</h2>
      <div className="f"><label htmlFor="n">Nombre *</label><input id="n" autoFocus value={f.name} onChange={set('name')} /></div>
      <div className="two">
        <div className="f"><label htmlFor="c">Empresa</label><input id="c" value={f.company} onChange={set('company')} /></div>
        <div className="f"><label htmlFor="s">Estado</label><select id="s" value={f.status} onChange={set('status')}>{CLIENT_STATUSES.map(s => <option key={s} value={s}>{label(s)}</option>)}</select></div>
        <div className="f"><label htmlFor="e">Correo</label><input id="e" value={f.email} onChange={set('email')} /></div>
        <div className="f"><label htmlFor="p">Teléfono</label><input id="p" value={f.phone} onChange={set('phone')} /></div>
        <div className="f"><label htmlFor="t">Etiquetas (separadas por coma)</label><input id="t" value={f.tags} onChange={set('tags')} /></div>
        <div className="f"><label htmlFor="d">Próximo seguimiento</label><input id="d" type="date" value={f.next_followup} onChange={set('next_followup')} /></div>
      </div>
      <div className="f"><label htmlFor="o">Notas</label><textarea id="o" rows={3} value={f.notes} onChange={set('notes')} /></div>
      {err && <div className="err" role="alert">{err}</div>}
      <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 0 }}>
        <button className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn pri" disabled={busy} onClick={save}>Guardar</button>
      </div>
    </div></div>;
}

function Storage({ say }: { say: (m: string) => void }) {
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [bks, setBks] = useState<{ name: string; ok: boolean }[]>([]);
  const load = useCallback(() => { api.storage().then(setInfo).catch(e => say(e.message)); api.listBackups().then(setBks).catch(() => {}); }, [say]);
  useEffect(load, [load]);
  if (!info) return <p className="sub">Cargando…</p>;
  const max = Math.max(1, ...Object.values(info.modules));
  return <>
    <h1>Almacenamiento</h1><p className="sub">Todos los datos viven en una carpeta tuya, separada del programa.</p>
    <div className="glass card"><div className="lbl">Ubicación actual</div><div className="path">{info.root}</div>
      <p><span className="num">{fmt(info.totalBytes)}</span> <span className="lbl">usados</span></p>
      <button className="btn" onClick={() => api.openFolder().catch(e => say(e.message))}>Abrir carpeta</button></div>
    <h2>Espacio por módulo</h2>
    {Object.entries(info.modules).sort((a, b) => b[1] - a[1]).map(([k, v]) => <div key={k} style={{ marginBottom: 10 }}>
      <div className="row" style={{ marginBottom: 4, justifyContent: 'space-between' }}><span>{k.replace(/_/g, ' ')}</span><span className="lbl">{fmt(v)}</span></div>
      <div className="bar"><i style={{ width: `${(v / max) * 100}%` }} /></div></div>)}
    <h2>Copias de seguridad</h2>
    <p><button className="btn pri" onClick={async () => { try { await api.createBackup(); say('Copia creada y verificada'); load(); } catch (e: any) { say(e.message); } }}>Crear copia ahora</button></p>
    {bks.length === 0 ? <div className="empty">Aún no hay copias.</div> :
      <table><tbody>{bks.map(b => <tr key={b.name}><td className="path">{b.name}</td><td>{b.ok ? '✓ íntegra' : '✗ dañada'}</td>
        <td><button className="btn" disabled={!b.ok} onClick={() => api.restoreBackup(b.name).catch(e => say(e.message))}>Restaurar</button></td></tr>)}</tbody></table>}
  </>;
}
