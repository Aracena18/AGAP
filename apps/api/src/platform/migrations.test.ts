import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { migrationDirectories } from './migrate.js';

const legacyUnderscoreMigrations = new Map<string, Set<string>>([
  ['apps/api/src/platform/migrations', new Set([
    '004_login_limit.sql',
    '005_worker.sql',
    '006_staff_provisioning.sql',
    '007_assignments.sql',
    '008_member_portal.sql',
    '009_member_private_boundaries.sql',
    '010_member_login_lookup.sql',
    '011_preview_login_state.sql',
  ])],
]);

const legacyDuplicatePrefixes = new Map<string, Set<string>>([
  ['apps/api/src/modules/evidence/migrations', new Set(['008'])],
]);

describe('migration directory hygiene', () => {
  it('enforces LF-only SQL files, .gitattributes pinning, kebab-case naming, and unique sequence prefixes', async () => {
    const root = process.cwd();
    for (const directory of migrationDirectories) {
      const fullDirectory = resolve(root, directory);
      const gitattributes = await readFile(resolve(fullDirectory, '.gitattributes'), 'utf8');
      expect(gitattributes).toContain('eol=lf');

      const entries = (await readdir(fullDirectory)).filter(name => name.endsWith('.sql')).sort();
      expect(entries.length).toBeGreaterThan(0);

      const allowedUnderscores = legacyUnderscoreMigrations.get(directory) ?? new Set<string>();
      const allowedDuplicates = legacyDuplicatePrefixes.get(directory) ?? new Set<string>();
      const seenPrefixes = new Map<string, string[]>();

      for (const file of entries) {
        const sql = await readFile(resolve(fullDirectory, file), 'utf8');
        expect(sql, `${directory}/${file} must use LF line endings`).not.toContain('\r\n');

        if (!allowedUnderscores.has(file)) {
          expect(file, `${directory}/${file} must follow NNN-kebab-case.sql`).toMatch(/^\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*\.sql$/);
        }

        const prefix = file.slice(0, 3);
        const existing = seenPrefixes.get(prefix) ?? [];
        existing.push(file);
        seenPrefixes.set(prefix, existing);
      }

      for (const [prefix, files] of seenPrefixes.entries()) {
        if (files.length > 1 && !allowedDuplicates.has(prefix)) {
          throw new Error(`Duplicate migration prefix ${prefix} in ${directory}: ${files.join(', ')}`);
        }
      }
    }
  });
});
