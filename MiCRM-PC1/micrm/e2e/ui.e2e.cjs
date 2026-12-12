/* Pruebas de extremo a extremo con la app Electron real.  Uso:  npm run build && node e2e/ui.e2e.cjs
   En Linux sin pantalla:  xvfb-run -a node e2e/ui.e2e.cjs      Capturas en e2e/out/ */
const { _electron } = require('playwright-core');
const http = require('http'); const fs = require('fs'); const os = require('os'); const path = require('path');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'micrm-e2e-'));
let fails = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails++; };

const server = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => {
  if (req.headers.authorization !== 'Bearer nvapi-TEST') { res.writeHead(401); return res.end('{"detail":"Authentication failed"}'); }
  if (req.url.endsWith('/models')) { res.writeHead(200); return res.end(JSON.stringify({ data: [{ id: 'meta/modelo-prueba' }] })); }
  const j = JSON.parse(b); const asst = j.messages[0].content.includes('asistente de MiCRM');
  const out = asst ? '{"reply":"Listo, propongo crear a Luis.","calls":[{"tool":"create_client","args":{"name":"Luis Pérez","status":"potencial"}}]}' : 'OK';
  res.writeHead(200); res.end(JSON.stringify({ choices: [{ message: { content: out } }] })); }); });

const launch = () => _electron.launch({ args: [path.join(__dirname, '..'), '--user-data-dir=' + path.join(data, 'ud'), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], env: { ...process.env, LOCALAPPDATA: data } });
const size = (app, w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => { const win = BrowserWindow.getAllWindows()[0]; win.setMinimumSize(300, 300); win.setContentSize(w, h); }, [w, h]);

