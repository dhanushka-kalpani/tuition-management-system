/**
 * Imports a backup bundle file into the CURRENTLY configured storage driver.
 * Typical use: move data from local development storage to Google Drive.
 *
 *   npm run import-backup -- ./data/backups/backup-2026-01-01T00-00-00-000Z-manual.json
 *
 * Records are restored; uploaded files (PDFs, submissions, avatars) are not copied,
 * so file links in imported records will no longer resolve.
 * A safety backup of the target storage is taken first.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { loadConfig } from '../src/config/env';
import { createContainer } from '../src/container';

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Usage: npm run import-backup -- <path-to-backup.json>');
  const container = createContainer(loadConfig());
  await container.storage.initialize();
  const status = await container.storage.status();
  if (!status.connected) throw new Error(`Storage not connected: ${status.message ?? status.driver}`);
  const { restoredCollections } = await container.storage.backups.restoreFromBundle(readFileSync(file), file);
  console.log(`Imported ${restoredCollections.length} collections into ${status.driver}: ${restoredCollections.join(', ')}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
