export const environment = {
  production: false,
  // Same origin in development too: `ng serve` proxies /api to the backend (see proxy.conf.json), so the app never
  // needs the API's address baked in and the browser never talks cross-origin.
  apiBaseUrl: '',
};
