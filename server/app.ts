import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  normalizePhoneDigits,
  RETAIL_PRODUCTS,
  WHOLESALE_ITEMS,
  type OrderItem,
  type OrderRecord,
  type OrderStatus,
} from '../src/data/catalog.ts';

const IS_VERCEL = Boolean(process.env.VERCEL);

// Safe data directory strictly confined to workspace root (or /tmp on Vercel serverless)
const DATA_DIR = IS_VERCEL
  ? path.resolve('/tmp', 'terra-cacau-data')
  : path.resolve(process.cwd(), 'data');
const STORE_FILE = path.resolve(DATA_DIR, 'terra-cacau-store.json');

if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store file path');
}

export interface StoredCustomer {
  id: string;
  nome: string;
  celular: string;
  celularDigits: string;
  email: string;
  cidade: string;
  estado: string;
  empresa: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

export interface StoredAdminCredential {
  username: string;
  passwordSalt: string;
  passwordHash: string;
  claimedAt: string;
}

export interface DataStore {
  adminCredential: StoredAdminCredential | null;
  customers: StoredCustomer[];
  orders: OrderRecord[];
}

interface TokenPayload {
  role: 'customer' | 'admin';
  userId: string;
  username?: string;
  exp: number;
}

interface SessionEntry {
  token: string;
  role: 'customer' | 'admin';
  userId: string;
  username?: string;
  expiresAt: number;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const revokedTokens = new Set<string>();

function readEnvSecret(name: string): string {
  const val = process.env[name];
  return typeof val === 'string' ? val.trim() : '';
}

// Signing key from env when provided; in-memory random fallback for single-process preview
const SESSION_SIGNING_KEY =
  readEnvSecret('SESSION_SECRET') || crypto.randomBytes(32).toString('hex');

const KV_URL = (readEnvSecret('UPSTASH_REDIS_REST_URL') || readEnvSecret('KV_REST_API_URL')).replace(/\/+$/, '');
const KV_TOKEN = readEnvSecret('UPSTASH_REDIS_REST_TOKEN') || readEnvSecret('KV_REST_API_TOKEN');
const KV_STORE_KEY = 'terra_cacau_store_v1';
const USE_REMOTE_KV = Boolean(KV_URL && KV_TOKEN);

function emptyStore(): DataStore {
  return {
    adminCredential: null,
    customers: [],
    orders: [],
  };
}

function normalizeStore(parsed: unknown): DataStore {
  if (!parsed || typeof parsed !== 'object') return emptyStore();
  const obj = parsed as Partial<DataStore>;
  return {
    adminCredential: obj.adminCredential ?? null,
    customers: Array.isArray(obj.customers) ? obj.customers : [],
    orders: Array.isArray(obj.orders) ? obj.orders : [],
  };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadLocalStore(): DataStore {
  try {
    ensureDataDir();
    if (!fs.existsSync(STORE_FILE)) {
      const initial = emptyStore();
      saveLocalStore(initial);
      return initial;
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    return normalizeStore(JSON.parse(raw));
  } catch {
    return emptyStore();
  }
}

function saveLocalStore(store: DataStore): void {
  try {
    ensureDataDir();
    const tempFile = path.resolve(DATA_DIR, `terra-cacau-store.${crypto.randomUUID()}.tmp`);
    if (!tempFile.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid temp file path');
    }
    fs.writeFileSync(tempFile, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tempFile, STORE_FILE);
  } catch {
    // Keep server responsive if filesystem is read-only
  }
}

async function loadStore(): Promise<DataStore> {
  if (USE_REMOTE_KV) {
    try {
      const res = await fetch(`${KV_URL}/get/${encodeURIComponent(KV_STORE_KEY)}`, {
        headers: { Authorization: `Bearer ${KV_TOKEN}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { result?: string | null };
        if (typeof data.result === 'string' && data.result.length > 0) {
          return normalizeStore(JSON.parse(data.result));
        }
        return emptyStore();
      }
    } catch {
      // Fallback to local store if KV call fails transiently
    }
  }
  return loadLocalStore();
}

async function saveStore(store: DataStore): Promise<void> {
  if (USE_REMOTE_KV) {
    try {
      await fetch(`${KV_URL}/set/${encodeURIComponent(KV_STORE_KEY)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${KV_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(store),
      });
      return;
    } catch {
      // Fallback to local store write
    }
  }
  saveLocalStore(store);
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function safeEqualText(a: string, b: string): boolean {
  const hashA = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(a).digest();
  const hashB = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// Stateless HMAC-SHA256 signed Bearer token (survives across serverless invocations)
function createSession(role: 'customer' | 'admin', userId: string, username?: string): string {
  const payload: TokenPayload = {
    role,
    userId,
    username,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionEntry | null {
  if (revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');

  const bufA = Buffer.from(providedSig, 'utf-8');
  const bufB = Buffer.from(expectedSig, 'utf-8');
  if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed || (parsed.role !== 'customer' && parsed.role !== 'admin')) return null;
    if (typeof parsed.userId !== 'string' || !parsed.userId) return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return {
      token,
      role: parsed.role,
      userId: parsed.userId,
      username: typeof parsed.username === 'string' ? parsed.username : undefined,
      expiresAt: parsed.exp,
    };
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function getSession(req: Request): SessionEntry | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  return verifyToken(token);
}

function requireCustomer(req: Request, res: Response, next: NextFunction): void {
  const session = getSession(req);
  if (!session || session.role !== 'customer') {
    res.status(401).json({ error: 'Faça login ou cadastre-se para continuar.' });
    return;
  }
  (req as Request & { session?: SessionEntry }).session = session;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = getSession(req);
  if (!session) {
    res.status(401).json({ error: 'Acesso restrito. Faça login como administrador.' });
    return;
  }
  if (session.role !== 'admin') {
    res.status(403).json({ error: 'Permissão negada.' });
    return;
  }
  (req as Request & { session?: SessionEntry }).session = session;
  next();
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeCustomerPublic(customer: StoredCustomer) {
  return {
    id: customer.id,
    nome: customer.nome,
    celular: customer.celular,
    email: customer.email,
    cidade: customer.cidade,
    estado: customer.estado,
    empresa: customer.empresa,
    createdAt: customer.createdAt,
  };
}

function csvCell(value: string | number): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function validatePhone(raw: string): { valid: boolean; digits: string; formatted: string } {
  const digits = normalizePhoneDigits(raw);
  if (digits.length < 10 || digits.length > 11) {
    return { valid: false, digits: '', formatted: '' };
  }
  const formatted =
    digits.length === 11
      ? `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
      : `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return { valid: true, digits, formatted };
}

function computeServerItems(
  rawItems: unknown,
  tipo: 'varejo' | 'atacado'
): { items: OrderItem[]; total: number; error?: string } {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { items: [], total: 0, error: 'Selecione pelo menos um produto.' };
  }
  if (rawItems.length > 30) {
    return { items: [], total: 0, error: 'Limite de 30 itens por pedido.' };
  }

  const retailMap = new Map(RETAIL_PRODUCTS.map((p) => [p.id, p]));
  const wholesaleMap = new Map(WHOLESALE_ITEMS.map((w) => [w.id, w]));

  const validated: OrderItem[] = [];
  let total = 0;

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') {
      return { items: [], total: 0, error: 'Item inválido.' };
    }
    const productId = sanitizeText((raw as Record<string, unknown>).productId, 80);
    const qtyRaw = Number((raw as Record<string, unknown>).quantityKg);
    const quantityKg = Number.isFinite(qtyRaw) ? Math.floor(qtyRaw) : 0;

    if (quantityKg < 1 || quantityKg > 100000) {
      return { items: [], total: 0, error: 'Quantidade inválida para um dos produtos.' };
    }

    if (tipo === 'varejo') {
      const product = retailMap.get(productId);
      if (!product) {
        return { items: [], total: 0, error: 'Produto de varejo não encontrado.' };
      }
      const subtotal = Number((product.price * quantityKg).toFixed(2));
      total += subtotal;
      validated.push({
        productId: product.id,
        name: product.name,
        quantityKg,
        unitPrice: product.price,
        subtotal,
        category: product.categoryLabel,
      });
    } else {
      const wholesale = wholesaleMap.get(productId);
      if (wholesale) {
        const enforcedQty = Math.max(quantityKg, wholesale.minKg);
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
        const retail = retailMap.get(productId);
        if (!retail && productId !== 'outro') {
          return { items: [], total: 0, error: 'Produto de atacado não encontrado.' };
        }
        if (retail) {
          const subtotal = Number((retail.price * quantityKg).toFixed(2));
          total += subtotal;
          validated.push({
            productId: retail.id,
            name: retail.name,
            quantityKg,
            unitPrice: retail.price,
            subtotal,
            category: 'Atacado e revenda',
          });
        } else {
          const customNote = sanitizeText((raw as Record<string, unknown>).customName, 120);
          validated.push({
            productId: 'outro',
            name: customNote || 'Outro produto (sob cotação)',
            quantityKg,
            unitPrice: 0,
            subtotal: 0,
            category: 'Atacado e revenda',
          });
        }
      }
    }
  }

  return { items: validated, total: Number(total.toFixed(2)) };
}

function getEnvAdminConfig(): { configured: boolean; username: string; password: string } {
  const envPass = readEnvSecret('ADMIN_PASSWORD');
  const envUser = readEnvSecret('ADMIN_USERNAME') || 'terradocacau';
  return {
    configured: envPass.length > 0,
    username: envUser,
    password: envPass,
  };
}

// Track simple failed login rate limiting in memory
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    return true;
  }
  return entry.count < 10;
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    failedAttempts.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return;
  }
  entry.count += 1;
}

function clearFailedAttempts(key: string): void {
  failedAttempts.delete(key);
}

const VALID_STATUSES: ReadonlyArray<OrderStatus> = [
  'pendente',
  'em_atendimento',
  'confirmado',
  'finalizado',
];

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // Basic security headers (compatible with AI Studio iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ---- Customer Auth Endpoints ----

  app.post('/api/auth/register', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const nome = sanitizeText(body?.nome, 120);
    const email = sanitizeText(body?.email, 200).toLowerCase();
    const rawPhone = sanitizeText(body?.celular, 25);
    const senha = typeof body?.senha === 'string' ? body.senha : '';
    const cidade = sanitizeText(body?.cidade, 100);
    const estado = sanitizeText(body?.estado, 2).toUpperCase();
    const empresa = sanitizeText(body?.empresa, 120);

    if (nome.length < 2) {
      res.status(400).json({ error: 'Informe seu nome completo.' });
      return;
    }

    const phone = validatePhone(rawPhone);
    if (!phone.valid) {
      res.status(400).json({ error: 'Informe um celular com DDD válido (10 ou 11 dígitos).' });
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Informe um e-mail válido.' });
      return;
    }

    if (senha.length < 6 || senha.length > 128) {
      res.status(400).json({ error: 'A senha deve ter entre 6 e 128 caracteres.' });
      return;
    }

    const store = await loadStore();
    const duplicatePhone = store.customers.find((c) => c.celularDigits === phone.digits);
    if (duplicatePhone) {
      res.status(409).json({
        error: 'Este celular já possui cadastro. Faça login para enviar seu pedido.',
      });
      return;
    }
    if (email) {
      const duplicateEmail = store.customers.find((c) => c.email && c.email === email);
      if (duplicateEmail) {
        res.status(409).json({
          error: 'Este e-mail já possui cadastro. Faça login para enviar seu pedido.',
        });
        return;
      }
    }

    const { salt, hash } = hashPassword(senha);
    const newCustomer: StoredCustomer = {
      id: `cli_${crypto.randomUUID().replace(/-/g, '')}`,
      nome,
      celular: phone.formatted,
      celularDigits: phone.digits,
      email,
      cidade,
      estado,
      empresa,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };

    store.customers.unshift(newCustomer);
    await saveStore(store);

    const token = createSession('customer', newCustomer.id);
    res.status(201).json({
      token,
      customer: sanitizeCustomerPublic(newCustomer),
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const rateKey = `login:${req.ip || 'unknown'}`;
    if (!checkRateLimit(rateKey)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const identifier = sanitizeText(body?.identifier, 200).toLowerCase();
    const senha = typeof body?.senha === 'string' ? body.senha : '';

    if (!identifier || !senha) {
      res.status(400).json({ error: 'Informe seu celular, e-mail ou usuário e sua senha.' });
      return;
    }

    const store = await loadStore();
    const envCfg = getEnvAdminConfig();

    // Check admin credentials first (env overrides claimed hash)
    if (envCfg.configured) {
      const userOk = safeEqualText(identifier, envCfg.username.toLowerCase());
      const passOk = safeEqualText(senha, envCfg.password);
      if (userOk && passOk) {
        clearFailedAttempts(rateKey);
        const token = createSession('admin', 'admin', envCfg.username.toLowerCase());
        res.json({
          role: 'admin',
          token,
          admin: { username: envCfg.username.toLowerCase() },
        });
        return;
      }
    } else if (store.adminCredential) {
      const userOk = safeEqualText(identifier, store.adminCredential.username.toLowerCase());
      const passOk = verifyPassword(
        senha,
        store.adminCredential.passwordSalt,
        store.adminCredential.passwordHash
      );
      if (userOk && passOk) {
        clearFailedAttempts(rateKey);
        const token = createSession('admin', 'admin', store.adminCredential.username);
        res.json({
          role: 'admin',
          token,
          admin: { username: store.adminCredential.username },
        });
        return;
      }
    }

    // Check customer account by email or phone digits
    const idDigits = normalizePhoneDigits(identifier);
    const customer = store.customers.find(
      (c) =>
        (c.email && c.email === identifier) ||
        (idDigits.length >= 10 && c.celularDigits === idDigits)
    );

    if (!customer || !verifyPassword(senha, customer.passwordSalt, customer.passwordHash)) {
      const looksLikeUsername =
        !identifier.includes('@') && idDigits.length < 10 && /^[a-z0-9._-]{3,80}$/.test(identifier);
      if (!envCfg.configured && !store.adminCredential && looksLikeUsername) {
        res.status(409).json({
          error:
            'Primeiro acesso administrativo detectado. Confirme a senha desejada para ativar o painel.',
          setupRequired: true,
        });
        return;
      }

      recordFailedAttempt(rateKey);
      res.status(401).json({ error: 'Dados de acesso inválidos.' });
      return;
    }

    clearFailedAttempts(rateKey);
    const token = createSession('customer', customer.id);
    res.json({
      role: 'customer',
      token,
      customer: sanitizeCustomerPublic(customer),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) revokedTokens.add(token);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireCustomer, async (req, res) => {
    const session = (req as Request & { session?: SessionEntry }).session!;
    const store = await loadStore();
    const customer = store.customers.find((c) => c.id === session.userId);
    if (!customer) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }
    const orders = store.orders
      .filter((o) => o.userId === customer.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({
      customer: sanitizeCustomerPublic(customer),
      orders,
    });
  });

  // ---- Customer Orders ----

  app.post('/api/orders', requireCustomer, async (req, res) => {
    const session = (req as Request & { session?: SessionEntry }).session!;
    const store = await loadStore();
    const customer = store.customers.find((c) => c.id === session.userId);
    if (!customer) {
      res.status(404).json({ error: 'Conta não encontrada.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const tipoRaw = sanitizeText(body?.tipo, 20);
    const tipo: 'varejo' | 'atacado' = tipoRaw === 'atacado' ? 'atacado' : 'varejo';
    const cidadeEstado =
      sanitizeText(body?.cidadeEstado, 120) ||
      [customer.cidade, customer.estado].filter(Boolean).join(' / ');
    const empresa = sanitizeText(body?.empresa, 120) || customer.empresa;
    const observacoes = sanitizeText(body?.observacoes, 600);

    const computed = computeServerItems(body?.items, tipo);
    if (computed.error) {
      res.status(400).json({ error: computed.error });
      return;
    }

    const now = new Date().toISOString();
    const order: OrderRecord = {
      id: `TC-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      userId: customer.id,
      customerName: customer.nome,
      customerPhone: customer.celular,
      customerEmail: customer.email,
      tipo,
      status: 'pendente',
      totalEstimado: computed.total,
      cidadeEstado,
      empresa,
      observacoes,
      adminNotes: '',
      items: computed.items,
      createdAt: now,
      updatedAt: now,
    };

    store.orders.unshift(order);
    await saveStore(store);

    res.status(201).json({
      order,
      message: 'Pedido registrado! Nossa equipe entrará em contato pelo WhatsApp em até 48h.',
    });
  });

  app.get('/api/orders/mine', requireCustomer, async (req, res) => {
    const session = (req as Request & { session?: SessionEntry }).session!;
    const store = await loadStore();
    const orders = store.orders
      .filter((o) => o.userId === session.userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ orders });
  });

  // ---- Admin Auth & Management Endpoints ----

  app.get('/api/admin/status', async (_req, res) => {
    const envCfg = getEnvAdminConfig();
    const store = await loadStore();
    const configured = envCfg.configured || store.adminCredential !== null;
    res.json({
      configured,
      setupRequired: !configured,
      envManaged: envCfg.configured,
    });
  });

  app.post('/api/admin/setup', async (req, res) => {
    const envCfg = getEnvAdminConfig();
    const store = await loadStore();
    if (envCfg.configured || store.adminCredential !== null) {
      res.status(409).json({
        error: 'O acesso administrativo já foi configurado. Faça login normalmente.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const username = sanitizeText(body?.username, 80).toLowerCase();
    const password = typeof body?.password === 'string' ? body.password : '';

    if (username.length < 3) {
      res.status(400).json({ error: 'Informe um usuário admin com pelo menos 3 caracteres.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'A senha admin deve ter entre 6 e 128 caracteres.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    store.adminCredential = {
      username,
      passwordSalt: salt,
      passwordHash: hash,
      claimedAt: new Date().toISOString(),
    };
    await saveStore(store);

    const token = createSession('admin', 'admin', username);
    res.status(201).json({
      token,
      admin: { username },
    });
  });

  app.post('/api/admin/login', async (req, res) => {
    const rateKey = `admin:${req.ip || 'unknown'}`;
    if (!checkRateLimit(rateKey)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const username = sanitizeText(body?.username, 80).toLowerCase();
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Informe usuário e senha.' });
      return;
    }

    const envCfg = getEnvAdminConfig();
    const store = await loadStore();
    let valid = false;

    if (envCfg.configured) {
      const userOk = safeEqualText(username, envCfg.username.toLowerCase());
      const passOk = safeEqualText(password, envCfg.password);
      valid = userOk && passOk;
    } else if (store.adminCredential) {
      const userOk = safeEqualText(username, store.adminCredential.username.toLowerCase());
      const passOk = verifyPassword(
        password,
        store.adminCredential.passwordSalt,
        store.adminCredential.passwordHash
      );
      valid = userOk && passOk;
    } else {
      res.status(409).json({
        error: 'Configure o usuário e senha do administrador primeiro.',
        setupRequired: true,
      });
      return;
    }

    if (!valid) {
      recordFailedAttempt(rateKey);
      res.status(401).json({ error: 'Usuário ou senha de administrador inválidos.' });
      return;
    }

    clearFailedAttempts(rateKey);
    const token = createSession('admin', 'admin', username);
    res.json({
      token,
      admin: { username },
    });
  });

  app.get('/api/admin/dashboard', requireAdmin, async (_req, res) => {
    const store = await loadStore();
    const orders = [...store.orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const customers = [...store.customers]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(sanitizeCustomerPublic);

    res.json({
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
    });
  });

  app.patch('/api/admin/orders/:id', requireAdmin, async (req, res) => {
    const orderId = sanitizeText(req.params.id, 64);
    const body = (req.body || {}) as Record<string, unknown>;
    const store = await loadStore();
    const idx = store.orders.findIndex((o) => o.id === orderId);
    if (idx === -1) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }

    const order = store.orders[idx];
    if (body?.status !== undefined) {
      const nextStatus = sanitizeText(body.status, 30) as OrderStatus;
      if (!VALID_STATUSES.includes(nextStatus)) {
        res.status(400).json({ error: 'Status inválido.' });
        return;
      }
      order.status = nextStatus;
    }

    if (body?.adminNotes !== undefined) {
      order.adminNotes = sanitizeText(body.adminNotes, 600);
    }

    order.updatedAt = new Date().toISOString();
    store.orders[idx] = order;
    await saveStore(store);

    res.json({ order });
  });

  app.delete('/api/admin/orders/:id', requireAdmin, async (req, res) => {
    const orderId = sanitizeText(req.params.id, 64);
    const store = await loadStore();
    const before = store.orders.length;
    store.orders = store.orders.filter((o) => o.id !== orderId);
    if (store.orders.length === before) {
      res.status(404).json({ error: 'Pedido não encontrado.' });
      return;
    }
    await saveStore(store);
    res.json({ ok: true });
  });

  app.get('/api/admin/export-csv', requireAdmin, async (_req, res) => {
    const store = await loadStore();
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
    const rows = store.orders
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
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="terra-do-cacau-pedidos.csv"');
    res.send('\uFEFF' + csv);
  });

  // Return 404 JSON for unknown /api routes
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Rota não encontrada.' });
  });

  return app;
}
