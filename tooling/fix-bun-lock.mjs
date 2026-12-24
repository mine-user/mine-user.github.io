import { readFileSync, writeFileSync } from 'node:fs';

const LF = String.fromCharCode(10);
const text = readFileSync('bun.lock', 'utf8');
const lines = text.split(LF);
const keyOf = (l) => {
  const m = l.match(/^ {4}"([^"]+)": \[/);
  return m ? m[1] : null;
};

const count = new Map();
for (const l of lines) {
  const k = keyOf(l);
  if (k) count.set(k, (count.get(k) || 0) + 1);
}

const dropped = [];
const kept = lines.filter((l) => {
  const k = keyOf(l);
  if (!k || count.get(k) === 1) return true;
  if (l.indexOf('@16.4.6') > -1) {
    dropped.push(k);
    return false;
  }
  return true;
});

if (dropped.length === 0) {
  console.error('no duplicate 16.4.6 entries found');
  process.exit(1);
}

const left = new Map();
for (const l of kept) {
  const k = keyOf(l);
  if (k) left.set(k, (left.get(k) || 0) + 1);
}
const stillDup = [...left.entries()].filter(([, n]) => n > 1).map(([k]) => k);
if (stillDup.length) {
  console.error('duplicates remain: ' + stillDup.join(', '));
  process.exit(1);
}

writeFileSync('bun.lock', kept.join(LF));
console.log('dropped ' + dropped.length + ': ' + dropped.join(', '));
