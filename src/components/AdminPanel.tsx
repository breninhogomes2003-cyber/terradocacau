import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  formatBRL,
  normalizePhoneDigits,
  ORDER_STATUS_LABEL,
  type CustomerProfile,
  type OrderRecord,
  type OrderStatus,
} from '../data/catalog';
import {
  apiAdminDashboard,
  apiAdminDeleteOrder,
  apiAdminDownloadCsv,
  apiAdminLogin,
  apiAdminSetup,
  apiAdminUpdateOrder,
  apiGetAdminStatus,
  apiLogout,
  type AdminDashboardResponse,
} from '../lib/api';
import { CacaoEmblem } from './CacaoEmblem';

interface AdminPanelProps {
  initialToken?: string | null;
  initialUsername?: string;
  onBackToStore: () => void;
  onLoggedOut?: () => void;
}

function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = normalizePhoneDigits(phone);
  const brPhone = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${brPhone}?text=${encodeURIComponent(message)}`;
}

function buildOrderWhatsAppMessage(order: OrderRecord): string {
  const itemsText = order.items
    .map((item) => `- ${item.name}: ${item.quantityKg} kg`)
    .join('\n');
  const totalText =
    order.totalEstimado > 0 ? `Total estimado: ${formatBRL(order.totalEstimado)}` : 'Modalidade: Sob cotação';
  return (
    `Olá, ${order.customerName}! Aqui é da Terra do Cacau.\n` +
    `Recebemos o seu pedido (${order.id}) pelo nosso site:\n\n` +
    `${itemsText}\n\n` +
    `${totalText}\n` +
    `Vamos confirmar frete, prazo e forma de pagamento com você?`
  );
}

const STATUS_OPTIONS: { value: 'todos' | OrderStatus; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'pendente', label: 'Aguardando contato' },
  { value: 'em_atendimento', label: 'Em atendimento' },
  { value: 'confirmado', label: 'Confirmado' },
  { value: 'finalizado', label: 'Finalizado' },
];

const STATUS_TEXT_COLOR: Record<OrderStatus, string> = {
  pendente: 'text-amber-700',
  em_atendimento: 'text-blue-700',
  confirmado: 'text-emerald-700',
  finalizado: 'text-tc-muted',
};

export function AdminPanel({
  initialToken = null,
  initialUsername = '',
  onBackToStore,
  onLoggedOut,
}: AdminPanelProps) {
  const [adminToken, setAdminToken] = useState<string | null>(initialToken);
  const [adminUsername, setAdminUsername] = useState(initialUsername);
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const [loginUser, setLoginUser] = useState('terradocacau');
  const [loginPass, setLoginPass] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');

  const [activeTab, setActiveTab] = useState<'pedidos' | 'clientes'>('pedidos');
  const [statusFilter, setStatusFilter] = useState<'todos' | OrderStatus>('todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');

  useEffect(() => {
    let active = true;
    apiGetAdminStatus()
      .then((res) => {
        if (!active) return;
        setSetupRequired(res.setupRequired);
      })
      .catch(() => {
        if (!active) return;
        setSetupRequired(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadDashboard = useCallback(async (token: string) => {
    setLoadingData(true);
    setDataError('');
    try {
      const data = await apiAdminDashboard(token);
      setDashboard(data);
      const initialNotes: Record<string, string> = {};
      for (const order of data.orders) {
        initialNotes[order.id] = order.adminNotes || '';
      }
      setNotesDraft(initialNotes);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Erro ao carregar dados.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (adminToken) {
      void loadDashboard(adminToken);
    }
  }, [adminToken, loadDashboard]);

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (setupRequired) {
        const res = await apiAdminSetup({
          username: loginUser.trim(),
          password: loginPass,
        });
        setSetupRequired(false);
        setAdminUsername(res.admin.username);
        setAdminToken(res.token);
        setLoginPass('');
      } else {
        const res = await apiAdminLogin({
          username: loginUser.trim(),
          password: loginPass,
        });
        setAdminUsername(res.admin.username);
        setAdminToken(res.token);
        setLoginPass('');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    await apiLogout(adminToken);
    setAdminToken(null);
    setDashboard(null);
    setAdminUsername('');
    onLoggedOut?.();
  }

  async function handleStatusChange(orderId: string, status: OrderStatus) {
    if (!adminToken) return;
    setSavingOrderId(orderId);
    setFeedbackMsg('');
    try {
      const res = await apiAdminUpdateOrder(adminToken, orderId, { status });
      setDashboard((prev) => {
        if (!prev) return prev;
        const orders = prev.orders.map((o) => (o.id === orderId ? res.order : o));
        return {
          ...prev,
          orders,
          metrics: {
            ...prev.metrics,
            pendingOrders: orders.filter((o) => o.status === 'pendente').length,
          },
        };
      });
      setFeedbackMsg(`Status do pedido ${orderId} atualizado.`);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setSavingOrderId(null);
    }
  }

  async function handleSaveNotes(orderId: string) {
    if (!adminToken) return;
    setSavingOrderId(orderId);
    setFeedbackMsg('');
    try {
      const noteValue = notesDraft[orderId] ?? '';
      const res = await apiAdminUpdateOrder(adminToken, orderId, { adminNotes: noteValue });
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              orders: prev.orders.map((o) => (o.id === orderId ? res.order : o)),
            }
          : prev
      );
      setFeedbackMsg(`Anotação interna do pedido ${orderId} salva.`);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Erro ao salvar anotação.');
    } finally {
      setSavingOrderId(null);
    }
  }

  async function handleDeleteOrder(orderId: string) {
    if (!adminToken) return;
    setSavingOrderId(orderId);
    setConfirmDeleteId(null);
    try {
      await apiAdminDeleteOrder(adminToken, orderId);
      setDashboard((prev) => {
        if (!prev) return prev;
        const orders = prev.orders.filter((o) => o.id !== orderId);
        return {
          ...prev,
          orders,
          metrics: {
            totalOrders: orders.length,
            pendingOrders: orders.filter((o) => o.status === 'pendente').length,
            totalCustomers: prev.customers.length,
            estimatedRevenue: Number(
              orders.reduce((sum, o) => sum + (Number(o.totalEstimado) || 0), 0).toFixed(2)
            ),
          },
        };
      });
      setFeedbackMsg(`Pedido ${orderId} removido.`);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Erro ao excluir pedido.');
    } finally {
      setSavingOrderId(null);
    }
  }

  const filteredOrders = useMemo(() => {
    const orders = dashboard?.orders ?? [];
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'todos' && order.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        order.id,
        order.customerName,
        order.customerPhone,
        order.customerEmail,
        order.cidadeEstado,
        order.empresa,
        order.observacoes,
        ...order.items.map((i) => i.name),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [dashboard, statusFilter, searchQuery]);

  const filteredCustomers = useMemo(() => {
    const customers = dashboard?.customers ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c: CustomerProfile) =>
      [c.nome, c.celular, c.email, c.cidade, c.estado, c.empresa]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [dashboard, searchQuery]);

  // Login / First-run setup gate
  if (!adminToken) {
    return (
      <div className="min-h-screen bg-tc-forest-950 text-tc-cream-50">
        <header className="border-b border-tc-forest-700/60 px-6 py-4">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <CacaoEmblem className="h-7 w-7" />
              <span className="font-display text-base font-bold tracking-wider whitespace-nowrap">
                Terra do Cacau
              </span>
            </div>
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-tc-cream-200 transition-colors hover:text-tc-gold-300 whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar para a loja
            </button>
          </div>
        </header>

        <main className="mx-auto flex min-h-[calc(100vh-65px)] max-w-md items-center px-6 py-12">
          <div className="w-full rounded-lg border border-tc-forest-700 bg-tc-forest-900 p-8 shadow-xl">
            <p className="text-xs font-medium text-tc-gold-400">
              {setupRequired ? 'Primeiro acesso administrativo' : 'Área restrita'}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-tc-cream-50">
              {setupRequired ? 'Definir acesso do painel' : 'Painel Administrativo'}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-tc-cream-200/80">
              {setupRequired
                ? 'Como ainda não há senha administrativa configurada neste ambiente, defina o usuário e a senha de acesso uma única vez abaixo.'
                : 'Entre com seu login e senha de administrador para consultar clientes, celulares e itens escolhidos.'}
            </p>

            <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  className="mb-1.5 block text-xs font-medium text-tc-cream-200"
                  htmlFor="adm-user"
                >
                  Login do administrador
                </label>
                <input
                  id="adm-user"
                  type="text"
                  required
                  autoComplete="username"
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  className="w-full rounded-md border border-tc-forest-700 bg-tc-forest-950 px-3.5 py-2.5 text-sm text-tc-cream-50 outline-none focus:border-tc-gold-400"
                />
              </div>

              <div>
                <label
                  className="mb-1.5 block text-xs font-medium text-tc-cream-200"
                  htmlFor="adm-pass"
                >
                  Senha
                </label>
                <input
                  id="adm-pass"
                  type="password"
                  required
                  autoComplete={setupRequired ? 'new-password' : 'current-password'}
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder="Digite a senha"
                  className="w-full rounded-md border border-tc-forest-700 bg-tc-forest-950 px-3.5 py-2.5 text-sm text-tc-cream-50 outline-none focus:border-tc-gold-400"
                />
              </div>

              {authError && (
                <div className="rounded-md border border-red-400/50 bg-red-950/60 px-3.5 py-2.5 text-xs text-red-100">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading || setupRequired === null}
                className="w-full rounded-md bg-tc-gold-400 px-5 py-3 text-sm font-semibold text-tc-forest-950 transition-colors hover:bg-tc-gold-300 disabled:opacity-60"
              >
                {authLoading
                  ? 'Validando...'
                  : setupRequired
                    ? 'Salvar acesso e entrar'
                    : 'Entrar no painel'}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <CacaoEmblem className="h-7 w-7 shrink-0" />
            <div className="min-w-0 truncate">
              <span className="font-display text-base font-bold text-tc-forest-900 whitespace-nowrap">
                Terra do Cacau
              </span>
              <span className="mx-2 text-slate-300" aria-hidden="true">/</span>
              <span className="text-sm font-medium text-slate-600 whitespace-nowrap">
                Painel Administrativo
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadDashboard(adminToken)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
            <button
              type="button"
              onClick={() => void apiAdminDownloadCsv(adminToken)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={onBackToStore}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Loja
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md bg-tc-forest-900 px-3 py-2 text-xs font-medium text-tc-cream-50 transition-colors hover:bg-tc-forest-800 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Conectado como {adminUsername || 'admin'}</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-tc-forest-900">
              Pedidos e contatos para WhatsApp
            </h1>
          </div>
          {feedbackMsg && (
            <p className="text-xs font-medium text-emerald-700">{feedbackMsg}</p>
          )}
        </div>

        {/* KPI Row */}
        <section className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Pedidos recebidos</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {dashboard?.metrics.totalOrders ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Aguardando contato (48h)</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-amber-700">
              {dashboard?.metrics.pendingOrders ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Clientes cadastrados</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {dashboard?.metrics.totalCustomers ?? 0}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Volume estimado</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-tc-forest-800">
              {formatBRL(dashboard?.metrics.estimatedRevenue ?? 0)}
            </p>
          </div>
        </section>

        {dataError && (
          <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {dataError}
          </div>
        )}

        {/* Toolbar: Tabs + Search + Status Filter */}
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="inline-flex w-fit items-center gap-1 rounded-md bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('pedidos')}
              className={`rounded px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'pedidos'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pedidos ({dashboard?.orders.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('clientes')}
              className={`rounded px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'clientes'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Clientes ({dashboard?.customers.length ?? 0})
            </button>
          </div>

          <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
            {activeTab === 'pedidos' && (
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-200/70 p-1">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatusFilter(opt.value)}
                    className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      statusFilter === opt.value
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nome, celular, item..."
                className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-tc-forest-800"
              />
            </div>
          </div>
        </div>

        {/* Orders View */}
        {activeTab === 'pedidos' ? (
          loadingData && !dashboard ? (
            <div className="space-y-4">
              <div className="h-36 animate-pulse rounded-lg bg-slate-200" />
              <div className="h-36 animate-pulse rounded-lg bg-slate-200" />
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
              <p className="text-sm font-medium text-slate-800">Nenhum pedido encontrado</p>
              <p className="mt-1 text-xs text-slate-500">
                Quando um cliente se cadastrar e escolher seus produtos na loja, os detalhes e o celular aparecerão aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => (
                <article
                  key={order.id}
                  className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6"
                >
                  <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {order.id}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{order.tipo === 'atacado' ? 'Atacado' : 'Varejo'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {new Date(order.createdAt).toLocaleString('pt-BR')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-semibold ${STATUS_TEXT_COLOR[order.status]}`}>
                          {ORDER_STATUS_LABEL[order.status]}
                        </span>
                      </div>
                      <h2 className="text-lg font-semibold text-slate-900">{order.customerName}</h2>
                      <p className="text-sm text-slate-600 tabular-nums">
                        Celular: <strong className="text-slate-900">{order.customerPhone}</strong>
                        {order.customerEmail ? ` · ${order.customerEmail}` : ''}
                        {order.empresa ? ` · ${order.empresa}` : ''}
                        {order.cidadeEstado ? ` · ${order.cidadeEstado}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <select
                        aria-label={`Alterar status de ${order.id}`}
                        value={order.status}
                        disabled={savingOrderId === order.id}
                        onChange={(e) =>
                          void handleStatusChange(order.id, e.target.value as OrderStatus)
                        }
                        className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-tc-forest-800"
                      >
                        <option value="pendente">Aguardando contato</option>
                        <option value="em_atendimento">Em atendimento</option>
                        <option value="confirmado">Confirmado</option>
                        <option value="finalizado">Finalizado</option>
                      </select>

                      <a
                        href={buildWhatsAppUrl(order.customerPhone, buildOrderWhatsAppMessage(order))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
                      >
                        Chamar no WhatsApp
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>

                      {confirmDeleteId === order.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingOrderId === order.id}
                            onClick={() => void handleDeleteOrder(order.id)}
                            className="rounded-md bg-red-700 px-2.5 py-2 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={savingOrderId === order.id}
                          onClick={() => setConfirmDeleteId(order.id)}
                          aria-label={`Excluir pedido ${order.id}`}
                          className="rounded-md border border-slate-200 p-2 text-slate-500 transition-colors hover:border-red-300 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Itemized Products Table */}
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-4 font-medium">Produto escolhido</th>
                          <th className="py-2 pr-4 font-medium">Categoria</th>
                          <th className="py-2 pr-4 text-right font-medium">Qtd (kg)</th>
                          <th className="py-2 pr-4 text-right font-medium">Preço/kg</th>
                          <th className="py-2 text-right font-medium">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {order.items.map((item, idx) => (
                          <tr key={`${item.productId}-${idx}`}>
                            <td className="py-2.5 pr-4 font-medium text-slate-900">{item.name}</td>
                            <td className="py-2.5 pr-4 text-slate-500">{item.category}</td>
                            <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-900">
                              {item.quantityKg}
                            </td>
                            <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-600">
                              {item.unitPrice > 0 ? formatBRL(item.unitPrice) : '—'}
                            </td>
                            <td className="py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                              {item.subtotal > 0 ? formatBRL(item.subtotal) : 'Sob cotação'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-slate-200">
                          <td colSpan={4} className="py-2.5 pr-4 text-right font-medium text-slate-600">
                            Total estimado
                          </td>
                          <td className="py-2.5 text-right font-mono text-sm font-bold tabular-nums text-tc-forest-900">
                            {order.totalEstimado > 0 ? formatBRL(order.totalEstimado) : 'Sob cotação'}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {order.observacoes && (
                    <p className="mt-3 rounded-md bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                      <strong>Observação do cliente:</strong> {order.observacoes}
                    </p>
                  )}

                  {/* Admin internal notes */}
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      maxLength={600}
                      value={notesDraft[order.id] ?? ''}
                      onChange={(e) =>
                        setNotesDraft((prev) => ({ ...prev, [order.id]: e.target.value }))
                      }
                      placeholder="Anotação interna (ex.: frete cotado, horário de retorno...)"
                      className="flex-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-tc-forest-800 focus:bg-white"
                    />
                    <button
                      type="button"
                      disabled={savingOrderId === order.id}
                      onClick={() => void handleSaveNotes(order.id)}
                      className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
                    >
                      Salvar nota
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : (
          /* Customers Directory View */
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            {filteredCustomers.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">
                Nenhum cliente cadastrado encontrado.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="px-4 py-3 font-semibold">Cliente</th>
                    <th className="px-4 py-3 font-semibold">Celular / WhatsApp</th>
                    <th className="px-4 py-3 font-semibold">E-mail</th>
                    <th className="px-4 py-3 font-semibold">Cidade / Empresa</th>
                    <th className="px-4 py-3 font-semibold">Cadastro</th>
                    <th className="px-4 py-3 text-right font-semibold">Contato</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCustomers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">{c.nome}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-800">{c.celular}</td>
                      <td className="px-4 py-3 text-slate-600">{c.email || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {[c.cidade ? `${c.cidade}${c.estado ? `/${c.estado}` : ''}` : '', c.empresa]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                        {new Date(c.createdAt).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <a
                          href={buildWhatsAppUrl(
                            c.celular,
                            `Olá, ${c.nome}! Aqui é da Terra do Cacau. Vi seu cadastro em nosso site e estou entrando em contato para ajudar com seu pedido.`
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline whitespace-nowrap"
                        >
                          WhatsApp
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
