// Safi LMS — Electron main process (desktop POS shell)
const { app, BrowserWindow, ipcMain, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const updater = require('./updater');
let updateCtl = { check: () => {}, available: false };
let updateStatus = { state: 'idle' };

const APP_ROOT = path.join(__dirname, '..');
const ENTRY = path.join(APP_ROOT, 'Safi Laundry Management.html');

process.on('uncaughtException', (err) => {
  console.error('[safi] uncaught:', err);
  try { dialog.showErrorBox('VaziSafi LMS failed to start', String(err && err.stack || err)); } catch {}
});
const KIOSK = process.argv.includes('--kiosk');

// Force the product name in dev too, so the macOS menu bar reads VaziSafi LMS
// instead of "Electron". Must run before app is ready.
app.setName('VaziSafi LMS');
if (process.platform === 'darwin') app.setAboutPanelOptions({ applicationName: 'VaziSafi LMS', applicationVersion: app.getVersion() });
const CONFIG_PATH = () => path.join(app.getPath('userData'), 'device.json');

let win = null;

function readConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG_PATH(), 'utf8')); } catch { return {}; }
}
function writeConfig(patch) {
  const next = { ...readConfig(), ...patch };
  fs.mkdirSync(path.dirname(CONFIG_PATH()), { recursive: true });
  fs.writeFileSync(CONFIG_PATH(), JSON.stringify(next, null, 2));
  return next;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    backgroundColor: '#f4f5f7',
    title: 'VaziSafi LMS',
    kiosk: KIOSK,
    autoHideMenuBar: KIOSK,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });

  console.log('[safi] loading', ENTRY, 'exists:', fs.existsSync(ENTRY));
  win.loadFile(ENTRY).catch(err => {
    console.error('[safi] loadFile failed:', err);
    dialog.showErrorBox('Could not load the app', `${ENTRY}\n\n${err}`);
  });

  // Support shortcut only (not in any menu): Ctrl+Shift+Alt+I / Cmd+Shift+Option+I
  win.on('focus', () => { try { win.flashFrame(false); } catch {} });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.shift && input.alt && (input.control || input.meta) && String(input.key).toLowerCase() === 'i') {
      e.preventDefault(); win.webContents.toggleDevTools();
    }
  });

  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error('[safi] did-fail-load', code, desc, url);
  });

  // Safety net: if ready-to-show never fires, show anyway rather than sit invisible.
  setTimeout(() => { if (win && !win.isVisible()) { console.warn('[safi] forcing show'); win.show(); } }, 4000);

  win.once('ready-to-show', () => {
    win.show();
    if (KIOSK) win.setFullScreen(true);
  });

  // Inject the desktop-mode badge without touching the web app's own files.
  win.webContents.on('did-finish-load', () => {
    try {
      const badge = fs.readFileSync(path.join(__dirname, 'renderer-badge.js'), 'utf8');
      win.webContents.executeJavaScript(badge).catch(() => {});
    } catch { /* optional; never block start-up */ }
  });

  // External links open in the real browser, never inside the POS shell.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.on('closed', () => { win = null; });
}

