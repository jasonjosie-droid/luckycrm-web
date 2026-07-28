export const log = {
  info: (...args: unknown[]) => console.log('[lucky-crm]', ...args),
  warn: (...args: unknown[]) => console.warn('[lucky-crm]', ...args),
  error: (...args: unknown[]) => console.error('[lucky-crm]', ...args),
  debug: (...args: unknown[]) => { if (process.env.DEBUG) console.debug('[lucky-crm]', ...args); },
};
