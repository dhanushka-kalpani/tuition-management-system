import jwt from 'jsonwebtoken';
import { unauthorized } from '../../common/errors';
import type { AuthUser, Role } from '../../common/types';

interface TokenClaims {
  sub: string;
  role: Role;
  email: string;
  name: string;
  purpose: 'session' | 'socket';
}

const SOCKET_TOKEN_TTL = '5m';

/**
 * Issues and verifies signed JWTs.
 *  - session tokens live in an httpOnly cookie (not readable by JavaScript)
 *  - socket tokens are short-lived and only accepted by the Socket.IO handshake
 */
export class TokenService {
  constructor(
    private readonly secret: string,
    private readonly sessionTtl: string,
  ) {}

  signSession(user: AuthUser): string {
    return this.sign(user, 'session', this.sessionTtl);
  }

  signSocket(user: AuthUser): string {
    return this.sign(user, 'socket', SOCKET_TOKEN_TTL);
  }

  verify(token: string, purpose: TokenClaims['purpose']): AuthUser {
    try {
      const claims = jwt.verify(token, this.secret, { algorithms: ['HS256'] }) as TokenClaims;
      if (claims.purpose !== purpose) throw new Error('wrong token purpose');
      return { userId: claims.sub, role: claims.role, email: claims.email, name: claims.name };
    } catch {
      throw unauthorized('Session expired or invalid. Please sign in again.');
    }
  }

  /** Session lifetime in milliseconds, used for the cookie maxAge. */
  sessionMaxAgeMs(): number {
    return parseDuration(this.sessionTtl);
  }

  private sign(user: AuthUser, purpose: TokenClaims['purpose'], expiresIn: string): string {
    const claims: TokenClaims = { sub: user.userId, role: user.role, email: user.email, name: user.name, purpose };
    return jwt.sign(claims, this.secret, { algorithm: 'HS256', expiresIn: expiresIn as jwt.SignOptions['expiresIn'] });
  }
}

/** Parses "15m", "12h", "7d", "3600" (seconds) into milliseconds. */
export function parseDuration(value: string): number {
  const match = /^(\d+)\s*([smhd]?)$/.exec(value.trim());
  if (!match) return 7 * 24 * 3600 * 1000;
  const amount = Number(match[1]);
  const unit = { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[match[2] as '' | 's' | 'm' | 'h' | 'd'];
  return amount * unit * 1000;
}
