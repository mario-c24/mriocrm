import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { LayoutDashboard, Users, Sparkles, Settings as Cog, Bell, Sun, Moon, Plus, UserCheck, CalendarClock, MessageCircle, Database, Palette, ShieldCheck, Plug, Mic, BellRing, Bot, Check, Lock } from 'lucide-react';
import { api } from './api';
import { usePrefs, type Prefs } from './prefs';
import { Backdrop } from './Backdrop';
import { ClientsPage, StatusPill, label, STATUS_DOT } from './Clients';
import { AiSettings, Assistant, type Turn } from './AiPages';
import { Storage } from './Storage';
import { CLIENT_STATUSES, type Stats } from '../shared/types';

type Page = 'panel' | 'clientes' | 'asistente' | 'config';
type Tab = 'ia' | 'apariencia' | 'almacenamiento' | 'seguridad' | 'integraciones' | 'audio' | 'notificaciones';
const TITLES: Record<Page, [string, string]> = {
  panel: ['Panel', 'Resumen de tu actividad comercial'], clientes: ['Clientes', 'Fichas, historial y seguimientos'],
  asistente: ['Asistente', 'Consulta y gestiona con lenguaje natural'], config: ['Configuración', 'IA, apariencia, seguridad y más']
};
const today = () => new Date().toISOString().slice(0, 10);
const ago = (iso: string) => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000); return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
const ACTION: Record<string, string> = { create: 'Nuevo cliente', update: 'Cliente actualizado', delete: 'Cliente eliminado', interaction: 'Interacción registrada' };

export default function App() {
  const [page, setPage] = useState<Page>('panel'); const [tab, setTab] = useState<Tab>('ia');
  const [prefs, setPrefs] = usePrefs(); const [toast, setToast] = useState(''); const [turns, setTurns] = useState<Turn[]>([]);
  const [openId, setOpenId] = useState<number | null>(null); const [startNew, setStartNew] = useState(false); const [bell, setBell] = useState(false); const [due, setDue] = useState<Stats | null>(null);
  const say = useCallback((m: string) => { setToast(m); setTimeout(() => setToast(''), 3200); }, []);
  const go = (p: Page) => { setPage(p); setBell(false); };
  const openClient = (id: number) => { setOpenId(id); go('clientes'); };
  useEffect(() => { api.stats().then(setDue).catch(() => {}); }, [page]);
  const nav: [Page, string, ReactElement][] = [['panel', 'Panel', <LayoutDashboard size={20} />], ['clientes', 'Clientes', <Users size={20} />], ['asistente', 'Asistente', <Sparkles size={20} />], ['config', 'Ajustes', <Cog size={20} />]];
  const alerts = due ? due.followups.length : 0;
  return <>
    <Backdrop mode={prefs.bg} />
    <div className="app">
      <aside className="glass side" aria-label="Navegación principal">
        <div className="brand"><b>M</b><span>MiCRM</span></div>
        {nav.map(([k, t, ic]) => <button key={k} className={'nav' + (page === k ? ' on' : '')} aria-current={page === k ? 'page' : undefined} aria-label={t} title={t} onClick={() => go(k)}>{ic}<span>{t}</span></button>)}
        <div className="spacer" /><div className="lbl only-desk" style={{ padding: '6px 12px', fontSize: 12 }}>por Mario. A. L. Crea</div>
      </aside>
      <main className="glass main">
        <header className="topbar">
          <div className="t"><h1>{TITLES[page][0]}</h1><p className="sub">{TITLES[page][1]}</p></div>
          <div className="acts" style={{ position: 'relative' }}>
            <button className="btn icon" aria-label={`Notificaciones${alerts ? `: ${alerts} seguimientos pendientes` : ''}`} aria-expanded={bell} onClick={() => setBell(b => !b)} style={{ position: 'relative' }}><Bell size={18} />{alerts > 0 && <span className="badge">{alerts}</span>}</button>
            <button className="btn icon" aria-label={prefs.theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} onClick={() => setPrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' })}>{prefs.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            {bell && <div className="glass pop" style={{ background: 'var(--glass-2)' }} role="dialog" aria-label="Notificaciones">
              <h2 style={{ padding: '4px 6px' }}>Seguimientos pendientes</h2>
              {!due || due.followups.length === 0 ? <div className="empty" style={{ padding: 18 }}>Todo al día.</div> :
                due.followups.slice(0, 6).map(c => <button key={c.id} className="row-click" onClick={() => openClient(c.id)}><CalendarClock size={16} style={{ color: c.next_followup! < today() ? 'var(--bad)' : 'var(--warn)' }} /><span style={{ flex: 1 }}>{c.name}</span><span className="lbl">{c.next_followup}</span></button>)}
            </div>}
          </div>
        </header>
        <div className="content page-enter" key={page}>
          {page === 'panel' && <Panel go={go} openClient={openClient} newClient={() => { setStartNew(true); go('clientes'); }} theme={prefs.theme} />}
          {page === 'clientes' && <ClientsPage say={say} openId={openId} clearOpen={() => setOpenId(null)} startNew={startNew} clearNew={() => setStartNew(false)} />}
          {page === 'asistente' && <Assistant say={say} goSettings={() => { setTab('ia'); go('config'); }} turns={turns} setTurns={setTurns} />}
          {page === 'config' && <SettingsPage say={say} tab={tab} setTab={setTab} prefs={prefs} setPrefs={setPrefs} />}
        </div>
      </main>
    </div>
    {toast && <div className="glass toast" role="status" style={{ background: 'var(--glass-2)' }}>{toast}</div>}
  </>;
}

