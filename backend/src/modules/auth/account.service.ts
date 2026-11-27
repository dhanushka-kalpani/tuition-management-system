import bcrypt from 'bcryptjs';
import { badRequest, notFound } from '../../common/errors';
import type { BaseEntity, Role } from '../../common/types';
import { nowIso } from '../../common/utils';
import type { Repository } from '../../storage/storage.types';

/** Credentials and login metadata. Profile data lives in the owning module (e.g. students). */
export interface Account extends BaseEntity {
  role: Role;
  email: string;
  name?: string;
  picture?: string;
  passwordHash?: string;
  googleSub?: string;
  lastLoginAt?: string;
}

export const MIN_PASSWORD_LENGTH = 8;
const BCRYPT_ROUNDS = 10;

/**
 * Manages login credentials. Other modules (students) call this to create or
 * remove credentials; they never see password hashes.
 */
export class AccountService {
  constructor(private readonly accounts: Repository<Account>) {}

  findById(id: string): Promise<Account | null> {
    return this.accounts.findById(id);
  }

  async ensureAccount(input: { id: string; role: Role; email: string; name?: string }): Promise<Account> {
    const existing = await this.accounts.findById(input.id);
    if (existing) {
      return this.accounts.update(input.id, { email: input.email.toLowerCase(), name: input.name ?? existing.name, updatedAt: nowIso() });
    }
    const now = nowIso();
    return this.accounts.insert({ ...input, email: input.email.toLowerCase(), createdAt: now, updatedAt: now });
  }

  async setPassword(id: string, password: string): Promise<void> {
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw badRequest(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
    }
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    await this.accounts.update(id, { passwordHash, updatedAt: nowIso() });
  }

  /** Constant-time-ish verification: always runs bcrypt even when the account has no password. */
  async verifyPassword(id: string, password: string): Promise<boolean> {
    const account = await this.accounts.findById(id);
    const hash = account?.passwordHash ?? DUMMY_HASH;
    const valid = await bcrypt.compare(password, hash);
    return Boolean(account?.passwordHash) && valid;
  }

  async recordLogin(id: string, extras: Partial<Pick<Account, 'googleSub' | 'picture' | 'name'>> = {}): Promise<void> {
    await this.accounts.update(id, { ...extras, lastLoginAt: nowIso(), updatedAt: nowIso() });
  }

  async updateEmail(id: string, email: string): Promise<void> {
    if (!(await this.accounts.findById(id))) throw notFound('Account');
    await this.accounts.update(id, { email: email.toLowerCase(), updatedAt: nowIso() });
  }

  async remove(id: string): Promise<void> {
    await this.accounts.delete(id);
  }
}

// Hash of a throwaway value; comparing against it equalises timing for unknown users.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-real-password', BCRYPT_ROUNDS);
