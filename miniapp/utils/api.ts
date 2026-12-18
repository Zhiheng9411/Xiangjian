import { API_BASE } from './config';

const TOKEN_KEY = 'xj_mini_token';
const EXPIRES_KEY = 'xj_mini_token_expires';

export interface MiniActor {
  id: string;
  displayName: string;
  role: string;
}

export interface WechatLogin {
  token: string;
  expiresAt: string;
  actor: MiniActor;
}

export interface ApiError extends Error {
  status?: number;
  code?: string;
}

export function getToken(): string {
  const token = wx.getStorageSync(TOKEN_KEY);
  const expires = wx.getStorageSync(EXPIRES_KEY);
  if (!token || !expires) return '';
  if (Date.parse(expires) <= Date.now()) {
    clearToken();
    return '';
  }
  return String(token);
}

export function clearToken(): void {
  wx.removeStorageSync(TOKEN_KEY);
  wx.removeStorageSync(EXPIRES_KEY);
}

function rawRequest<T>(path: string, method: string, data?: unknown, token?: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const header: Record<string, string> = {};
    if (method !== 'GET') header['Content-Type'] = 'application/json';
    if (token) header.Authorization = 'Bearer ' + token;
    wx.request({
      url: API_BASE + path,
      method,
      data: method === 'GET' ? undefined : data,
      header,
      timeout: 12000,
      success(res: any) {
        const body = res.data && typeof res.data === 'object' ? res.data : {};
        if (res.statusCode >= 200 && res.statusCode < 300) return resolve(body as T);
        if (res.statusCode === 401 && token) clearToken();
        const error = new Error(
          typeof body.error === 'string' ? body.error : '暂时不能完成操作，请稍后重试。'
        ) as ApiError;
        error.status = res.statusCode;
        error.code = typeof body.code === 'string' ? body.code : 'error';
        reject(error);
      },
      fail() {
        const error = new Error('网络不可用，请检查连接后重试。') as ApiError;
        error.status = 0;
        error.code = 'network';
        reject(error);
      },
    });
  });
}

export function request<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH'; data?: unknown; auth?: boolean } = {}
): Promise<T> {
  const method = options.method || 'GET';
  return rawRequest<T>(path, method, options.data, options.auth ? getToken() : undefined);
}

function wechatCode(): Promise<string> {
  return new Promise((resolve, reject) => {
    wx.login({
      success(res: any) {
        if (res && res.code) resolve(res.code);
        else reject(new Error('微信登录失败，请重试。'));
      },
      fail() {
        reject(new Error('微信登录失败，请重试。'));
      },
    });
  });
}

export async function loginWithWechat(): Promise<WechatLogin> {
  const code = await wechatCode();
  const result = await rawRequest<WechatLogin>('/api/mini/v1/auth/wechat', 'POST', { code });
  wx.setStorageSync(TOKEN_KEY, result.token);
  wx.setStorageSync(EXPIRES_KEY, result.expiresAt);
  return result;
}

export async function ensureLogin(): Promise<string> {
  const token = getToken();
  if (token) return token;
  const result = await loginWithWechat();
  return result.token;
}

export async function logout(): Promise<void> {
  try {
    if (getToken()) await rawRequest<{ ok: boolean }>('/api/mini/v1/auth/logout', 'POST', {}, getToken());
  } catch (error) {
    // Logout is best effort on the client; local credentials are always cleared.
  } finally {
    clearToken();
  }
}