/**
 * Lookup for Host services this plugin reads without declaring them.
 *
 * The Cordis context property proxy throws for an undeclared service name,
 * which would turn every route needing an optional service into an unhandled
 * failure. `ctx.get` is the lookup that answers undefined instead.
 */
import type { Context } from '@deepseek-ai/cordis'

/**
 * Read one Host service, or undefined when this composition does not provide
 * it.
 * @param ctx - host context.
 * @param key - service name.
 * @returns the service object, or undefined when absent.
 */
export function serviceOf<T>(ctx: Context, key: string): T | undefined {
  const reader = (ctx as { get?: (name: string) => unknown }).get
  if (typeof reader !== 'function') return undefined
  const value = reader.call(ctx, key)
  return typeof value === 'object' && value !== null ? value as T : undefined
}
