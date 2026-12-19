#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync, execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const DEFAULTS = {
  pattern: 'mae-ploy-chicken-*.zip',
  workspace: 'd:\\Job_\\Python\\Codepython\\Cloudflare',
  project: 'kid-chicken-farmer',
  branch: 'main',
  publicItems: 'index.html,assets,css,js,lib',
};

const MIME_MAP = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'application/javascript; charset=utf-8',
  mjs: 'application/javascript; charset=utf-8',
  json: 'application/json',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  woff: 'font/woff',
  txt: 'text/plain; charset=utf-8',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  wasm: 'application/wasm',
};

function printHelp() {
  console.log(`Usage: node patch_deploy.mjs [options]

Options:
  --zip <path|latest>   Patch ZIP path, or "latest" in ~/Downloads (pattern: ${DEFAULTS.pattern})
  --pattern <glob>      Filename glob in ~/Downloads when --zip latest (default: ${DEFAULTS.pattern})
  --workspace <dir>     Workspace directory (default: ${DEFAULTS.workspace})
  --project <name>      Cloudflare Pages project name (default: ${DEFAULTS.project})
  --branch <name>       Deployment branch (default: ${DEFAULTS.branch})
  --public <csv>        Public files/dirs to upload (default: ${DEFAULTS.publicItems})
  --account-id <id>     Override Cloudflare account ID
  --test-cmd <cmd>      Custom unit test command (default: auto-runs node tests/sim.test.js)
  --skip-sync           Skip ZIP extraction/sync and deploy current workspace
  --skip-test           Skip unit tests
  --skip-verify         Skip post-deploy HTTP verification
  --dry-run             Validate, test, check auth & missing delta without modifying workspace or deploying
  -h, --help            Show help`);
}

