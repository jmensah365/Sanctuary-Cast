// Step 0 installer proof (throwaway). Loads better-sqlite3 inside Electron, writes and reads a
// row in a WAL database under the per-user data folder, and checks that FTS5 is compiled in.
//
// Normal run: opens a window showing the result.
// Smoke run:  `<app> --smoke-out=<file>` writes the result as JSON and exits (0 = pass, 1 = fail).
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

function runProof() {
  const result = {
    ok: false,
    electron: process.versions.electron,
    node: process.versions.node,
    platform: `${process.platform}-${process.arch}`,
    packaged: app.isPackaged,
    exePath: app.getPath('exe'),
    userData: app.getPath('userData'),
  };
  try {
    const Database = require('better-sqlite3');
    const dbPath = path.join(app.getPath('userData'), 'installer-proof.sqlite');
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new Database(dbPath);
    result.journalMode = db.pragma('journal_mode = WAL', { simple: true });
    result.sqlite = db.prepare('select sqlite_version() as v').get().v;
    db.exec('create table if not exists runs (id integer primary key, at text not null)');
    db.prepare('insert into runs (at) values (?)').run(new Date().toISOString());
    result.runs = db.prepare('select count(*) as n from runs').get().n;
    db.exec(
      "create virtual table if not exists fts_probe using fts5(body); delete from fts_probe; insert into fts_probe values ('for god so loved the world')",
    );
    result.fts5 =
      db.prepare("select count(*) as n from fts_probe where fts_probe match 'loved'").get().n === 1;
    db.close();
    result.dbPath = dbPath;
    result.ok = result.journalMode === 'wal' && result.runs >= 1 && result.fts5;
  } catch (err) {
    result.error = String(err && err.stack ? err.stack : err);
  }
  return result;
}

function escapeHtml(s) {
  return String(s).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
}

const smokeArg = process.argv.find((a) => a.startsWith('--smoke-out='));

app.whenReady().then(() => {
  const result = runProof();
  if (smokeArg) {
    fs.writeFileSync(smokeArg.slice('--smoke-out='.length), JSON.stringify(result, null, 2));
    app.exit(result.ok ? 0 : 1);
    return;
  }
  const rows = Object.entries(result)
    .map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
    .join('');
  const html = `<!doctype html><meta charset="utf-8"><title>Installer proof</title>
    <body style="font:15px system-ui;padding:24px;background:#111;color:#eee">
    <h1 style="color:${result.ok ? '#5c5' : '#e55'}">${result.ok ? 'PASS' : 'FAIL'}: native module loaded in the installed app</h1>
    <table cellpadding="6">${rows}</table></body>`;
  const win = new BrowserWindow({ width: 900, height: 600, webPreferences: { sandbox: true } });
  win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
});

app.on('window-all-closed', () => app.quit());
