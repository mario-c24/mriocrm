import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { Plus, Search, Pencil, Trash2, X, Phone, Mail, Users, MessageSquare, StickyNote, Building2, CalendarClock, Copy } from 'lucide-react';
import { api } from './api';
import { CLIENT_STATUSES, INTERACTION_KINDS, type Client, type Interaction } from '../shared/types';

export const label = (s: string) => s.replace(/_/g, ' ');
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]?.toUpperCase()).join('') || '?';
const today = () => new Date().toISOString().slice(0, 10);
export const STATUS_DOT: Record<string, string> = Object.fromEntries(CLIENT_STATUSES.map(k => [k, `var(--st-${k})`]));
const KIND_ICON: Record<string, ReactElement> = { nota: <StickyNote size={15} />, llamada: <Phone size={15} />, correo: <Mail size={15} />, reunion: <Users size={15} />, mensaje: <MessageSquare size={15} /> };
const KIND_LABEL: Record<string, string> = { nota: 'Nota', llamada: 'Llamada', correo: 'Correo', reunion: 'Reunión', mensaje: 'Mensaje' };
const fdate = (iso: string) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'short', year: 'numeric' });

export function StatusPill({ s }: { s: string }) { return <span className="pill"><i className="dot" style={{ background: STATUS_DOT[s] }} />{label(s)}</span>; }

export function ClientsPage({ say, openId, clearOpen, startNew, clearNew }: { say: (m: string) => void; openId: number | null; clearOpen: () => void; startNew: boolean; clearNew: () => void }) {
  const [list, setList] = useState<Client[]>([]); const [q, setQ] = useState(''); const [st, setSt] = useState('');
  const [sel, setSel] = useState<number | null>(null); const [edit, setEdit] = useState<Partial<Client> | null>(null);
  const load = useCallback(() => { api.listClients({ search: q || undefined, status: st || undefined }).then(setList).catch(e => say(e.message)); }, [q, st, say]);
  useEffect(() => { const t = setTimeout(load, 150); return () => clearTimeout(t); }, [load]);
  useEffect(() => { if (openId) { setSel(openId); clearOpen(); } }, [openId, clearOpen]);
  useEffect(() => { if (startNew) { setEdit({ status: 'nuevo', tags: [] }); clearNew(); } }, [startNew, clearNew]);
  const current = list.find(c => c.id === sel) ?? null;
  return <>
    <div className="row">
      <div style={{ position: 'relative', flex: 1, minWidth: 200 }}><Search size={16} style={{ position: 'absolute', left: 12, top: 14, color: 'var(--muted)' }} />
        <input aria-label="Buscar" style={{ paddingLeft: 36 }} placeholder="Buscar por nombre, empresa, correo o teléfono" value={q} onChange={e => setQ(e.target.value)} /></div>
      <select aria-label="Estado" value={st} onChange={e => setSt(e.target.value)}><option value="">Todos los estados</option>{CLIENT_STATUSES.map(s => <option key={s} value={s}>{label(s)}</option>)}</select>
      <button className="btn pri" onClick={() => setEdit({ status: 'nuevo', tags: [] })}><Plus size={16} />Nuevo cliente</button>
    </div>
    <div className="split">
      <div className="glass card tight">
        {list.length === 0 ? <div className="empty">No hay clientes. Crea el primero con “Nuevo cliente”.</div> :
          <div className="list">{list.map(c => <button key={c.id} className="row-click" style={sel === c.id ? { background: 'var(--glass-hi)' } : undefined} onClick={() => setSel(c.id)}>
            <span className="avatar">{initials(c.name)}</span>
            <span className="grow" style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
              <div className="lbl" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{[c.company, c.email].filter(Boolean).join(' · ') || 'Sin datos de contacto'}</div></span>
            {c.next_followup && c.next_followup < today() && <span className="pill bad">Atrasado</span>}
            <StatusPill s={c.status} /></button>)}</div>}
      </div>
      {current && <>
        <div className="sheet-bg" onClick={() => setSel(null)} />
        <Detail key={current.id} c={current} say={say} onClose={() => setSel(null)} onEdit={() => setEdit(current)} onChanged={load} onOpen={setSel} />
      </>}
    </div>
    {edit && <ClientForm initial={edit} onClose={() => setEdit(null)} onSaved={(c) => { setEdit(null); load(); setSel(c.id); say('Cliente guardado'); }} />}
  </>;
}

