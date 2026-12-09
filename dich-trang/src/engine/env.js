/** Runtime environment of the engine, filled in by the page at start-up. */
export const env = { base: '', vendor: (p) => new URL(`vendor/${p}`, env.base).href };