function Panel({ go, openClient, newClient, theme }: { go: (p: Page) => void; openClient: (id: number) => void; newClient: () => void; theme: string }) {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => { api.stats().then(setS).catch(() => setS(null)); }, []);
  if (!s) return <p className="sub">Cargando…</p>;
  const pie = CLIENT_STATUSES.map(k => ({ k, name: label(k), value: s.byStatus[k] ?? 0 })).filter(d => d.value > 0);
  const months = s.monthly.map(m => ({ ...m, name: new Date(m.month + '-15').toLocaleDateString('es-DO', { month: 'short' }) }));
  const axis = theme === 'dark' ? '#9FB0C7' : '#4A5B73'; const grid = theme === 'dark' ? 'rgba(160,185,220,.14)' : 'rgba(15,27,45,.10)';
  const kpi = (ic: ReactElement, name: string, big: number | string, foot: string, tone?: string) => <div className="glass kpi"><div className="head"><span>{name}</span><span className="ico">{ic}</span></div><div className="big" style={tone ? { color: tone } : undefined}>{big}</div><div className="foot">{foot}</div></div>;
  return <>
    <div className="quick"><button className="btn pri" onClick={newClient}><Plus size={16} />Nuevo cliente</button><button className="btn" onClick={() => go('asistente')}><Sparkles size={16} />Preguntar al asistente</button></div>
    <div className="kpis">
      {kpi(<Users size={16} />, 'Clientes', s.total, `${s.byStatus.nuevo ?? 0} nuevos`)}
      {kpi(<UserCheck size={16} />, 'Activos', s.byStatus.activo ?? 0, `${s.byStatus.potencial ?? 0} potenciales`)}
      {kpi(<CalendarClock size={16} />, 'Seguimientos', s.followups.length, s.overdue ? `${s.overdue} atrasados` : 'Todo al día', s.overdue ? 'var(--bad)' : undefined)}
      {kpi(<MessageCircle size={16} />, 'Interacciones', s.interactions30, 'últimos 30 días')}
    </div>
    <div className="grid2">
      <section className="glass card" aria-label="Clientes por estado"><h2>Clientes por estado</h2>
        {pie.length === 0 ? <div className="empty">Aún no hay clientes.</div> : <>
          <div className="chart" style={{ height: 170 }}><ResponsiveContainer><PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={2} stroke="none" animationDuration={500}>{pie.map(d => <Cell key={d.k} fill={STATUS_DOT[d.k]} />)}</Pie><Tooltip contentStyle={{ background: 'var(--glass-2)', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--text)' }} /></PieChart></ResponsiveContainer></div>
          <div className="legend">{pie.map(d => <div key={d.k}><i className="dot" style={{ background: STATUS_DOT[d.k] }} />{d.name}<b>{d.value}</b></div>)}</div></>}
      </section>
      <section className="glass card" aria-label="Altas por mes"><h2>Clientes nuevos por mes</h2>
        <div className="chart"><ResponsiveContainer><BarChart data={months} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}><CartesianGrid stroke={grid} vertical={false} /><XAxis dataKey="name" stroke={axis} tickLine={false} axisLine={false} fontSize={12} /><YAxis stroke={axis} allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip cursor={{ fill: 'rgba(120,160,220,.10)' }} contentStyle={{ background: 'var(--glass-2)', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--text)' }} formatter={(v) => [String(v), 'Altas']} /><Bar dataKey="count" fill="var(--accent)" radius={[6, 6, 0, 0]} maxBarSize={38} animationDuration={500} /></BarChart></ResponsiveContainer></div>
      </section>
    </div>
    <div className="grid3">
      <section className="glass card" aria-label="Seguimientos"><h2>Seguimientos pendientes</h2>
        {s.followups.length === 0 ? <div className="empty">Sin seguimientos pendientes.</div> : <div className="list">{s.followups.slice(0, 6).map(c => <button key={c.id} className="row-click" onClick={() => openClient(c.id)}>
          <span style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600 }}>{c.name}</div><div className="lbl">{c.next_followup}</div></span>{c.next_followup! < today() && <span className="pill bad">Atrasado</span>}<StatusPill s={c.status} /></button>)}</div>}
      </section>
      <section className="glass card" aria-label="Actividad reciente"><h2>Actividad reciente</h2>
        {s.recent.length === 0 ? <div className="empty">Sin actividad todavía.</div> : <div className="list">{s.recent.slice(0, 6).map((r, i) => <div className="li" key={i}>
          <span className="grow"><div style={{ fontWeight: 600 }}>{ACTION[r.action] ?? r.action}</div><div className="lbl">{r.client ?? r.detail ?? ''}</div></span><span className="lbl">{ago(r.at)}</span></div>)}</div>}
      </section>
    </div>
  </>;
}

