import type { ValidatedTutorRequest } from '../authAndRateLimit.ts';

/**
 * Contract every AI provider implements. tutorRoute.ts depends only on this shape,
 * never on a specific provider's SDK, so swapping or adding providers never touches it.
 */
export interface TutorProvider {
  /** True when the provider's secret (e.g. an API key) is present and usable. */
  isConfigured: () => boolean;
  /** Returns the reply text, or null when the provider has nothing configured. Throws on upstream failure. */
  generate: (request: ValidatedTutorRequest) => Promise<string | null>;
}
