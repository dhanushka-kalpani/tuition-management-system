import path from 'node:path';
import { z } from 'zod';

/**
 * Application configuration.
 *
 * Every setting comes from environment variables and is validated once at
 * start-up so misconfiguration fails fast with a readable message instead of
 * surfacing later as an obscure runtime error. See `.env.example` for the
 * meaning of each variable.
 */
const booleanFlag = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4100),

    /** Public URL of the React app. Used for CORS and post-login redirects. */
    FRONTEND_URL: z.string().url().default('http://localhost:5173'),
    /** Extra comma-separated origins allowed by CORS (e.g. Vercel preview URLs). */
    CORS_ORIGINS: z.string().default(''),

    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long'),
    JWT_EXPIRES_IN: z.string().default('7d'),
    /** Defaults to true in production. Must be true when COOKIE_SAMESITE=none. */
    COOKIE_SECURE: booleanFlag.optional(),
    /** Use "none" only if the frontend calls the API cross-site without a proxy. */
    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),

    /** The single Google account that is granted the teacher role. */
    TEACHER_EMAIL: z.string().email(),
    TEACHER_NAME: z.string().default('Teacher'),

    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    /** Must exactly match an "Authorized redirect URI" in Google Cloud Console. */
    GOOGLE_REDIRECT_URI: z.string().url().optional(),

    /** "local" keeps data on disk (dev/tests); "google-drive" uses the teacher's Drive. */
    STORAGE_DRIVER: z.enum(['local', 'google-drive']).default('local'),
    /** Local data directory: JSON database (local driver) and encrypted Drive token. */
    DATA_DIR: z.string().default('./data'),
    DRIVE_ROOT_FOLDER_NAME: z.string().default('TuitionManagement'),
    /** Optional: supply the teacher's Drive refresh token directly (useful on hosts without a persistent disk). */
    GOOGLE_DRIVE_REFRESH_TOKEN: z.string().optional(),
    /** 32+ character secret used to encrypt the stored Drive refresh token. Falls back to JWT_SECRET. */
    TOKEN_ENCRYPTION_KEY: z.string().min(32).optional(),

    /** Enables a password-less "sign in as demo user" endpoint. Never allowed in production. */
    ENABLE_DEV_LOGIN: booleanFlag.default('false'),
    MAX_UPLOAD_MB: z.coerce.number().positive().default(15),

    JOBS_ENABLED: booleanFlag.default('true'),
    JOB_INTERVAL_MINUTES: z.coerce.number().positive().default(15),
    BACKUP_INTERVAL_HOURS: z.coerce.number().min(0).default(24),
    BACKUP_RETENTION: z.coerce.number().int().positive().default(14),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.ENABLE_DEV_LOGIN) {
      ctx.addIssue({ code: 'custom', path: ['ENABLE_DEV_LOGIN'], message: 'Dev login cannot be enabled in production' });
    }
    if (env.STORAGE_DRIVER === 'google-drive' && !(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI)) {
      ctx.addIssue({
        code: 'custom',
        path: ['STORAGE_DRIVER'],
        message: 'google-drive storage requires GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REDIRECT_URI',
      });
    }
  });

export interface AppConfig {
  env: 'development' | 'test' | 'production';
  isProduction: boolean;
  port: number;
  frontendUrl: string;
  corsOrigins: string[];
  auth: {
    jwtSecret: string;
    jwtExpiresIn: string;
    cookieName: string;
    cookieSecure: boolean;
    cookieSameSite: 'lax' | 'strict' | 'none';
    teacherEmail: string;
    teacherName: string;
    devLoginEnabled: boolean;
  };
  google: {
    clientId?: string;
    clientSecret?: string;
    redirectUri?: string;
    enabled: boolean;
  };
  storage: {
    driver: 'local' | 'google-drive';
    dataDir: string;
    driveRootFolderName: string;
    driveRefreshToken?: string;
    tokenEncryptionKey: string;
    backupIntervalHours: number;
    backupRetention: number;
  };
  uploads: { maxBytes: number };
  jobs: { enabled: boolean; intervalMinutes: number };
}

/** Parses and validates raw environment variables into a typed config object. */
export function loadConfig(rawEnv: NodeJS.ProcessEnv = process.env): AppConfig {
  // Treat empty values (e.g. "GOOGLE_CLIENT_ID=" copied from .env.example) as unset.
  const definedEnv = Object.fromEntries(Object.entries(rawEnv).filter(([, value]) => value !== undefined && value.trim() !== ''));
  const parsed = envSchema.safeParse(definedEnv);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  const env = parsed.data;
  const isProduction = env.NODE_ENV === 'production';
  const cookieSecure = env.COOKIE_SECURE ?? (isProduction || env.COOKIE_SAMESITE === 'none');

  return {
    env: env.NODE_ENV,
    isProduction,
    port: env.PORT,
    frontendUrl: env.FRONTEND_URL.replace(/\/$/, ''),
    corsOrigins: [env.FRONTEND_URL, ...env.CORS_ORIGINS.split(',')]
      .map((origin) => origin.trim().replace(/\/$/, ''))
      .filter(Boolean),
    auth: {
      jwtSecret: env.JWT_SECRET,
      jwtExpiresIn: env.JWT_EXPIRES_IN,
      cookieName: 'tms_session',
      cookieSecure,
      cookieSameSite: env.COOKIE_SAMESITE,
      teacherEmail: env.TEACHER_EMAIL.toLowerCase(),
      teacherName: env.TEACHER_NAME,
      devLoginEnabled: env.ENABLE_DEV_LOGIN,
    },
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUri: env.GOOGLE_REDIRECT_URI,
      enabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI),
    },
    storage: {
      driver: env.STORAGE_DRIVER,
      dataDir: path.resolve(env.DATA_DIR),
      driveRootFolderName: env.DRIVE_ROOT_FOLDER_NAME,
      driveRefreshToken: env.GOOGLE_DRIVE_REFRESH_TOKEN,
      tokenEncryptionKey: env.TOKEN_ENCRYPTION_KEY ?? env.JWT_SECRET,
      backupIntervalHours: env.BACKUP_INTERVAL_HOURS,
      backupRetention: env.BACKUP_RETENTION,
    },
    uploads: { maxBytes: env.MAX_UPLOAD_MB * 1024 * 1024 },
    jobs: { enabled: env.JOBS_ENABLED, intervalMinutes: env.JOB_INTERVAL_MINUTES },
  };
}
