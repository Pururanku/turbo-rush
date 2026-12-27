export const logger = {
  info(msg: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV === 'test') return;
    console.log(`[turbo-rush] ${msg}`, meta ? JSON.stringify(meta) : '');
  },
  warn(msg: string, meta?: Record<string, unknown>) {
    console.warn(`[turbo-rush] WARN: ${msg}`, meta ? JSON.stringify(meta) : '');
  },
  error(msg: string, err?: unknown) {
    console.error(`[turbo-rush] ERROR: ${msg}`, err ?? '');
  },
};
