/**
 * Values the container writes into /config.js when it starts, so a build does not fix the backend address.
 *
 * When the page is not served by that container (local `ng serve`, tests), there is no config and the build-time
 * value from `environment` is used instead.
 */
interface ConsoleRuntimeConfig {
  apiBaseUrl?: string;
}

function readRuntimeConfig(): ConsoleRuntimeConfig {
  const scope = window as unknown as { __CONSOLE_CONFIG__?: ConsoleRuntimeConfig };
  return scope.__CONSOLE_CONFIG__ ?? {};
}

/** The backend origin this deployment was started with, without a trailing slash. */
export function runtimeApiBaseUrl(fallback: string): string {
  const configured = readRuntimeConfig().apiBaseUrl?.trim();
  const base = configured !== undefined && configured.length > 0 ? configured : fallback;
  return base.replace(/\/+$/, '');
}
