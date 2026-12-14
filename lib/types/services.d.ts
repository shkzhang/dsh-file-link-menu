/**
 * Lookup for Host services this plugin reads without declaring them.
 *
 * The Cordis context property proxy throws for an undeclared service name,
 * which would turn every route needing an optional service into an unhandled
 * failure. `ctx.get` is the lookup that answers undefined instead.
 */
import type { Context } from '@deepseek-ai/cordis';
/**
 * Read one Host service, or undefined when this composition does not provide
 * it.
 * @param ctx - host context.
 * @param key - service name.
 * @returns the service object, or undefined when absent.
 */
export declare function serviceOf<T>(ctx: Context, key: string): T | undefined;
//# sourceMappingURL=services.d.ts.map