function aboutDialog() {
  dialog.showMessageBox(win, {
    type: 'info',
    title: 'VaziSafi LMS',
    message: `VaziSafi Laundry Management System\nDesktop shell v${app.getVersion()}\nElectron ${process.versions.electron}`,
    detail: `Device: ${readConfig().deviceName || 'unnamed'}\nReceipt printer: ${readConfig().receiptPrinter || 'not set'}\nData folder: ${app.getPath('userData')}`
  });
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  // Zoom lives in the app's own menu. The page applies it (and remembers it per laptop),
  // so the menu just tells the page which way to go.
  const zoomTo = (dir) => { if (win && !win.isDestroyed()) win.webContents.send('lms:zoom', dir); };
  const zoomItems = [
    { label: 'Zoom in', accelerator: 'CmdOrCtrl+=', click: () => zoomTo('in') },
    { label: 'Zoom in', accelerator: 'CmdOrCtrl+Plus', visible: false, acceleratorWorksWhenHidden: true, click: () => zoomTo('in') },
    { label: 'Zoom out', accelerator: 'CmdOrCtrl+-', click: () => zoomTo('out') },
    { label: 'Actual size (100%)', accelerator: 'CmdOrCtrl+0', click: () => zoomTo('reset') },
  ];
  const template = [
    // On macOS the first menu IS the app menu: it must carry About/Services/Hide/Quit
    // or the system inserts its own and Cmd+H / Cmd+Q go missing.
    ...(mac ? [{
      label: 'VaziSafi LMS',
      submenu: [
        { label: 'About VaziSafi LMS', click: aboutDialog },
        { type: 'separator' },
        { label: 'Check for updates…', click: () => updateCtl.check(true) },
        { type: 'separator' },
        ...zoomItems,
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide', label: 'Hide VaziSafi LMS' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit', label: 'Quit VaziSafi LMS' }
      ]
    }] : []),
    {
      label: mac ? 'App' : 'VaziSafi LMS',
      submenu: [
        { label: 'Check for updates…', click: () => updateCtl.check(true) },
        { type: 'separator' },
        ...(mac ? [] : [...zoomItems, { type: 'separator' }]),
        { label: 'Reload app', accelerator: 'CmdOrCtrl+R', click: () => win && win.reload() },
        {
          label: 'Toggle kiosk mode',
          accelerator: process.platform === 'darwin' ? 'Ctrl+Cmd+F' : 'F11',
          click: () => { if (win) win.setFullScreen(!win.isFullScreen()); }
        },
        { type: 'separator' },
        ...(app.isPackaged ? [] : [{ label: 'Developer tools', accelerator: 'CmdOrCtrl+Shift+I', click: () => win && win.webContents.toggleDevTools() }]),
        ...(mac ? [] : [{ type: 'separator' }, { role: 'quit', label: 'Quit VaziSafi LMS' }])
      ]
    },
    {
      label: 'Hardware',
      submenu: [
        { label: 'Choose receipt printer…', click: chooseReceiptPrinter },
        { label: 'Print test receipt', click: () => printTestReceipt() },
        { label: 'Open cash drawer', click: () => kickCashDrawer() }
      ]
    },
    { role: 'editMenu' },
    ...(mac ? [{ role: 'windowMenu' }] : []),
    {
      label: 'Help',
      submenu: [{ label: 'About', click: aboutDialog }]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function listPrinters() {
  if (!win) return [];
  try { return await win.webContents.getPrintersAsync(); } catch { return []; }
}

async function chooseReceiptPrinter() {
  const printers = await listPrinters();
  if (!printers.length) {
    dialog.showMessageBox(win, { type: 'warning', message: 'No printers found', detail: 'Install the thermal printer driver, then try again.' });
    return;
  }
  const names = printers.map(p => p.displayName || p.name);
  const { response } = await dialog.showMessageBox(win, {
    type: 'question',
    title: 'Receipt printer',
    message: 'Which printer prints receipts?',
    buttons: [...names, 'Cancel'],
    cancelId: names.length
  });
  if (response < names.length) {
    writeConfig({ receiptPrinter: printers[response].name });
    dialog.showMessageBox(win, { type: 'info', message: `Receipt printer set to ${names[response]}` });
  }
}

// Silent print: render receipt HTML in a hidden window, print straight to the
// configured printer with no OS dialog. 80mm thermal roll.
function printReceipt(html) {
  return new Promise((resolve) => {
    const deviceName = readConfig().receiptPrinter || '';
    const sheet = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
    const doc = `<!doctype html><meta charset="utf-8"><style>
@page{size:80mm auto;margin:0}
body{margin:0;padding:4mm 3mm;width:74mm;font:12px/1.45 "Courier New",monospace;color:#000}
h1{font-size:15px;margin:0 0 2mm;text-align:center;letter-spacing:.06em}
table{width:100%;border-collapse:collapse}td{padding:.6mm 0;vertical-align:top}
.r{text-align:right}.c{text-align:center}
hr{border:0;border-top:1px dashed #000;margin:2mm 0}
.tot{font-weight:700;font-size:13px}
footer{margin-top:3mm;text-align:center;font-size:10px}
</style>${html}`;
    sheet.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(doc));
    sheet.webContents.once('did-finish-load', () => {
      sheet.webContents.print(
        { silent: true, printBackground: false, deviceName, margins: { marginType: 'none' } },
        (ok, reason) => { sheet.destroy(); resolve({ ok, reason }); }
      );
    });
  });
}

function printTestReceipt() {
  const now = new Date();
  return printReceipt(`
    <h1>SAFI LAUNDRY</h1>
    <div class="c">Test receipt</div><hr>
    <table>
      <tr><td>Shirts x3</td><td class="r">450.00</td></tr>
      <tr><td>Duvet x1</td><td class="r">800.00</td></tr>
    </table><hr>
    <table><tr class="tot"><td>TOTAL</td><td class="r">KSh 1,250.00</td></tr></table>
    <footer>${now.toLocaleString()}<br>Hardware check &mdash; not a real sale</footer>`);
}

// Cash drawer: ESC/POS kick pulse (ESC p 0 25 250) written to the printer.
// Electron cannot write raw bytes to a printer port on its own — wire ONE of:
//   a) npm i @thiagoelg/node-printer  -> printer.printDirect({ data: buf, type:'RAW' })
//   b) npm i serialport              -> port.write(buf) for a serial/USB drawer
// The pulse below is the correct payload for both.
function kickCashDrawer() {
  const pulse = Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]);
  try {
    // eslint-disable-next-line global-require
    const printer = require('@thiagoelg/node-printer');
    printer.printDirect({
      data: pulse,
      printer: readConfig().receiptPrinter || undefined,
      type: 'RAW',
      success: () => {},
      error: () => {}
    });
    return { ok: true };
  } catch {
    dialog.showMessageBox(win, {
      type: 'info',
      title: 'Cash drawer',
      message: 'Drawer pulse ready, raw printing not installed',
      detail: 'Run:  npm i @thiagoelg/node-printer\nThen this menu item opens the drawer for real. The ESC/POS pulse is already built.'
    });
    return { ok: false, reason: 'no-raw-printer-module' };
  }
}