function parseArgs(argv) {
  const opts = {
    zip: null,
    pattern: DEFAULTS.pattern,
    workspace: DEFAULTS.workspace,
    project: DEFAULTS.project,
    branch: DEFAULTS.branch,
    publicItems: DEFAULTS.publicItems,
    accountId: null,
    testCmd: null,
    skipSync: false,
    skipTest: false,
    skipVerify: false,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${a}`);
      return argv[++i];
    };
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--zip') opts.zip = next();
    else if (a === '--pattern') opts.pattern = next();
    else if (a === '--workspace') opts.workspace = path.resolve(next());
    else if (a === '--project') opts.project = next();
    else if (a === '--branch') opts.branch = next();
    else if (a === '--public') opts.publicItems = next();
    else if (a === '--account-id') opts.accountId = next();
    else if (a === '--test-cmd') opts.testCmd = next();
    else if (a === '--skip-sync') opts.skipSync = true;
    else if (a === '--skip-test') opts.skipTest = true;
    else if (a === '--skip-verify') opts.skipVerify = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else throw new Error(`Unknown option: ${a}`);
  }
  return opts;
}

function resolveCfPackage() {
  const candidates = [
    path.join(path.dirname(process.execPath), 'node_modules', 'cf'),
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'cf'),
  ];
  for (const dir of candidates) {
    if (dir && fs.existsSync(path.join(dir, 'bin', 'cf'))) return dir;
  }
  try {
    const npmCmd = process.platform === 'win32'
      ? path.join(path.dirname(process.execPath), 'npm.cmd')
      : 'npm';
    const root = execFileSync(npmCmd, ['root', '-g'], {
      encoding: 'utf8',
      shell: process.platform === 'win32',
    }).trim();
    const dir = path.join(root, 'cf');
    if (fs.existsSync(path.join(dir, 'bin', 'cf'))) return dir;
  } catch {
    // ignore fallback error
  }
  throw new Error('Global "cf" package not found. Install it with: npm install --global cf');
}

function runCf(cfBin, args) {
  return execFileSync(process.execPath, [cfBin, ...args], {
    encoding: 'utf8',
    cwd: os.tmpdir(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function globToRegex(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i');
}

function resolveZipPath(zipArg, pattern) {
  if (!zipArg) return null;
  if (zipArg.toLowerCase() !== 'latest') {
    const resolved = path.resolve(zipArg);
    if (!fs.existsSync(resolved)) throw new Error(`ZIP not found: ${resolved}`);
    return resolved;
  }
  const dlDir = path.join(os.homedir(), 'Downloads');
  if (!fs.existsSync(dlDir)) throw new Error(`Downloads folder not found: ${dlDir}`);
  const rx = globToRegex(pattern);
  const matches = fs
    .readdirSync(dlDir, { withFileTypes: true })
    .filter((e) => e.isFile() && rx.test(e.name))
    .map((e) => {
      const full = path.join(dlDir, e.name);
      return { full, mtimeMs: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  if (matches.length === 0) {
    throw new Error(`No ZIP matching "${pattern}" in ${dlDir}`);
  }
  return matches[0].full;
}

function extractZip(zipPath, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const psScript = `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`;
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const entries = fs.readdirSync(destDir, { withFileTypes: true });
  const files = entries.filter((e) => e.isFile());
  const dirs = entries.filter((e) => e.isDirectory());
  let sourceRoot = destDir;
  if (files.length === 0 && dirs.length === 1) {
    const inner = path.join(destDir, dirs[0].name);
    if (fs.existsSync(path.join(inner, 'index.html'))) sourceRoot = inner;
  }
  if (!fs.existsSync(path.join(sourceRoot, 'index.html'))) {
    throw new Error('Extracted ZIP does not contain index.html at root or single wrapper folder');
  }
  return sourceRoot;
}

function countAllFiles(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === '.cloudflare' || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countAllFiles(full);
    else if (entry.isFile()) count++;
  }
  return count;
}

function cleanSyncDir(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(dstDir)) {
    fs.rmSync(path.join(dstDir, entry), { recursive: true, force: true });
  }
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    fs.cpSync(path.join(srcDir, entry.name), path.join(dstDir, entry.name), {
      recursive: true,
      force: true,
    });
  }
}

function runTests(cwd, opts) {
  if (opts.skipTest) return 'skipped';
  let out = '';
  if (opts.testCmd) {
    out = execSync(opts.testCmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } else {
    const simTest = path.join(cwd, 'tests', 'sim.test.js');
    if (!fs.existsSync(simTest)) return 'none';
    out = execFileSync(process.execPath, ['tests/sim.test.js'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  const lines = out
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines[lines.length - 1] || 'passed';
}

function collectPublicFiles(rootDir, publicCsv) {
  const names = publicCsv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const collected = [];
  const skipNames = new Set(['.git', '.cloudflare', 'node_modules']);

  function walk(relPosix) {
    const full = path.join(rootDir, relPosix);
    for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
      if (skipNames.has(entry.name)) continue;
      const childRel = `${relPosix}/${entry.name}`;
      if (entry.isDirectory()) walk(childRel);
      else if (entry.isFile()) collected.push({ full: path.join(rootDir, childRel), relPosix: childRel });
    }
  }

  for (const name of names) {
    const full = path.join(rootDir, name);
    if (!fs.existsSync(full)) continue;
    const st = fs.statSync(full);
    if (st.isFile()) collected.push({ full, relPosix: name.replace(/\\/g, '/') });
    else if (st.isDirectory()) walk(name.replace(/\\/g, '/'));
  }
  return collected;
}

async function cfJson(url, opts) {
  const res = await fetch(url, opts);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`HTTP ${res.status} non-JSON from ${url}: ${text.slice(0, 200)}`);
  }
  if (!res.ok || data.success === false) {
    throw new Error(`HTTP ${res.status} from ${url}: ${JSON.stringify(data.errors || data).slice(0, 300)}`);
  }
  return data;
}

function checkAuth(cfBin, explicitAccountId) {
  let raw;
  try {
    raw = runCf(cfBin, ['auth', 'whoami']);
  } catch (err) {
    const msg = err.stderr || err.message || 'cf auth whoami failed';
    const e = new Error(msg.trim());
    e.code = 'NETWORK_OR_AUTH';
    throw e;
  }
  const whoami = JSON.parse(raw);
  if (!whoami.authenticated || !whoami.tokenValid) {
    const e = new Error(whoami.error || 'Cloudflare token invalid or network blocked (check external WiFi / run cf auth login)');
    e.code = 'NETWORK_OR_AUTH';
    throw e;
  }
  const accountId = explicitAccountId || whoami.accounts?.[0]?.id;
  if (!accountId) {
    const e = new Error('No Cloudflare account ID found in cf auth whoami');
    e.code = 'NETWORK_OR_AUTH';
    throw e;
  }
  const match = typeof whoami.authSource === 'string' && whoami.authSource.match(/OAuth token from (.+)$/);
  const authPath = match
    ? match[1].trim()
    : path.join(process.env.APPDATA || '', 'xdg.config', 'cloudflare', 'config', 'default.json');
  return { accountId, authPath };
}

async function verifyLive(cfBin, project, deploymentId, rootDir, publicFiles) {
  // Poll deployment until success (max 30s)
  for (let i = 0; i < 15; i++) {
    const raw = runCf(cfBin, ['pages', 'projects', 'deployments', 'get', '--project-name', project, deploymentId]);
    const dep = JSON.parse(raw);
    const st = dep.latest_stage?.status;
    if (st === 'success') break;
    if (st === 'failure' || st === 'canceled') {
      throw new Error(`Pages deployment ${deploymentId} stage ${dep.latest_stage?.name} ended with status=${st}`);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }

  const baseUrl = `https://${project}.pages.dev`;
  const indexLocal = fs.readFileSync(path.join(rootDir, 'index.html'));
  const checks = [{ url: `${baseUrl}/`, expectedBytes: indexLocal.length, isIndex: true }];

  const jsSample = publicFiles.find((f) => f.relPosix === 'js/game/sprites.js') || publicFiles.find((f) => f.relPosix.endsWith('.js'));
  const cssSample = publicFiles.find((f) => f.relPosix.endsWith('.css'));
  if (jsSample) checks.push({ url: `${baseUrl}/${jsSample.relPosix}`, expectedBytes: fs.statSync(jsSample.full).size });
  if (cssSample) checks.push({ url: `${baseUrl}/${cssSample.relPosix}`, expectedBytes: fs.statSync(cssSample.full).size });

  for (const c of checks) {
    let ok = false;
    let lastErr = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(c.url);
        const buf = Buffer.from(await res.arrayBuffer());
        if (res.status === 200 && buf.length === c.expectedBytes) {
          ok = true;
          break;
        }
        lastErr = `status=${res.status} bytes=${buf.length} (expected ${c.expectedBytes})`;
      } catch (err) {
        lastErr = err.message;
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    if (!ok) throw new Error(`Live verify failed for ${c.url}: ${lastErr}`);
  }

  // Confirm excluded README.md does not leak if present in workspace
  if (fs.existsSync(path.join(rootDir, 'README.md'))) {
    const res = await fetch(`${baseUrl}/README.md`);
    if (res.status === 200) {
      const txt = await res.text();
      if (txt.includes('วิธีเล่น') || txt.includes('## Test')) {
        throw new Error('Excluded README.md leaked on live site!');
      }
    }
  }
  return true;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const cfPkgDir = resolveCfPackage();
  const cfBin = path.join(cfPkgDir, 'bin', 'cf');
  const blake3 = require(path.join(cfPkgDir, 'node_modules', 'blake3-wasm'));

  const zipPath = opts.skipSync ? null : resolveZipPath(opts.zip, opts.pattern);
  let tempDir = null;

  try {
    let inspectDir = opts.workspace;
    if (zipPath) {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-pages-zip-'));
      inspectDir = extractZip(zipPath, tempDir);
    } else if (!fs.existsSync(path.join(inspectDir, 'index.html'))) {
      throw new Error(`index.html not found in workspace: ${inspectDir}`);
    }

    // Run unit tests in inspectDir BEFORE overwriting workspace
    const testSummary = runTests(inspectDir, opts);

    // Sync workspace only in live mode
    if (zipPath && !opts.dryRun) {
      cleanSyncDir(inspectDir, opts.workspace);
      inspectDir = opts.workspace;
    }

    const workspaceFiles = countAllFiles(inspectDir);
    const publicFiles = collectPublicFiles(inspectDir, opts.publicItems);
    if (publicFiles.length === 0) {
      throw new Error('No public files matched --public');
    }

    // Auth & account check
    const { accountId, authPath } = checkAuth(cfBin, opts.accountId);

    // Compute BLAKE3 hashes & manifest
    const manifest = {};
    const byHash = new Map();
    let totalBytes = 0;

    for (const { full, relPosix } of publicFiles) {
      const bytes = fs.readFileSync(full);
      totalBytes += bytes.length;
      const b64 = bytes.toString('base64');
      const ext = path.extname(relPosix).slice(1).toLowerCase();
      const hash = blake3.hash(Buffer.from(b64 + ext, 'utf8')).toString('hex').slice(0, 32);
      const contentType = MIME_MAP[ext] || 'application/octet-stream';
      manifest['/' + relPosix] = hash;
      if (!byHash.has(hash)) {
        byHash.set(hash, { key: hash, value: b64, metadata: { contentType }, base64: true });
      }
    }

    const allHashes = Array.from(byHash.keys());
    const tokenRaw = runCf(cfBin, ['pages', 'projects', 'get-upload-token', opts.project]);
    const uploadJwt = JSON.parse(tokenRaw).jwt;
    if (!uploadJwt) throw new Error('Failed to get upload JWT');

    const missingResp = await cfJson('https://api.cloudflare.com/client/v4/pages/assets/check-missing', {
      method: 'POST',
      headers: { Authorization: `Bearer ${uploadJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ hashes: allHashes }),
    });
    const missingHashes = missingResp.result || [];
    const publicMb = Number((totalBytes / 1024 / 1024).toFixed(2));

    if (opts.dryRun) {
      console.log(
        JSON.stringify({
          status: 'dry_run',
          zip: zipPath,
          workspace_files: workspaceFiles,
          public_files: publicFiles.length,
          public_mb: publicMb,
          would_upload_delta: missingHashes.length,
          cached_reused: allHashes.length - missingHashes.length,
          tests: testSummary,
          project: opts.project,
          url: `https://${opts.project}.pages.dev`,
        })
      );
      return;
    }

    // Upload delta batches
    const MAX_BATCH_FILES = 15;
    const MAX_BATCH_BYTES = 4 * 1024 * 1024;
    let batch = [];
    let batchSize = 0;

    const flush = async () => {
      if (batch.length === 0) return;
      await cfJson('https://api.cloudflare.com/client/v4/pages/assets/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${uploadJwt}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      });
      batch = [];
      batchSize = 0;
    };

    for (const h of missingHashes) {
      const item = byHash.get(h);
      const itemLen = item.value.length + 128;
      if (batch.length >= MAX_BATCH_FILES || (batch.length > 0 && batchSize + itemLen > MAX_BATCH_BYTES)) {
        await flush();
      }
      batch.push(item);
      batchSize += itemLen;
    }
    await flush();

    // Upsert hashes
    await cfJson('https://api.cloudflare.com/client/v4/pages/assets/upsert-hashes', {
      method: 'POST',
      headers: { Authorization: `Bearer ${uploadJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ hashes: allHashes }),
    });

    // Create deployment
    const oauthToken = JSON.parse(fs.readFileSync(authPath, 'utf8')).oauth_token;
    if (!oauthToken) throw new Error(`Missing oauth_token in ${authPath}`);
    const form = new FormData();
    form.append('manifest', JSON.stringify(manifest));
    form.append('branch', opts.branch);

    const depResp = await cfJson(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/pages/projects/${opts.project}/deployments`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${oauthToken}` },
        body: form,
      }
    );
    const deploymentId = depResp.result.id;

    let verifyOk = false;
    if (!opts.skipVerify) {
      verifyOk = await verifyLive(cfBin, opts.project, deploymentId, inspectDir, publicFiles);
    }

    console.log(
      JSON.stringify({
        status: 'ok',
        zip: zipPath,
        workspace_files: workspaceFiles,
        public_files: publicFiles.length,
        public_mb: publicMb,
        uploaded_delta: missingHashes.length,
        cached_reused: allHashes.length - missingHashes.length,
        tests: testSummary,
        deployment_id: deploymentId,
        url: `https://${opts.project}.pages.dev`,
        verify_ok: verifyOk,
      })
    );
  } finally {
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  const code = err.code || 'DEPLOY_ERROR';
  console.log(JSON.stringify({ status: 'error', code, message: err.message }));
  process.exit(code === 'NETWORK_OR_AUTH' ? 2 : 1);
});
