import type { CustomerProfile, OrderRecord, OrderStatus } from '../data/catalog';

export interface AuthCustomerResponse {
  token: string;
  customer: CustomerProfile;
}

export type UnifiedLoginResponse =
  | { role: 'customer'; token: string; customer: CustomerProfile }
  | { role: 'admin'; token: string; admin: { username: string } };

export class ApiRequestError extends Error {
  setupRequired?: boolean;
  backendUnavailable?: boolean;
  constructor(message: string, setupRequired?: boolean, backendUnavailable?: boolean) {
    super(message);
    this.setupRequired = setupRequired;
    this.backendUnavailable = backendUnavailable;
  }
}

export interface MeResponse {
  customer: CustomerProfile;
  orders: OrderRecord[];
}

export interface OrderSubmissionPayload {
  tipo: 'varejo' | 'atacado';
  items: { productId: string; quantityKg: number; customName?: string }[];
  cidadeEstado?: string;
  empresa?: string;
  observacoes?: string;
}

export interface AdminStatusResponse {
  configured: boolean;
  setupRequired: boolean;
  envManaged: boolean;
}

export interface AdminDashboardResponse {
  orders: OrderRecord[];
  customers: CustomerProfile[];
  metrics: {
    totalOrders: number;
    pendingOrders: number;
    totalCustomers: number;
    estimatedRevenue: number;
  };
}

async function parseResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  if (!isJson) {
    if (res.status === 404 || res.status === 405 || contentType.includes('text/html')) {
      throw new ApiRequestError(
        'Não foi possível conectar ao servidor de login. Verifique se a publicação incluiu a pasta /api e tente novamente.',
        false,
        true
      );
    }
    throw new ApiRequestError('Não foi possível concluir a operação.');
  }

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok) {
    const msg =
      payload && typeof payload === 'object' && 'error' in payload && typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : 'Não foi possível concluir a operação.';
    const setupRequired: boolean =
      Boolean(
        payload &&
          typeof payload === 'object' &&
          'setupRequired' in payload &&
          (payload as { setupRequired?: unknown }).setupRequired
      );
    throw new ApiRequestError(msg, setupRequired, false);
  }
  return payload as T;
}

export async function apiCheckBackendAvailable(): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/status');
    const contentType = res.headers.get('content-type') || '';
    return res.ok && contentType.includes('application/json');
  } catch {
    return false;
  }
}

export async function apiRegisterCustomer(data: {
  nome: string;
  celular: string;
  email?: string;
  senha: string;
  cidade?: string;
  estado?: string;
  empresa?: string;
}): Promise<AuthCustomerResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return parseResponse<AuthCustomerResponse>(res);
}

export async function apiLoginCustomer(data: {
  identifier: string;
  senha: string;
}): Promise<UnifiedLoginResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return parseResponse<UnifiedLoginResponse>(res);
}

export async function apiLogout(token: string | null): Promise<void> {
  if (!token) return;
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function apiGetMe(token: string): Promise<MeResponse> {
  const res = await fetch('/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseResponse<MeResponse>(res);
}

export async function apiCreateOrder(
  token: string,
  payload: OrderSubmissionPayload
): Promise<{ order: OrderRecord; message: string }> {
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ order: OrderRecord; message: string }>(res);
}

export async function apiGetMyOrders(token: string): Promise<{ orders: OrderRecord[] }> {
  const res = await fetch('/api/orders/mine', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseResponse<{ orders: OrderRecord[] }>(res);
}

export async function apiGetAdminStatus(): Promise<AdminStatusResponse> {
  const res = await fetch('/api/admin/status');
  return parseResponse<AdminStatusResponse>(res);
}

export async function apiAdminSetup(data: {
  username: string;
  password: string;
}): Promise<{ token: string; admin: { username: string } }> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return parseResponse<{ token: string; admin: { username: string } }>(res);
}

export async function apiAdminLogin(data: {
  username: string;
  password: string;
}): Promise<{ token: string; admin: { username: string } }> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return parseResponse<{ token: string; admin: { username: string } }>(res);
}

export async function apiAdminDashboard(token: string): Promise<AdminDashboardResponse> {
  const res = await fetch('/api/admin/dashboard', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseResponse<AdminDashboardResponse>(res);
}

export async function apiAdminUpdateOrder(
  token: string,
  orderId: string,
  patch: { status?: OrderStatus; adminNotes?: string }
): Promise<{ order: OrderRecord }> {
  const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  return parseResponse<{ order: OrderRecord }>(res);
}

export async function apiAdminDeleteOrder(token: string, orderId: string): Promise<void> {
  const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  await parseResponse<{ ok: boolean }>(res);
}

export async function apiAdminDownloadCsv(token: string): Promise<void> {
  const res = await fetch('/api/admin/export-csv', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error('Não foi possível exportar o arquivo CSV.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'terra-do-cacau-pedidos.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
