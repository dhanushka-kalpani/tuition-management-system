/** Small structured logger. Swap for pino/winston later without touching call sites. */
export interface Logger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

function format(level: string, message: string, meta?: Record<string, unknown>): string {
  const base = `${new Date().toISOString()} [${level}] ${message}`;
  return meta && Object.keys(meta).length ? `${base} ${JSON.stringify(meta)}` : base;
}

export const consoleLogger: Logger = {
  info: (message, meta) => console.log(format('info', message, meta)),
  warn: (message, meta) => console.warn(format('warn', message, meta)),
  error: (message, meta) => console.error(format('error', message, meta)),
};

export const silentLogger: Logger = { info: () => {}, warn: () => {}, error: () => {} };
