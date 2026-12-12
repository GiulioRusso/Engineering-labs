// Runs every program's real sources (python3, node, g++ -std=c++17, javac/java) on every input and compares
// what they print with the program's `expect`. Usage: node tracer/coding/check-sources.mjs [id ...]
// JAVA_HOME picks the JDK (any JDK 11+, e.g. the one inside an IDE).
import { mkdtempSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PROGRAMS } from './build.mjs';
import { parseSource, LANGS } from './tracer.mjs';

const only = process.argv.slice(2), dir = mkdtempSync(join(tmpdir(), 'coding-')), sh = (cmd, args) => execFileSync(cmd, args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const jdk = (b) => (process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', b) : b);
const RUN = {
  python: (s) => { writeFileSync(join(dir, 'p.py'), s); return sh('python3', ['p.py']); },
  javascript: (s) => { writeFileSync(join(dir, 'p.js'), s); return sh('node', ['p.js']); },
  cpp: (s) => { writeFileSync(join(dir, 'p.cpp'), s); sh('g++', ['-std=c++17', '-O0', '-o', 'p', 'p.cpp']); return sh('./p', []); },
  java: (s) => { writeFileSync(join(dir, 'Main.java'), s); sh(jdk('javac'), ['Main.java']); return sh(jdk('java'), ['-cp', '.', 'Main']); },
};
let bad = 0;
for (const P of PROGRAMS.filter((p) => !only.length || only.includes(p.id))) for (const inp of P.inputs) for (const l of LANGS) {
  const src = parseSource(P.src[l]).lines.join('\n').replace(/\{\{(\w+)\}\}/g, (m, k) => inp.args[k]) + '\n';
  const want = (P.expect(inp.args)[l] || P.expect(inp.args)['*']).join('\n');
  let got; try { got = RUN[l](src).trimEnd(); } catch (e) { got = `ERROR ${e.stderr || e.message}`; }
  if (got !== want.trimEnd()) { bad++; console.log(`✗ ${P.id} [${inp.label}] ${l}\n  want: ${want.replace(/\n/g, ' | ')}\n  got:  ${got.replace(/\n/g, ' | ').slice(0, 400)}`); }
}
console.log(bad ? `${bad} mismatch(es)` : 'all sources print what they should');
process.exit(bad ? 1 : 0);
