import { environment } from '../../../environments/environment';
import { runtimeApiBaseUrl } from './runtime-config';

/** Root of the versioned REST API, e.g. `http://localhost:5280/api/v1`. */
export const API_ROOT = `${runtimeApiBaseUrl(environment.apiBaseUrl)}/api/v1`;

export function apiUrl(path: string): string {
  return `${API_ROOT}${path}`;
}
