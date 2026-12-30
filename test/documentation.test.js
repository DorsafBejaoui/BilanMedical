// Les sessions Claude s'orientent grâce aux liens entre fiches : un lien cassé
// leur fait perdre une règle sans que personne ne le voie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const IGNORED = ['node_modules', '.git', 'dist', 'dist-electron', 'data'];

function markdownFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (IGNORED.includes(entry.name)) return [];
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return markdownFiles(path);
    return entry.name.endsWith('.md') ? [path] : [];
  });
}

test('aucun lien cassé entre les documents', () => {
  const files = markdownFiles(ROOT);
  assert.ok(files.some((f) => f.endsWith('CLAUDE.md')));
  const broken = files.flatMap((file) =>
    [...readFileSync(file, 'utf-8').replace(/```[\s\S]*?```/g, '').matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)/g)]
      .map((m) => m[1])
      .filter((link) => !existsSync(join(dirname(file), decodeURIComponent(link))))
      .map((link) => `${relative(ROOT, file)} → ${link}`)
  );
  assert.deepEqual(broken, []);
});
