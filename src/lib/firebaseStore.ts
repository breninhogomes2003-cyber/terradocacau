import { signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  normalizePhoneDigits,
  RETAIL_PRODUCTS,
  WHOLESALE_ITEMS,
  type CustomerProfile,
  type OrderItem,
  type OrderRecord,
  type OrderStatus,
} from '../data/catalog';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import type { AdminDashboardResponse, OrderSubmissionPayload } from './api';

export const ADMIN_OWNER_EMAIL = 'brennogomes2003@gmail.com';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

function generateOrderId(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `TC-${hex}`;
}

export function isFirebaseAdminEmail(email: string | null | undefined, verified?: boolean): boolean {
  return Boolean(verified && email && email.toLowerCase() === ADMIN_OWNER_EMAIL.toLowerCase());
}

export function computeClientItems(
  rawItems: OrderSubmissionPayload['items'],
  tipo: 'varejo' | 'atacado'
): { items: OrderItem[]; total: number } {
  const retailMap = new Map(RETAIL_PRODUCTS.map((p) => [p.id, p]));
  const wholesaleMap = new Map(WHOLESALE_ITEMS.map((w) => [w.id, w]));

  const validated: OrderItem[] = [];
  let total = 0;

  for (const raw of rawItems.slice(0, 30)) {
    const qty = Math.max(1, Math.min(100000, Math.floor(Number(raw.quantityKg) || 1)));
    if (tipo === 'varejo') {
      const product = retailMap.get(raw.productId);
      if (!product) {
        throw new Error('Produto de varejo não encontrado.');
      }
      const subtotal = Number((product.price * qty).toFixed(2));
      total += subtotal;
      validated.push({
        productId: product.id,
        name: product.name,
        quantityKg: qty,
        unitPrice: product.price,
        subtotal,
        category: product.categoryLabel,
      });
    } else {
      const wholesale = wholesaleMap.get(raw.productId);
      if (wholesale) {
        const enforcedQty = Math.max(qty, wholesale.minKg);
        const subtotal = Number((wholesale.pricePerKg * enforcedQty).toFixed(2));
        total += subtotal;
        validated.push({
          productId: wholesale.id,
          name: wholesale.name,
          quantityKg: enforcedQty,
          unitPrice: wholesale.pricePerKg,
          subtotal,
          category: 'Atacado e revenda',
        });
      } else {
        const retail = retailMap.get(raw.productId);
        if (retail) {
          const subtotal = Number((retail.price * qty).toFixed(2));
          total += subtotal;
          validated.push({
            productId: retail.id,
            name: retail.name,
            quantityKg: qty,
            unitPrice: retail.price,
            subtotal,
            category: 'Atacado e revenda',
          });
        } else {
          validated.push({
            productId: 'outro',
            name: (raw.customName || '').trim().slice(0, 120) || 'Outro produto (sob cotação)',
            quantityKg: qty,
            unitPrice: 0,
            subtotal: 0,
            category: 'Atacado e revenda',
          });
        }
      }
    }
  }

  if (validated.length === 0) {
    throw new Error('Selecione pelo menos um produto.');
  }

  return { items: validated, total: Number(total.toFixed(2)) };
}

function mapCustomerDoc(id: string, data: Record<string, unknown>): CustomerProfile {
  return {
    id,
    nome: String(data.nome ?? ''),
    celular: String(data.celular ?? ''),
    email: String(data.email ?? ''),
    cidade: String(data.cidade ?? ''),
    estado: String(data.estado ?? ''),
    empresa: String(data.empresa ?? ''),
    createdAt: timestampToIso(data.createdAt),
  };
}

function mapOrderDoc(id: string, data: Record<string, unknown>): OrderRecord {
  return {
    id: String(data.orderId ?? id),
    userId: String(data.userId ?? ''),
    customerName: String(data.customerName ?? ''),
    customerPhone: String(data.customerPhone ?? ''),
    customerEmail: String(data.customerEmail ?? ''),
    tipo: data.tipo === 'atacado' ? 'atacado' : 'varejo',
    status: (data.status as OrderStatus) ?? 'pendente',
    totalEstimado: Number(data.totalEstimado ?? 0),
    cidadeEstado: String(data.cidadeEstado ?? ''),
    empresa: String(data.empresa ?? ''),
    observacoes: String(data.observacoes ?? ''),
    adminNotes: String(data.adminNotes ?? ''),
    items: Array.isArray(data.items) ? (data.items as OrderItem[]) : [],
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt ?? data.createdAt),
  };
}

