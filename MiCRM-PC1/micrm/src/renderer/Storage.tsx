import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import type { StorageInfo } from '../shared/types';

const fmt = (b: number) => b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : b < 1073741824 ? `${(b / 1048576).toFixed(1)} MB` : `${(b / 1073741824).toFixed(2)} GB`;

export function Storage({ say }: { say: (m: string) => void }) {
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
