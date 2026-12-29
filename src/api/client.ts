import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { releaseOrigin } from './release-url';

let authToken: string | null = null;

export function setApiAuthToken(token: string | null) {
  authToken = token;
}

export function getApiBaseUrl(): string {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!__DEV__) return releaseOrigin(configuredUrl);
  if (configuredUrl) return configuredUrl.replace(/\/$/, '');

  if (Platform.OS === 'web') {
    return 'http://localhost:4000';
  }

  // Resolve hostUri in Expo development
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const ipv6Host = hostUri.match(/^\[([^\]]+)\]/)?.[1];
    const host = ipv6Host ? `[${ipv6Host}]` : hostUri.split(':')[0];
    return `http://${host}:4000`;
  }

  // Android emulator fallback
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000';
  }

  return 'http://localhost:4000';
}

export function getWsBaseUrl(): string {
  const baseUrl = getApiBaseUrl();
  return baseUrl.replace(/^http/, 'ws');
}

export function resolveAssetUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^(https?:|file:|data:|blob:)/i.test(url)) return url;
  const baseUrl = getApiBaseUrl();
  return `${baseUrl}${url.startsWith('/') ? url : `/${url}`}`;
}

export async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const headers = new Headers(options.headers);
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (options.body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  // Bound read-only loading states when a connection stalls. Callers can
  // supply their own cancellation policy, and writes are never auto-retried.
  const controller = !options.signal && (options.method ?? 'GET') === 'GET'
    ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), 45000) : null;
  let response: Response;
  let data: unknown;
  try {
    response = await fetch(url, { ...options, headers, signal: controller?.signal ?? options.signal });
    data = await response.json().catch(() => ({}));
    if (controller?.signal.aborted) throw new Error('Request timed out');
  } catch (error) {
    if (controller?.signal.aborted) throw new Error('The server took too long to respond. Please try again.');
    throw error;
  } finally {
    if (timeout !== null) clearTimeout(timeout);
  }

  if (!response.ok) {
    const message = typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string'
      ? data.error
      : `Request failed (${response.status})`;
    const error = new Error(message) as Error & { status: number; data: unknown };
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data as T;
}

export const apiClient = apiRequest;