server.listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${server.address().port}/v1`;
  try {
    let app = await launch(); let w = await app.firstWindow(); await size(app, 1366, 768);
    await app.evaluate(({ safeStorage }) => { safeStorage.isEncryptionAvailable = () => true; safeStorage.encryptString = s => Buffer.from('ENC:' + Buffer.from(s).toString('base64')); safeStorage.decryptString = b => Buffer.from(b.toString().slice(4), 'base64').toString(); });
    console.log('Navegación y fondo');
    await w.waitForSelector('text=Resumen de tu actividad comercial');
    ok(await w.locator('.bg-img').count() === 1 && await w.locator('canvas.bg-dust').count() === 1, 'fondo animado presente (imagen + polvo)');
    ok(await w.evaluate(() => typeof require + '/' + typeof process) === 'undefined/undefined', 'la interfaz no tiene acceso a Node');
    console.log('Clientes y ficha');
    await w.click('.side [aria-label="Clientes"]'); await w.click('text=Nuevo cliente');
    await w.fill('#n', 'Ana Gómez'); await w.fill('#c', 'Acme SRL'); await w.fill('#e', 'mal'); await w.click('button:has-text("Guardar")');
    ok((await w.locator('[role=alert]').innerText()).includes('Correo'), 'valida correo inválido');
    await w.fill('#e', 'ana@acme.com'); await w.fill('#t', 'vip'); await w.fill('#d', '2020-01-01'); await w.click('button:has-text("Guardar")');
    await w.waitForSelector('aside[aria-label="Ficha de Ana Gómez"]'); ok(true, 'crear cliente abre su ficha');
    await w.evaluate(() => window.micrm.invoke('clients:create', { name: 'Beto Díaz', company: 'acme srl', status: 'activo' }));
    await w.click('role=tab[name=/Historial/]'); await w.fill('[aria-label=Resumen]', 'Pidió cotización'); await w.click('button:has-text("Agregar")');
    await w.waitForSelector('text=Pidió cotización'); ok(true, 'registrar interacción aparece en el historial');
    await w.click('role=tab[name=/Resumen/]'); await w.reload(); await w.click('.side [aria-label="Clientes"]'); await w.click('text=Ana Gómez');
    await w.waitForSelector('text=Otros contactos de Acme SRL'); ok(await w.locator('text=Beto Díaz').count() > 0, 'empresas relacionadas (mayúsculas ignoradas)');
    await w.screenshot({ path: path.join(OUT, 'desktop-clientes-oscuro.png') });
    console.log('Panel y notificaciones');
    await w.click('.side [aria-label="Panel"]'); await w.waitForSelector('text=Clientes nuevos por mes');
    ok(await w.locator('.recharts-wrapper').count() >= 2, 'gráficos renderizados'); ok(await w.locator('text=1 atrasados').count() === 1, 'KPI de seguimientos atrasados');
    await w.waitForTimeout(1100); await w.screenshot({ path: path.join(OUT, 'desktop-panel-oscuro.png') });
    await w.click('[aria-label^=Notificaciones]'); ok(await w.locator('[aria-label=Notificaciones] >> text=Ana Gómez').count() === 1, 'campana lista el seguimiento'); await w.keyboard.press('Escape');
    await w.click('[aria-label^=Notificaciones]');
    console.log('Tema y ajustes');
    await w.click('[aria-label="Cambiar a modo claro"]'); ok(await w.evaluate(() => document.documentElement.dataset.theme) === 'light', 'modo claro'); await w.waitForTimeout(1100);
    await w.screenshot({ path: path.join(OUT, 'desktop-panel-claro.png') });
    await w.click('.side [aria-label="Ajustes"]'); await w.click('.subnav >> text=Apariencia'); await w.click('button:has-text("Color liso")');
    ok(await w.locator('.bg-img').count() === 0, 'fondo liso quita la imagen'); await w.click('button:has-text("Animado")');
    await w.click('[aria-label="Cambiar a modo oscuro"]');
    console.log('IA, historial persistente');
    await w.click('.subnav >> text=Inteligencia artificial'); await w.selectOption('#pv', 'nvidia'); await w.fill('#k', 'nvapi-TEST'); await w.fill('#b', url);
    await w.click('text=Cargar modelos'); await w.waitForSelector('#m'); await w.selectOption('#m', 'meta/modelo-prueba');
    await w.click('text=Probar conexión'); await w.waitForSelector('text=Conexión correcta'); await w.click('button:has-text("Guardar")'); await w.waitForSelector('text=guardada');
    await w.click('.side [aria-label="Asistente"]'); await w.fill('[aria-label=Mensaje]', 'crea a Luis Pérez'); await w.click('button:has-text("Enviar")');
    await w.waitForSelector('text=Confirmar'); await w.click('button:has-text("Confirmar")'); await w.waitForSelector('text=hecho');
    await w.screenshot({ path: path.join(OUT, 'desktop-asistente-oscuro.png') });
    await w.click('.side [aria-label="Clientes"]'); await w.waitForSelector('text=Luis Pérez'); ok(true, 'la IA creó el cliente tras confirmar');
    console.log('Tablet y móvil');
    await size(app, 900, 1000); await w.waitForTimeout(300); await w.click('.side [aria-label="Panel"]'); await w.waitForTimeout(500); await w.screenshot({ path: path.join(OUT, 'tablet-panel.png') });
    await size(app, 390, 844); await w.waitForTimeout(400); ok(await w.evaluate(() => getComputedStyle(document.querySelector('.side')).flexDirection) === 'row', 'móvil: navegación inferior');
    ok(await w.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'móvil: sin desbordamiento horizontal');
    await w.screenshot({ path: path.join(OUT, 'movil-panel.png') });
    await w.click('.side [aria-label="Clientes"]'); await w.click('text=Ana Gómez'); await w.waitForSelector('aside[aria-label^="Ficha"]'); await w.waitForTimeout(300); await w.screenshot({ path: path.join(OUT, 'movil-ficha.png') });
    const tiny = await w.evaluate(() => [...document.querySelectorAll('button,select,input')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 36); }).length);
    ok(tiny <= 4, `móvil: objetivos táctiles (${tiny} controles bajos)`);
    await w.click('[aria-label="Cerrar ficha"]'); await w.click('.side [aria-label="Asistente"]'); await w.waitForTimeout(300); await w.screenshot({ path: path.join(OUT, 'movil-asistente.png') });
    console.log('Persistencia y arranque único');
    await size(app, 1366, 768); await app.close();
    app = await launch(); w = await app.firstWindow(); await w.waitForSelector('text=Resumen');
    await w.click('.side [aria-label="Asistente"]'); await w.waitForSelector('text=crea a Luis Pérez'); ok(true, 'el historial del asistente sobrevive al reiniciar');
    const second = await launch().then(a => a.evaluate(({ app }) => app.isReady()).then(() => 'abrió', () => 'cerró')).catch(() => 'cerró');
    ok(second === 'cerró', 'una segunda MiCRM no se abre (instancia única)');
    ok(fs.existsSync(path.join(data, 'MiCRM', 'Logs', 'app.log')), 'registro de errores creado');
    await app.close();
  } catch (e) { console.error('E2E_FALLO', e.message); fails++; }
  server.close(); console.log(fails ? `\n${fails} FALLO(S)` : '\nTODO OK'); process.exit(fails ? 1 : 0);
});
