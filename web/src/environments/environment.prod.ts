export const environment = {
  production: true,
  mock: false,
  // The container serves the site and tells the browser where the backend is in /config.js (BACKEND_URL).
  // Empty means "this origin", which is only right if something in front of the site forwards /api.
  apiBaseUrl: '',
};
