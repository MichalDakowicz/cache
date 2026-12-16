// Rebuilds supabase/tests/images_migration_check.sql: the images migration's full body, then the
// checks of images_dryrun.sql, in one transaction that is rolled back. Run from the repo root.
import { readFileSync, writeFileSync } from 'node:fs';

const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const migration = read('supabase/migrations/20261216100000_images.sql').trimEnd() + '\n';
const dry = read('supabase/tests/images_dryrun.sql');
const start = dry.indexOf('\nbegin;\n') + '\nbegin;\n'.length;
const body = dry.slice(start, dry.lastIndexOf('rollback;')).trimEnd() + '\n';
const out = read('supabase/tests/images_migration_check.sql');
const head = out.slice(0, out.indexOf('-- The migration ---'));
const rule = (title) => `-- ${title} ${'-'.repeat(96 - title.length)}\n\n`;

writeFileSync(
  'supabase/tests/images_migration_check.sql',
  `${head}${rule('The migration')}${migration}\n${rule('The dry run')}${body}\nrollback;\n`,
);
