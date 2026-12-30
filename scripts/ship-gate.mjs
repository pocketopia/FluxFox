import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'ship.config.json'), 'utf8'));
const run = (cmd, label) => {
  console.log('\n▶ [GATE] ' + label + '...');
  try {
    execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
    console.log('✔ [PASS] ' + label);
  } catch {
    console.error('✖ [FAIL] ' + label + ' failed. Aborting delivery.');
    process.exit(1);
  }
};

console.log('\n▶ [GATE] Checking Required Environment Keys...');
const envBlob = ['.env.local', '.env.production', '.env']
  .map((f) => (fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : ''))
  .join('\n');
for (const key of config.requiredEnvKeys || []) {
  if (!new RegExp('^' + key + '=.+', 'm').test(envBlob) && !process.env[key]) {
    console.error('✖ [FAIL] Missing required env key: ' + key);
    process.exit(1);
  }
}
console.log('✔ [PASS] Environment keys verified');

console.log('\n▶ [GATE] Scanning source for forbidden mock/legacy tokens...');
const walk = (dir) => {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory() && !['node_modules', 'dist', '.next', '.git'].includes(e.name)) return walk(full);
    return /\.(ts|tsx|js|jsx|html)$/.test(e.name) ? [full] : [];
  });
};
const hits = [];
for (const dir of config.scanDirectories || ['src']) {
  for (const file of walk(path.join(ROOT, dir))) {
    const txt = fs.readFileSync(file, 'utf8');
    for (const tok of config.forbiddenMockPatterns || []) {
      if (txt.includes(tok)) hits.push(path.relative(ROOT, file) + ' -> "' + tok + '"');
    }
  }
}
if (hits.length) {
  console.error('✖ [FAIL] Forbidden tokens found:\n  ' + hits.join('\n  '));
  process.exit(1);
}
console.log('✔ [PASS] Zero forbidden mock/legacy tokens');

run(config.buildCommand || 'npm run build', 'Next.js Production Bundle Build');
run('npx tsc --noEmit', 'TypeScript Compile');

try {
  const port = new URL(config.devServerUrl).port;
  if (port) execSync(`lsof -ti tcp:${port} | xargs kill -9 2>/dev/null || true`, { stdio: 'ignore' });
} catch {}

run('npx playwright test', 'Playwright Runtime Smoke & Apple Review Audit (Desktop Chrome + iPhone WebKit)');
console.log('\n✅ ALL GATES PASSED FOR ' + config.projectName + '!\n');
