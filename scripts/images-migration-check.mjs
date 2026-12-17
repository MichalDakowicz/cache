// Rebuilds the images migration checks in supabase/tests/: each one keeps its own header, then
// the migration's full body, then the checks of its dry run, in one transaction that is rolled
// back. Run from the repo root.
import { readFileSync, writeFileSync } from 'node:fs';

const CHECKS = [
  ['20261216100000_images', 'images_dryrun', 'images_migration_check'],
  ['20261217100000_images_line_match', 'images_line_match_dryrun', 'images_line_match_check'],
];

const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const rule = (title) => `-- ${title} ${'-'.repeat(96 - title.length)}\n\n`;

for (const [migrationName, dryName, checkName] of CHECKS) {
  const migration = read(`supabase/migrations/${migrationName}.sql`).trimEnd() + '\n';
  const dry = read(`supabase/tests/${dryName}.sql`);
  const start = dry.indexOf('\nbegin;\n') + '\nbegin;\n'.length;
  const body = dry.slice(start, dry.lastIndexOf('rollback;')).trimEnd() + '\n';
  const path = `supabase/tests/${checkName}.sql`;
  const out = read(path);
  const head = out.slice(0, out.indexOf('-- The migration ---'));
  writeFileSync(path, `${head}${rule('The migration')}${migration}\n${rule('The dry run')}${body}\nrollback;\n`);
}
