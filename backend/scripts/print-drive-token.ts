/**
 * Prints the teacher's decrypted Google Drive refresh token so it can be set as
 * GOOGLE_DRIVE_REFRESH_TOKEN on hosts without a persistent disk.
 * Treat the output like a password. Run it where the teacher signed in:
 *
 *   npm run drive:token
 */
import 'dotenv/config';
import { loadConfig } from '../src/config/env';
import { DriveTokenStore } from '../src/integrations/google-drive/drive-token-store';

async function main() {
  const config = loadConfig();
  const token = await new DriveTokenStore(config.storage.dataDir, config.storage.tokenEncryptionKey).getRefreshToken();
  if (!token) throw new Error('No stored Drive token found. Sign in as the teacher with Google first.');
  console.log(token);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
