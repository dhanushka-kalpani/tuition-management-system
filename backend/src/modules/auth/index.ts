import { createAuthenticate } from '../../middleware/authenticate';
import { createOAuthClient } from '../../integrations/google-drive/google-oauth-client';
import type { ModuleContext } from '../module-context';
import type { StudentService } from '../students/students.service';
import { AccountService, type Account } from './account.service';
import { createAuthRouter } from './auth.routes';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';

export { AccountService, AuthService, TokenService };

/** Account storage is created first because the students module needs it to create credentials. */
export function createAccountService({ storage }: ModuleContext): AccountService {
  return new AccountService(storage.collection<Account>('accounts'));
}

export function createAuthModule(context: ModuleContext, accounts: AccountService, students: StudentService) {
  const { config, storage, logger } = context;
  const tokens = new TokenService(config.auth.jwtSecret, config.auth.jwtExpiresIn);
  const service = new AuthService(config, accounts, students, tokens, storage.driveConnection, () => createOAuthClient(config), logger);
  const authenticate = createAuthenticate(service, config.auth.cookieName);
  return { service, authenticate, router: createAuthRouter(service, tokens, config, authenticate) };
}