function SettingsPage({ say, tab, setTab, prefs, setPrefs }: { say: (m: string) => void; tab: Tab; setTab: (t: Tab) => void; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void }) {
  const tabs: [Tab, string, ReactElement][] = [['ia', 'Inteligencia artificial', <Bot size={17} />], ['apariencia', 'Apariencia', <Palette size={17} />], ...(api.mobile ? [] : [['almacenamiento', 'Almacenamiento', <Database size={17} />] as [Tab, string, ReactElement]]),
    ['seguridad', 'Seguridad', <ShieldCheck size={17} />], ['integraciones', 'Integraciones', <Plug size={17} />], ['audio', 'Audio y voz', <Mic size={17} />], ['notificaciones', 'Notificaciones', <BellRing size={17} />]];
  const soon = (title: string, items: string[], note: string) => <div className="glass card soon" style={{ maxWidth: 640 }}><h2>{title} <span className="pill">Próximamente</span></h2><p className="lbl">{note}</p><ul>{items.map(i => <li key={i}>{i}</li>)}</ul></div>;
  return <div className="settings">
    <nav className="subnav" aria-label="Secciones de configuración">{tabs.map(([k, t, ic]) => <button key={k} aria-current={tab === k} onClick={() => setTab(k)}>{ic}{t}</button>)}</nav>
    <div style={{ minWidth: 0 }}>
      {tab === 'ia' && <AiSettings say={say} />}
      {tab === 'apariencia' && <div className="glass card" style={{ maxWidth: 640 }}>
        <h2>Apariencia</h2>
        <div className="f"><label>Tema</label><div className="seg" role="group" aria-label="Tema">{(['dark', 'light'] as const).map(t => <button key={t} aria-pressed={prefs.theme === t} onClick={() => setPrefs({ theme: t })}>{t === 'dark' ? 'Oscuro' : 'Claro'}</button>)}</div></div>
        <div className="f"><label>Fondo</label><div className="seg" role="group" aria-label="Fondo">{([['anim', 'Animado'], ['img', 'Imagen fija'], ['solid', 'Color liso']] as const).map(([k, n]) => <button key={k} aria-pressed={prefs.bg === k} onClick={() => setPrefs({ bg: k })}>{n}</button>)}</div>
          <span className="lbl">El fondo animado usa muy pocos recursos y se detiene si la ventana no se ve o si Windows pide reducir animaciones. Elige “Imagen fija” o “Color liso” si tu equipo va justo.</span></div>
        <div className="f"><label htmlFor="veil">Oscurecer fondo (mejora la lectura)</label><input id="veil" type="range" min={0.6} max={1} step={0.05} value={prefs.veil} onChange={e => setPrefs({ veil: Number(e.target.value) })} /></div>
      </div>}
      {tab === 'almacenamiento' && <Storage say={say} />}
      {tab === 'seguridad' && <div className="glass card" style={{ maxWidth: 640 }}><h2>Seguridad</h2>
        <ul className="list" style={{ listStyle: 'none', padding: 0, margin: 0 }}>{[
          [!api.mobile, 'Las claves de IA se guardan cifradas con la protección de Windows'], [true, 'La IA solo puede usar herramientas de una lista cerrada y no puede borrar'], [true, 'Todo cambio propuesto por la IA exige tu confirmación'],
          [!api.mobile, 'Registro de auditoría de altas, cambios y bajas'], [!api.mobile, 'Copias de seguridad con verificación de integridad'], [!api.mobile, 'Una sola ventana de MiCRM a la vez, para proteger tus datos']
        ].map(([on, t], i) => <li className="li" key={i}>{on ? <Check size={16} style={{ color: 'var(--ok)' }} /> : <Lock size={16} style={{ color: 'var(--muted)' }} />}<span className="grow" style={{ whiteSpace: 'normal' }}>{t as string}{!on && <span className="lbl"> (solo en la app de PC)</span>}</span></li>)}</ul>
        <p className="lbl">Pendiente: inicio de sesión con contraseña y bloqueo por inactividad.</p></div>}
      {tab === 'integraciones' && soon('Integraciones', ['Google Sheets, Docs y Drive', 'Microsoft 365 (Word, Excel, PowerPoint, OneDrive)', 'Telegram'], 'Todavía no están conectadas; llegarán en hitos posteriores y siempre pedirán tu autorización.')}
      {tab === 'audio' && soon('Audio y voz', ['Voz de Windows para que la IA hable', 'Reconocimiento de voz local (Whisper) con descarga automática del modelo', 'Modo pulsar para hablar y conversación continua'], 'Esta sección se activará con la conversación por voz.')}
      {tab === 'notificaciones' && soon('Notificaciones', ['Avisos del sistema para seguimientos', 'Resumen diario'], 'Hoy los seguimientos pendientes se ven en la campana de la parte superior.')}
    </div>
  </div>;
}