ipcMain.handle('lms:printers', () => listPrinters());
ipcMain.handle('lms:printReceipt', (_e, html) => printReceipt(String(html || '')));
// Print the current page on the 80mm roll with an exact page length, so the printer
// stops (and cuts) right after the last line. Silent if a receipt printer is chosen
// (Hardware → Choose receipt printer…), otherwise the print dialog opens.
ipcMain.handle('lms:printPage', (e, opts) => new Promise((resolve) => {
  const h = Math.max(40, Math.min(3000, Number(opts && opts.heightMm) || 200));
  const deviceName = readConfig().receiptPrinter || '';
  try {
    e.sender.print({
      silent: !!deviceName, deviceName, printBackground: true,
      margins: { marginType: 'none' },
      pageSize: { width: 80000, height: Math.round(h * 1000) },
    }, (ok, reason) => resolve({ ok, reason }));
  } catch (err) { resolve({ ok: false, reason: String(err && err.message || err) }); }
}));
// Receipt / job card: same route as the test receipt (own hidden window, page length
// = content), which the thermal driver stops right after the last line.
ipcMain.handle('lms:printHtml', (_e, html) => new Promise((resolve) => {
  const deviceName = readConfig().receiptPrinter || '';
  if (!deviceName) { resolve({ ok: false, reason: 'no receipt printer chosen' }); return; }
  const sheet = new BrowserWindow({ show: false, width: 340, height: 800, webPreferences: { offscreen: true } });
  const fs = require('fs'); const os = require('os'); const p = require('path');
  const file = p.join(os.tmpdir(), 'vazi-print-' + Date.now() + '.html');
  try { fs.writeFileSync(file, String(html || '')); } catch (err) { resolve({ ok: false, reason: String(err) }); return; }
  sheet.loadFile(file);
  sheet.webContents.once('did-finish-load', () => {
    setTimeout(() => {
      sheet.webContents.print(
        { silent: true, printBackground: true, deviceName, margins: { marginType: 'none' } },
        (ok, reason) => { sheet.destroy(); try { fs.unlinkSync(file); } catch (e) {} resolve({ ok, reason }); }
      );
    }, 400);
  });
}));
// Save an HTML page (e.g. a customer statement) as a real PDF in Downloads, no print window.
ipcMain.handle('lms:savePdf', async (_e, html, name) => {
  const fs = require('fs'); const os = require('os'); const p = require('path');
  const safe = String(name || 'document').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || 'document';
  const tmp = p.join(os.tmpdir(), 'vazi-pdf-' + Date.now() + '.html');
  const sheet = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { offscreen: true } });
  try {
    fs.writeFileSync(tmp, String(html || ''));
    await sheet.loadFile(tmp);
    await new Promise(r => setTimeout(r, 300));
    const pdf = await sheet.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'default' } });
    const dir = app.getPath('downloads');
    let out = p.join(dir, safe + '.pdf');
    for (let i = 2; fs.existsSync(out) && i < 100; i++) out = p.join(dir, `${safe} (${i}).pdf`);
    fs.writeFileSync(out, pdf);
    try { shell.showItemInFolder(out); } catch (e) {}
    return { ok: true, path: out };
  } catch (err) {
    return { ok: false, reason: String(err && err.message || err) };
  } finally {
    try { sheet.destroy(); } catch (e) {}
    try { fs.unlinkSync(tmp); } catch (e) {}
  }
});
ipcMain.handle('lms:printTest', () => printTestReceipt());
ipcMain.handle('lms:openDrawer', () => kickCashDrawer());
ipcMain.handle('lms:config', (_e, patch) => (patch ? writeConfig(patch) : readConfig()));
ipcMain.handle('lms:updateStatus', () => updateStatus);
ipcMain.handle('lms:checkUpdate', () => { updateCtl.check(true); return updateStatus; });
ipcMain.handle('lms:installUpdate', () => { updateCtl.install(); return true; });
ipcMain.handle('lms:sendMail', async (_e, msg) => {
  const cfg = readConfig();
  if (!cfg.gmailUser || !cfg.gmailPass) return { ok: false, reason: 'Gmail not set up on this laptop (Settings → Staff sign-in)' };
  try {
    const nodemailer = require('nodemailer');
    const t = nodemailer.createTransport({ service: 'gmail', auth: { user: cfg.gmailUser, pass: cfg.gmailPass } });
    await t.sendMail({ from: `Vazi Safi LMS <${cfg.gmailUser}>`, to: msg.to, subject: msg.subject, text: msg.text });
    return { ok: true };
  } catch (e) { return { ok: false, reason: e.message }; }
});
// A marker that this laptop has saved real data before, so an empty store on start-up is
// reported as "data missing" instead of quietly showing sample data.
const SAVED_FLAG = () => path.join(app.getPath('userData'), 'has-saved-data');
ipcMain.handle('lms:savedFlag', (_e, set) => {
  try {
    if (set) { if (!fs.existsSync(SAVED_FLAG())) fs.writeFileSync(SAVED_FLAG(), new Date().toISOString()); return true; }
    return fs.existsSync(SAVED_FLAG());
  } catch (e) { return false; }
});
ipcMain.handle('lms:info', () => ({
  version: app.getVersion(),
  electron: process.versions.electron,
  platform: process.platform,
  kiosk: KIOSK,
  update: updateStatus,
  dataDir: app.getPath('userData')
}));