export async function fbSignInWithGoogle(): Promise<{
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  isAdmin: boolean;
  existingCustomer: CustomerProfile | null;
}> {
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;

  if (!user.emailVerified) {
    throw new Error('Sua conta Google precisa ter um e-mail verificado para continuar.');
  }

  const isAdmin = isFirebaseAdminEmail(user.email, user.emailVerified);
  let existingCustomer: CustomerProfile | null = null;

  if (!isAdmin) {
    const path = `customers/${user.uid}`;
    try {
      const snap = await getDoc(doc(db, 'customers', user.uid));
      if (snap.exists()) {
        existingCustomer = mapCustomerDoc(snap.id, snap.data() as Record<string, unknown>);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || '',
    emailVerified: user.emailVerified,
    isAdmin,
    existingCustomer,
  };
}

export async function fbSaveCustomerProfile(data: {
  nome: string;
  celular: string;
  cidade?: string;
  estado?: string;
  empresa?: string;
}): Promise<CustomerProfile> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Faça login com Google para salvar seu cadastro.');
  }

  const digits = normalizePhoneDigits(data.celular);
  if (digits.length < 10 || digits.length > 11) {
    throw new Error('Informe um celular válido com DDD (10 ou 11 dígitos).');
  }
  const formattedPhone =
    digits.length === 11
      ? `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
      : `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;

  const nome = data.nome.trim().slice(0, 120);
  if (nome.length < 2) {
    throw new Error('Informe seu nome completo.');
  }

  const ref = doc(db, 'customers', user.uid);
  const path = `customers/${user.uid}`;

  try {
    const existing = await getDoc(ref);
    const cidade = (data.cidade || '').trim().slice(0, 100);
    const estado = (data.estado || '').trim().toUpperCase().slice(0, 2);
    const empresa = (data.empresa || '').trim().slice(0, 120);

    if (existing.exists()) {
      await updateDoc(ref, {
        nome,
        celular: formattedPhone,
        cidade,
        estado,
        empresa,
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload: Record<string, unknown> = {
        userId: user.uid,
        nome,
        celular: formattedPhone,
        createdAt: serverTimestamp(),
      };
      if (user.email) payload.email = user.email.slice(0, 200);
      if (cidade) payload.cidade = cidade;
      if (estado) payload.estado = estado;
      if (empresa) payload.empresa = empresa;
      await setDoc(ref, payload);
    }

    const updated = await getDoc(ref);
    return mapCustomerDoc(updated.id, updated.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fbCreateOrder(
  customer: CustomerProfile,
  payload: OrderSubmissionPayload
): Promise<OrderRecord> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Faça login para registrar seu pedido.');
  }

  const { items, total } = computeClientItems(payload.items, payload.tipo);
  const orderId = generateOrderId();
  const ref = doc(db, 'orders', orderId);
  const path = `orders/${orderId}`;

  const cidadeEstado =
    (payload.cidadeEstado || '').trim().slice(0, 120) ||
    [customer.cidade, customer.estado].filter(Boolean).join(' / ');
  const empresa = (payload.empresa || '').trim().slice(0, 120) || customer.empresa;
  const observacoes = (payload.observacoes || '').trim().slice(0, 600);

  // Strictly match firestore.rules allowed keys (no adminNotes on create!)
  const docData: Record<string, unknown> = {
    orderId,
    userId: user.uid,
    customerName: customer.nome.slice(0, 120),
    customerPhone: customer.celular.slice(0, 20),
    tipo: payload.tipo,
    status: 'pendente',
    totalEstimado: total,
    items,
    createdAt: serverTimestamp(),
  };

  if (customer.email) docData.customerEmail = customer.email.slice(0, 200);
  if (cidadeEstado) docData.cidadeEstado = cidadeEstado;
  if (empresa) docData.empresa = empresa;
  if (observacoes) docData.observacoes = observacoes;

  try {
    await setDoc(ref, docData);
    const snap = await getDoc(ref);
    return mapOrderDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fbGetMyOrders(): Promise<OrderRecord[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];

  const path = 'orders';
  try {
    const q = query(collection(db, path), where('userId', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fbAdminDashboard(): Promise<AdminDashboardResponse> {
  const user = auth.currentUser;
  if (!user || !isFirebaseAdminEmail(user.email, user.emailVerified)) {
    throw new Error('Acesso restrito ao administrador.');
  }

  try {
    const [ordersSnap, customersSnap] = await Promise.all([
      getDocs(query(collection(db, 'orders'), limit(200))),
      getDocs(query(collection(db, 'customers'), limit(200))),
    ]);

    const orders = ordersSnap.docs
      .map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const customers = customersSnap.docs
      .map((d) => mapCustomerDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      orders,
      customers,
      metrics: {
        totalOrders: orders.length,
        pendingOrders: orders.filter((o) => o.status === 'pendente').length,
        totalCustomers: customers.length,
        estimatedRevenue: Number(
          orders.reduce((sum, o) => sum + (Number(o.totalEstimado) || 0), 0).toFixed(2)
        ),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function fbAdminUpdateOrder(
  orderId: string,
  patch: { status?: OrderStatus; adminNotes?: string }
): Promise<OrderRecord> {
  const ref = doc(db, 'orders', orderId);
  const path = `orders/${orderId}`;
  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.status) updates.status = patch.status;
  if (patch.adminNotes !== undefined) updates.adminNotes = patch.adminNotes.trim().slice(0, 600);

  try {
    await updateDoc(ref, updates);
    const snap = await getDoc(ref);
    return mapOrderDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fbAdminDeleteOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'orders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function csvCell(value: string | number): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function downloadOrdersCsv(orders: OrderRecord[]): void {
  const headers = [
    'Pedido',
    'Data',
    'Tipo',
    'Status',
    'Cliente',
    'Celular',
    'Email',
    'Empresa',
    'Cidade/UF',
    'Itens',
    'Total Estimado (R$)',
    'Observacoes',
    'Notas Internas',
  ];
  const rows = orders
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((o) => [
      csvCell(o.id),
      csvCell(o.createdAt),
      csvCell(o.tipo),
      csvCell(o.status),
      csvCell(o.customerName),
      csvCell(o.customerPhone),
      csvCell(o.customerEmail),
      csvCell(o.empresa),
      csvCell(o.cidadeEstado),
      csvCell(o.items.map((i) => `${i.name} (${i.quantityKg} kg)`).join('; ')),
      csvCell(o.totalEstimado.toFixed(2)),
      csvCell(o.observacoes),
      csvCell(o.adminNotes),
    ]);

  const csv = [headers.map(csvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'terra-do-cacau-pedidos.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function fbSignOut(): Promise<void> {
  await signOut(auth);
}

export function formatFirebaseUiError(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: unknown }).code || '');
    if (code === 'auth/popup-closed-by-user') {
      return 'Login cancelado. Feche e clique novamente em "Continuar com Google".';
    }
    if (code === 'auth/popup-blocked') {
      return 'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente novamente.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'Este domínio ainda não está autorizado no Firebase Auth. No Console do Firebase (Authentication → Settings → Authorized domains), adicione este endereço da Vercel.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Sem conexão com o servidor de autenticação. Verifique sua internet e tente novamente.';
    }
  }
  if (err instanceof Error) {
    if (err.message.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(err.message) as { error?: string };
        if (parsed.error && parsed.error.toLowerCase().includes('permission')) {
          return 'Permissão negada ao acessar os dados. Verifique se você entrou com a conta correta e com e-mail verificado.';
        }
        return parsed.error || 'Erro ao acessar o banco de dados na nuvem.';
      } catch {
        return 'Erro ao acessar o banco de dados na nuvem.';
      }
    }
    return err.message;
  }
  return 'Não foi possível concluir a autenticação.';
}

