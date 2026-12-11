#!/usr/bin/env node
// Make Healthray featured images from the command line, with the same renderer as the studio page (index.html + script.js).
// Usage:   node make-covers.mjs covers.txt [output-folder]
// Needs:   Node 22 or newer and Chrome or Edge installed. No internet needed: the font is in fonts/.
// covers.txt: one post per line   URL | Post ID | Post title | Topic | Style | Detail | Evidence   (see PROMPT-for-ChatGPT.md)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const studio = path.join(here, 'index.html');
const input = process.argv[2];
const outDir = path.resolve(process.argv[3] || 'covers');
const LIMIT = 100 * 1024;

function fail(msg) { console.error('\nStopped: ' + msg); process.exit(1); }
if (!input) fail('give the list file, for example:  node make-covers.mjs covers.txt');
if (!fs.existsSync(input)) fail('cannot find ' + input);
for (const f of ['index.html', 'script.js', 'library.js', 'style.css', 'fonts']) if (!fs.existsSync(path.join(here, f))) fail(f + ' must sit next to make-covers.mjs (keep the kit folder together)');
if (typeof WebSocket === 'undefined') fail('this needs Node 22 or newer (node --version shows ' + process.version + ')');

function findBrowser() {
  const env = process.env.CHROME_PATH;
  if (env && fs.existsSync(env)) return env;
  const pf = process.env.ProgramFiles || 'C:\\Program Files', pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', local = process.env.LOCALAPPDATA || '';
  const list = {
    win32: [pf + '\\Google\\Chrome\\Application\\chrome.exe', pf86 + '\\Google\\Chrome\\Application\\chrome.exe', local + '\\Google\\Chrome\\Application\\chrome.exe', pf86 + '\\Microsoft\\Edge\\Application\\msedge.exe', pf + '\\Microsoft\\Edge\\Application\\msedge.exe'],
    darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium'],
    linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
  }[process.platform] || [];
  return list.find(p => p && fs.existsSync(p));
}
const browserPath = findBrowser();
if (!browserPath) fail('no Chrome or Edge found. Install Chrome, or set CHROME_PATH to the browser program.');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'healthray-covers-'));
// Chrome's launcher can hand off to a background process and exit at once, so find the browser through
// the DevToolsActivePort file it writes into its profile, not through the launcher process.
spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--disable-extensions', pathToFileURL(studio).href], { stdio: 'ignore' }).on('error', e => fail('could not start the browser: ' + e.message));
let port, browserWsPath;
for (let i = 0; i < 100 && !port; i++) {
  try { [port, browserWsPath] = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').trim().split(/\r?\n/); } catch {}
  if (!port) await new Promise(r => setTimeout(r, 200));
}
if (!port) fail('the browser did not start. Set CHROME_PATH to Chrome or Edge and try again.');
async function closeBrowser() {
  await new Promise(res => { try { const b = new WebSocket('ws://127.0.0.1:' + port + browserWsPath); b.onopen = () => { b.send(JSON.stringify({ id: 1, method: 'Browser.close' })); setTimeout(res, 800); }; b.onerror = () => res(); } catch { res(); } });
  for (let i = 0; i < 10; i++) { try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch { await new Promise(r => setTimeout(r, 300)); } }
}
async function stop(msg) { console.error('\nStopped: ' + msg); await closeBrowser(); process.exit(1); }

let page;
for (let i = 0; i < 50 && !page; i++) {
  const list = await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json()).catch(() => []);
  page = list.find(t => t.type === 'page' && t.url.startsWith('file:'));
  if (!page) await new Promise(r => setTimeout(r, 200));
}
if (!page) await stop('could not open the studio page in the browser');

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('could not connect to the browser')); }).catch(e => stop(e.message));
let nextId = 1; const waiting = new Map();
ws.onmessage = ev => { const msg = JSON.parse(ev.data); if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); } };
async function run(expression) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  const msg = await new Promise(r => waiting.set(id, r));
  if (msg.error) throw new Error(msg.error.message);
  if (msg.result.exceptionDetails) throw new Error(msg.result.exceptionDetails.exception?.description || msg.result.exceptionDetails.text);
  return msg.result.result.value;
}

// wait for the page script, then for the bundled Mulish font
for (let i = 0; i < 100; i++) { if (await run('!!(window.FeaturedStudio && window.FeaturedStudio.makeOne)').catch(() => false)) break; await new Promise(r => setTimeout(r, 200)); }
const fontsOk = await run(`(async()=>{ const F=['900 100px Mulish','800 80px Mulish','600 40px Mulish']; await Promise.race([Promise.all(F.map(f=>document.fonts.load(f,'A'+String.fromCharCode(0x20B9)))),new Promise(r=>setTimeout(r,15000))]); return F.every(f=>document.fonts.check(f,'A')); })()`).catch(e => stop('the studio page did not start: ' + e.message));
if (!fontsOk) await stop('the Mulish font did not load. Keep the fonts folder next to index.html.');

const text = fs.readFileSync(input, 'utf8');
const { rows, errors, warnings } = await run('FeaturedStudio.parseRows(' + JSON.stringify(text) + ')');
if (errors.length) await stop('fix these lines in ' + input + ':\n  ' + errors.join('\n  '));
if (!rows.length) await stop('no posts found in ' + input);

fs.mkdirSync(outDir, { recursive: true });
const head = await run('FeaturedStudio.indexHead');
const index = [head], library = [], seen = new Set();
const cell = s => /[",\n]/.test(String(s ?? '')) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s ?? '');
console.log('Making ' + rows.length + ' image' + (rows.length === 1 ? '' : 's') + ' into ' + outDir);
for (const row of rows) {
  const r = await run(`FeaturedStudio.makeOne(${JSON.stringify(row)}).then(r=>new Promise(res=>{ const f=new FileReader(); f.onload=()=>res({b64:String(f.result).split(',')[1],type:r.blob.type,size:r.size,file:r.file,style:r.style,row:FeaturedStudio.indexRow(${JSON.stringify(row)},r),library:r.library}); f.readAsDataURL(r.blob); }))`).catch(e => stop(e.message));
  if (r.type !== 'image/webp' || r.size >= LIMIT) await stop(r.file + ' came out as ' + r.type + ', ' + r.size + ' bytes');
  if (seen.has(r.file)) await stop('two lines make the same file name: ' + r.file);
  seen.add(r.file);
  fs.writeFileSync(path.join(outDir, r.file), Buffer.from(r.b64, 'base64'));
  index.push(r.row); library.push(JSON.stringify(r.library));
  console.log('  ' + r.file.padEnd(72) + (r.size / 1024).toFixed(1).padStart(6) + ' KB   ' + r.style);
}
fs.writeFileSync(path.join(outDir, '_image-index.csv'), '\ufeff' + index.map(r => r.map(cell).join(',')).join('\n'));
fs.writeFileSync(path.join(outDir, '_library-lines.js'), '// Paste these lines at the TOP of the list in library.js once the images are live on the blog.\n' + library.join(',\n') + ',\n');
for (const w of warnings) console.log('  Note: ' + w);
console.log('Done. ' + rows.length + ' WebP files (1200 x 750, under 100 KB), _image-index.csv and _library-lines.js');
ws.close();
await closeBrowser();
process.exit(0);