// Single instance — a POS terminal must never run two copies.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // ── Update ready: flash the taskbar / bounce the Dock, and remind every 2 h ──
  let remindTimer = null;
  const nudgeIcon = () => {
    if (!win || win.isDestroyed()) return;
    if (process.platform === 'darwin') { try { app.dock.bounce('critical'); } catch {} }
    else { try { win.flashFrame(true); } catch {} }
  };
  const orderOpen = async () => {
    if (!win || win.isDestroyed()) return false;
    try {
      return await win.webContents.executeJavaScript(
        "!!(document.querySelector('.safi-items__row') || document.querySelector('.safi-modal, [role=dialog]'))", true);
    } catch { return false; }
  };
  const remind = async () => {
    if (!updateStatus || updateStatus.state !== 'ready') { clearInterval(remindTimer); remindTimer = null; return; }
    nudgeIcon();
    if (await orderOpen()) return;              // never interrupt a sale; try again next round
    const { response } = await dialog.showMessageBox(win, {
      type: 'info', title: 'Update waiting',
      message: `VaziSafi LMS ${updateStatus.version} is still waiting to install`,
      detail: 'It takes under a minute and nothing is lost.',
      buttons: ['Install and restart', 'Remind me later'], defaultId: 0, cancelId: 1
    });
    if (response === 0) updateCtl && updateCtl.install();
  };
  function onUpdateReady() {
    nudgeIcon();
    if (!remindTimer) remindTimer = setInterval(remind, 2 * 60 * 60 * 1000);
  }

  app.on('second-instance', () => { if (win) { win.show(); win.focus(); } });
  app.whenReady().then(() => {
    console.log('[safi] ready, electron', process.versions.electron);
    buildMenu();
    createWindow();
    updateCtl = updater.init({
      app, dialog,
      getWindow: () => win,
      onStatus: (s) => {
        updateStatus = s;
        if (win && !win.isDestroyed()) win.webContents.send('lms:update', s);
        if (s.state === 'ready') onUpdateReady(s.version);
      }
    });
  });
  app.on('activate', () => { if (!win) createWindow(); });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