function Detail({ c, say, onClose, onEdit, onChanged, onOpen }: { c: Client; say: (m: string) => void; onClose: () => void; onEdit: () => void; onChanged: () => void; onOpen: (id: number) => void }) {
  const [tab, setTab] = useState<'resumen' | 'historial'>('resumen'); const [peers, setPeers] = useState<Client[]>([]); const [items, setItems] = useState<Interaction[]>([]);
  const [kind, setKind] = useState<string>('llamada'); const [sum, setSum] = useState(''); const [when, setWhen] = useState(today()); const [err, setErr] = useState('');
  const reload = useCallback(() => { api.peers(c.id).then(setPeers).catch(() => {}); api.interactions(c.id).then(setItems).catch(() => {}); }, [c.id]);
  useEffect(reload, [reload]);
  const changeStatus = async (status: string) => { try { await api.updateClient(c.id, { ...c, status }); onChanged(); say('Estado actualizado'); } catch (e: any) { say(e.message); } };
  const add = async () => { setErr(''); try { await api.addInteraction(c.id, { kind, summary: sum, occurred_at: when }); setSum(''); reload(); onChanged(); } catch (e: any) { setErr(e.message); } };
  const del = async () => { try { const r = await api.removeClient(c.id); if (!r.cancelled) { say('Cliente eliminado'); onClose(); onChanged(); } } catch (e: any) { say(e.message); } };
  const copy = (t: string) => navigator.clipboard?.writeText(t).then(() => say('Copiado'), () => say('No se pudo copiar'));
  const overdue = c.next_followup && c.next_followup < today();
  return <aside className="glass detail" aria-label={`Ficha de ${c.name}`}>
    <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
      <span className="avatar lg">{initials(c.name)}</span>
      <div style={{ flex: 1, minWidth: 0 }}><h2 style={{ margin: 0, fontSize: 19 }}>{c.name}</h2><div className="lbl">{c.company ?? 'Sin empresa'}</div></div>
      <button className="btn icon ghost" aria-label="Cerrar ficha" onClick={onClose}><X size={18} /></button>
    </div>
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 14, flexWrap: 'wrap' }}>
      <select aria-label="Estado" style={{ width: 'auto', flex: 1, minWidth: 0 }} value={c.status} onChange={e => changeStatus(e.target.value)}>{CLIENT_STATUSES.map(s => <option key={s} value={s}>{label(s)}</option>)}</select>
      <button className="btn" aria-label="Editar cliente" onClick={onEdit}><Pencil size={15} /><span className="hide-m">Editar</span></button><button className="btn icon dng" aria-label="Eliminar cliente" onClick={del}><Trash2 size={16} /></button>
    </div>
    <div className="tabs" role="tablist">{(['resumen', 'historial'] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t === 'resumen' ? 'Resumen' : `Historial (${items.length})`}</button>)}</div>
    {tab === 'resumen' ? <>
      <dl className="kv">
        <dt>Correo</dt><dd>{c.email ? <>{c.email} <button className="btn icon ghost" style={{ width: 28, height: 28, minHeight: 28 }} aria-label="Copiar correo" onClick={() => copy(c.email!)}><Copy size={13} /></button></> : <span className="lbl">—</span>}</dd>
        <dt>Teléfono</dt><dd>{c.phone ? <>{c.phone} <button className="btn icon ghost" style={{ width: 28, height: 28, minHeight: 28 }} aria-label="Copiar teléfono" onClick={() => copy(c.phone!)}><Copy size={13} /></button></> : <span className="lbl">—</span>}</dd>
        <dt>Seguimiento</dt><dd>{c.next_followup ? <><CalendarClock size={14} style={{ verticalAlign: -2 }} /> {fdate(c.next_followup)} {overdue && <span className="pill bad">Atrasado</span>}</> : <span className="lbl">Sin fecha</span>}</dd>
        <dt>Etiquetas</dt><dd>{c.tags.length ? c.tags.map(t => <span className="tag" key={t}>#{t}</span>) : <span className="lbl">—</span>}</dd>
        <dt>Alta</dt><dd>{fdate(c.created_at)}</dd>
      </dl>
      <h2 style={{ marginTop: 18 }}>Notas</h2><div style={{ whiteSpace: 'pre-wrap' }} className={c.notes ? '' : 'lbl'}>{c.notes || 'Sin notas.'}</div>
      {peers.length > 0 && <><h2 style={{ marginTop: 18 }}><Building2 size={15} style={{ verticalAlign: -2 }} /> Otros contactos de {c.company}</h2>
        {peers.map(p => <button className="row-click" key={p.id} onClick={() => onOpen(p.id)}><span className="avatar">{initials(p.name)}</span><span style={{ flex: 1 }}>{p.name}</span><StatusPill s={p.status} /></button>)}</>}
    </> : <>
      <div className="f"><label htmlFor="ik">Registrar interacción</label>
        <div className="two"><select id="ik" value={kind} onChange={e => setKind(e.target.value)}>{INTERACTION_KINDS.map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select><input type="date" aria-label="Fecha" value={when} onChange={e => setWhen(e.target.value)} /></div>
        <input aria-label="Resumen" placeholder="¿Qué pasó?" value={sum} onChange={e => setSum(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} />
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn pri" disabled={!sum.trim()} onClick={add}><Plus size={15} />Agregar</button></div>
      {items.length === 0 ? <div className="empty">Aún no hay interacciones registradas.</div> :
        <div className="timeline">{items.map(i => <div className="tl" key={i.id}><span className="ico">{KIND_ICON[i.kind]}</span>
          <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600 }}>{KIND_LABEL[i.kind]} <span className="lbl" style={{ fontWeight: 400 }}>· {fdate(i.occurred_at)}</span></div><div style={{ whiteSpace: 'pre-wrap' }}>{i.summary}</div></div>
          <button className="btn icon ghost" style={{ width: 30, height: 30, minHeight: 30 }} aria-label="Quitar interacción" onClick={() => api.removeInteraction(i.id).then(reload)}><X size={14} /></button></div>)}</div>}
    </>}
  </aside>;
}

function ClientForm({ initial, onClose, onSaved }: { initial: Partial<Client>; onClose: () => void; onSaved: (c: Client) => void }) {
  const [f, setF] = useState({ name: initial.name ?? '', company: initial.company ?? '', email: initial.email ?? '', phone: initial.phone ?? '', status: initial.status ?? 'nuevo',
    tags: (initial.tags ?? []).join(', '), notes: initial.notes ?? '', next_followup: initial.next_followup ?? '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true); setErr('');
    const data = { ...f, company: f.company || null, email: f.email || null, phone: f.phone || null, notes: f.notes || null, next_followup: f.next_followup || null, tags: f.tags.split(',').map(t => t.trim()).filter(Boolean) };
    try { onSaved(initial.id ? await api.updateClient(initial.id, data) : await api.createClient(data)); } catch (e: any) { setErr(e.message); setBusy(false); }
  };
  return <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Cliente" onKeyDown={e => e.key === 'Escape' && onClose()}>
    <div className="glass modal" style={{ background: 'var(--glass-2)' }}>
      <h2 style={{ fontSize: 18 }}>{initial.id ? 'Editar cliente' : 'Nuevo cliente'}</h2>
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
      <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 0 }}><button className="btn" onClick={onClose}>Cancelar</button><button className="btn pri" disabled={busy} onClick={save}>Guardar</button></div>
    </div></div>;
}
