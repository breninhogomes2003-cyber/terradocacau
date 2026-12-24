import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  User,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  FAQ_ITEMS,
  formatBRL,
  ORIGIN_STEPS,
  RETAIL_PRODUCTS,
  WHOLESALE_ITEMS,
  type CustomerProfile,
  type OrderRecord,
  type ProductCategory,
  type RetailProduct,
} from './data/catalog';
import {
  apiCreateOrder,
  apiGetMyOrders,
  apiLogout,
  type OrderSubmissionPayload,
} from './lib/api';
import { GALLERY_STORIES, getProductVisual, MEDIA } from './lib/media';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal, type PendingSelectionSummary } from './components/AuthModal';
import { CacaoEmblem } from './components/CacaoEmblem';
import { CartDrawer, type CartEntry } from './components/CartDrawer';
import { MyOrdersModal } from './components/MyOrdersModal';
import { OrderSuccessModal } from './components/OrderSuccessModal';

const CATEGORY_TABS: { id: ProductCategory; label: string }[] = [
  { id: 'todos', label: 'Todos' },
  { id: 'po', label: 'Cacau em pó' },
  { id: 'nibs', label: 'Amêndoas e nibs' },
  { id: 'gord', label: 'Manteiga e massa' },
];

export default function App() {
  // SPA view routing: storefront or /admin
  const [view, setView] = useState<'store' | 'admin'>(() =>
    window.location.pathname.startsWith('/admin') ? 'admin' : 'store'
  );

  // Sync popstate for browser back/forward
  useEffect(() => {
    const onPopState = () => {
      setView(window.location.pathname.startsWith('/admin') ? 'admin' : 'store');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = useCallback((nextView: 'store' | 'admin') => {
    const targetPath = nextView === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Storefront UI state
  const [heroSlide, setHeroSlide] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>('todos');
  const [cardQty, setCardQty] = useState<Record<string, number>>(() =>
    Object.fromEntries(RETAIL_PRODUCTS.map((p) => [p.id, 1]))
  );
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  // Cart state
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartObs, setCartObs] = useState('');
  const [cartError, setCartError] = useState('');

  // Wholesale quote form state
  const [wsProductId, setWsProductId] = useState(WHOLESALE_ITEMS[0].id);
  const [wsQuantity, setWsQuantity] = useState(String(WHOLESALE_ITEMS[0].minKg));
  const [wsEmpresa, setWsEmpresa] = useState('');
  const [wsCidadeEstado, setWsCidadeEstado] = useState('');
  const [wsCustomName, setWsCustomName] = useState('');
  const [wsObs, setWsObs] = useState('');
  const [wsError, setWsError] = useState('');

  // Auth & orders state (token strictly kept in React memory)
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [adminSession, setAdminSession] = useState<{ token: string; username: string } | null>(null);
  const [myOrders, setMyOrders] = useState<OrderRecord[]>([]);
  const [loadingMyOrders, setLoadingMyOrders] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'register' | 'login'>('register');
  const [pendingPayload, setPendingPayload] = useState<OrderSubmissionPayload | null>(null);
  const [pendingSummary, setPendingSummary] = useState<PendingSelectionSummary | null>(null);

  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [successOrder, setSuccessOrder] = useState<OrderRecord | null>(null);
  const [myOrdersOpen, setMyOrdersOpen] = useState(false);

  // Toast auto-clear
  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(''), 2800);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  // Subtle hero auto-rotation every 8 seconds
  useEffect(() => {
    if (view !== 'store') return;
    const id = window.setInterval(() => {
      setHeroSlide((prev) => (prev === 0 ? 1 : 0));
    }, 8000);
    return () => window.clearInterval(id);
  }, [view]);

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'todos') return RETAIL_PRODUCTS;
    return RETAIL_PRODUCTS.filter((p) => p.category === selectedCategory);
  }, [selectedCategory]);

  const cartCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantityKg, 0),
    [cart]
  );

  const handleAddToCart = (product: RetailProduct, qty?: number) => {
    const amount = Math.max(1, Math.min(9999, Math.floor(qty ?? cardQty[product.id] ?? 1)));
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantityKg: item.quantityKg + amount }
            : item
        );
      }
      return [...prev, { product, quantityKg: amount }];
    });
    setToastMsg(`${amount} kg de ${product.name} adicionado ao carrinho`);
  };

  const handleOrderSingleProduct = (product: RetailProduct) => {
    const qty = Math.max(1, Math.floor(cardQty[product.id] ?? 1));
    const payload: OrderSubmissionPayload = {
      tipo: 'varejo',
      items: [{ productId: product.id, quantityKg: qty }],
    };
    const summary: PendingSelectionSummary = {
      label: 'Item selecionado',
      items: [
        {
          name: product.name,
          quantityKg: qty,
          subtotal: product.price * qty,
        },
      ],
      totalEstimado: product.price * qty,
    };

    if (customerToken && customer) {
      void submitOrderWithToken(customerToken, payload, false);
    } else {
      setPendingPayload(payload);
      setPendingSummary(summary);
      setAuthInitialMode('register');
      setAuthModalOpen(true);
    }
  };

  const handleUpdateCartQty = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((item) => item.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? { ...item, quantityKg: Math.min(9999, nextQty) }
          : item
      )
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const submitOrderWithToken = async (
    token: string,
    payload: OrderSubmissionPayload,
    clearCartOnSuccess: boolean
  ) => {
    setSubmittingOrder(true);
    setCartError('');
    setWsError('');
    try {
      const res = await apiCreateOrder(token, payload);
      setSuccessOrder(res.order);
      setCartOpen(false);
      setAuthModalOpen(false);
      setPendingPayload(null);
      setPendingSummary(null);
      if (clearCartOnSuccess) {
        setCart([]);
        setCartObs('');
      }
      if (payload.tipo === 'atacado') {
        setWsObs('');
        setWsCustomName('');
      }
      setMyOrders((prev) => [res.order, ...prev]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao registrar pedido.';
      if (payload.tipo === 'atacado') {
        setWsError(message);
      } else {
        setCartError(message);
      }
      setToastMsg(message);
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCartCheckout = () => {
    if (cart.length === 0) return;
    const payload: OrderSubmissionPayload = {
      tipo: 'varejo',
      items: cart.map((entry) => ({
        productId: entry.product.id,
        quantityKg: entry.quantityKg,
      })),
      observacoes: cartObs.trim() || undefined,
    };
    const summary: PendingSelectionSummary = {
      label: 'Seu pedido (Varejo)',
      items: cart.map((entry) => ({
        name: entry.product.name,
        quantityKg: entry.quantityKg,
        subtotal: entry.product.price * entry.quantityKg,
      })),
      totalEstimado: cart.reduce(
        (sum, entry) => sum + entry.product.price * entry.quantityKg,
        0
      ),
    };

    if (customerToken && customer) {
      void submitOrderWithToken(customerToken, payload, true);
    } else {
      setCartOpen(false);
      setPendingPayload(payload);
      setPendingSummary(summary);
      setAuthInitialMode('register');
      setAuthModalOpen(true);
    }
  };

  const handleWholesaleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setWsError('');

    const qty = Math.floor(Number(wsQuantity));
    if (!Number.isFinite(qty) || qty < 1) {
      setWsError('Informe uma quantidade válida em quilos.');
      return;
    }

    const selected = WHOLESALE_ITEMS.find((w) => w.id === wsProductId);
    if (selected && qty < selected.minKg) {
      setWsError(`Quantidade mínima para ${selected.name} é ${selected.minKg} kg.`);
      return;
    }

    const payload: OrderSubmissionPayload = {
      tipo: 'atacado',
      items: [
        {
          productId: wsProductId,
          quantityKg: qty,
          customName: wsProductId === 'outro' ? wsCustomName.trim() : undefined,
        },
      ],
      empresa: wsEmpresa.trim() || undefined,
      cidadeEstado: wsCidadeEstado.trim() || undefined,
      observacoes: wsObs.trim() || undefined,
    };

    const summary: PendingSelectionSummary = {
      label: 'Cotação de Atacado',
      items: [
        {
          name: selected ? selected.name : wsCustomName.trim() || 'Outro produto',
          quantityKg: qty,
          subtotal: selected ? selected.pricePerKg * qty : 0,
        },
      ],
      totalEstimado: selected ? selected.pricePerKg * qty : 0,
    };

    if (customerToken && customer) {
      void submitOrderWithToken(customerToken, payload, false);
    } else {
      setPendingPayload(payload);
      setPendingSummary(summary);
      setAuthInitialMode('register');
      setAuthModalOpen(true);
    }
  };

  const handleAuthenticated = (token: string, profile: CustomerProfile) => {
    setCustomerToken(token);
    setCustomer(profile);
    if (pendingPayload) {
      const shouldClearCart =
        pendingPayload.tipo === 'varejo' &&
        cart.length > 0 &&
        pendingPayload.items.length === cart.length;
      void submitOrderWithToken(token, pendingPayload, shouldClearCart);
    } else {
      setAuthModalOpen(false);
      setToastMsg(`Bem-vindo(a), ${profile.nome.split(' ')[0]}!`);
    }
  };

  const handleOpenMyOrders = async () => {
    if (!customerToken) {
      setPendingPayload(null);
      setPendingSummary(null);
      setAuthInitialMode('login');
      setAuthModalOpen(true);
      return;
    }
    setSuccessOrder(null);
    setMyOrdersOpen(true);
    setLoadingMyOrders(true);
    try {
      const res = await apiGetMyOrders(customerToken);
      setMyOrders(res.orders);
    } catch {
      // keep current state
    } finally {
      setLoadingMyOrders(false);
    }
  };

  const handleCustomerLogout = async () => {
    await apiLogout(customerToken);
    setCustomerToken(null);
    setCustomer(null);
    setMyOrders([]);
    setMyOrdersOpen(false);
    setToastMsg('Você saiu da sua conta.');
  };

  const handleGalleryCta = (productId: string) => {
    const product = RETAIL_PRODUCTS.find((p) => p.id === productId);
    if (!product) return;
    handleAddToCart(product, 1);
    setCartOpen(true);
  };

  const handleAdminAuthenticated = (token: string, username: string) => {
    setAuthModalOpen(false);
    setPendingPayload(null);
    setPendingSummary(null);
    setAdminSession({ token, username });
    navigateTo('admin');
  };

  if (view === 'admin') {
    return (
      <AdminPanel
        initialToken={adminSession?.token ?? null}
        initialUsername={adminSession?.username ?? ''}
        onBackToStore={() => navigateTo('store')}
        onLoggedOut={() => {
          setAdminSession(null);
          navigateTo('store');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-tc-cream-100 text-tc-ink">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-tc-gold-400/20 bg-[#0a291c] text-tc-cream-50">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          {/* Brand lockup */}
          <a
            href="#inicio"
            className="flex items-center gap-2.5 font-display text-sm font-bold tracking-[0.12em] text-[#f4ead2] uppercase whitespace-nowrap shrink-0 sm:text-base"
          >
            <CacaoEmblem className="h-9 w-9 shrink-0" />
            <span className="hidden sm:inline">Terra do Cacau</span>
          </a>

          {/* Navigation links */}
          <nav
            aria-label="Seções"
            className="hidden items-center gap-6 text-sm font-medium text-[#f4ead2]/90 lg:flex"
          >
            <a href="#produtos" className="transition-colors hover:text-[#d6b25e] whitespace-nowrap shrink-0">
              Produtos
            </a>
            <a href="#galeria" className="transition-colors hover:text-[#d6b25e] whitespace-nowrap shrink-0">
              Galeria
            </a>
            <a href="#atacado" className="transition-colors hover:text-[#d6b25e] whitespace-nowrap shrink-0">
              Atacado
            </a>
            <a href="#origem" className="transition-colors hover:text-[#d6b25e] whitespace-nowrap shrink-0">
              Origem
            </a>
            <a href="#perguntas" className="transition-colors hover:text-[#d6b25e] whitespace-nowrap shrink-0">
              Perguntas
            </a>
            <a href="#contato" className="transition-colors hover:text-[#d6b25e] whitespace-nowrap shrink-0">
              Contato
            </a>
          </nav>

          {/* Visible actions: Login/Cadastro & Carrinho */}
          <div className="flex items-center gap-2 shrink-0 sm:gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (customer) {
                  void handleOpenMyOrders();
                } else {
                  setPendingPayload(null);
                  setPendingSummary(null);
                  setAuthInitialMode('login');
                  setAuthModalOpen(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#f4ead2]/40 bg-transparent px-3 py-2 text-xs font-semibold text-[#f4ead2] transition-colors hover:border-[#d6b25e] hover:text-[#ebd08a] whitespace-nowrap shrink-0 sm:px-3.5 sm:text-sm"
            >
              <User className="h-3.5 w-3.5" />
              <span>{customer ? customer.nome.split(' ')[0] : 'Entrar / Cadastrar'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Abrir carrinho"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#e0be6e] px-3.5 py-2 text-xs font-semibold text-[#1a1306] transition-colors hover:bg-[#ebd08a] whitespace-nowrap shrink-0 sm:px-4 sm:text-sm"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">Carrinho</span>
              {cartCount > 0 && <span className="tabular-nums">({cartCount})</span>}
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero 2-Slide Carousel — exact reference styling */}
        <section
          id="inicio"
          aria-label="Destaques"
          className="relative overflow-hidden bg-[radial-gradient(ellipse_at_70%_40%,#144d35_0%,#0c3323_52%,#082318_100%)] text-[#f4ead2]"
        >
          <div className="mx-auto max-w-6xl px-6 pb-8 pt-12 sm:pt-16 lg:min-h-[600px] lg:pt-14">
            {heroSlide === 0 ? (
              <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
                <div className="lg:col-span-7">
                  <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#d6b25e]">
                    <span aria-hidden="true" className="inline-block h-[1px] w-7 bg-[#d6b25e]" />
                    <span>Varejo · toda a linha com 34% de desconto</span>
                  </div>

                  <h1 className="mt-5 font-display text-[clamp(2.35rem,4.5vw,3.9rem)] font-bold uppercase leading-[1.08] tracking-[0.02em] text-[#f4ead2]">
                    O melhor cacau,
                    <br />
                    <span className="text-[#d6b25e]">direto da</span>
                    <br />
                    <span className="text-[#d6b25e]">origem</span> até você
                  </h1>

                  <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-[#e8e3d3]/90 sm:text-base">
                    Amêndoas, cacau em pó, nibs, manteiga e massa de cacau selecionados, com preço
                    de quem compra direto do produtor.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-3.5">
                    <a
                      href="#produtos"
                      className="rounded-md bg-[#e0be6e] px-6 py-3 text-sm font-semibold text-[#1a1306] transition-colors hover:bg-[#ebd08a] whitespace-nowrap"
                    >
                      Ver produtos
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        if (customer) {
                          void handleOpenMyOrders();
                        } else {
                          setPendingPayload(null);
                          setPendingSummary(null);
                          setAuthInitialMode('register');
                          setAuthModalOpen(true);
                        }
                      }}
                      className="inline-flex items-center gap-2 rounded-md border border-[#d6b25e]/45 bg-[#09281b]/40 px-6 py-3 text-sm font-semibold text-[#f4ead2] transition-colors hover:border-[#d6b25e] hover:text-[#ebd08a] whitespace-nowrap"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>Comprar pelo WhatsApp</span>
                    </button>
                  </div>

                  <ul className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#e8e3d3]/90 sm:text-[13px]">
                    <li className="inline-flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-[#d6b25e]" />
                      <span>Produto natural</span>
                    </li>
                    <li className="inline-flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-[#d6b25e]" />
                      <span>Qualidade garantida</span>
                    </li>
                    <li className="inline-flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-[#d6b25e]" />
                      <span>Entrega para todo o Brasil</span>
                    </li>
                  </ul>
                </div>

                <div className="relative flex justify-center lg:col-span-5 lg:justify-end">
                  <div className="relative w-full max-w-[430px]">
                    <div className="overflow-hidden rounded-xl border border-[#d6b25e]/35 bg-[#0a2a1d] shadow-[0_24px_50px_rgba(0,0,0,0.45)]">
                      <img
                        src={MEDIA.hero}
                        alt="Trabalhadores espalhando amêndoas de cacau para secar ao sol nas barcaças"
                        referrerPolicy="no-referrer"
                        className="aspect-[4/5] w-full object-cover object-center"
                      />
                    </div>

                    {/* Circular floating 34% discount seal overlapping bottom-left */}
                    <div className="absolute -bottom-5 -left-5 flex h-28 w-28 flex-col items-center justify-center rounded-full border-2 border-[#d6b25e] bg-[#092418]/95 text-center shadow-[0_12px_30px_rgba(0,0,0,0.55)] ring-1 ring-[#d6b25e]/30 ring-inset sm:h-32 sm:w-32">
                      <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#f4ead2]/90">
                        Toda a linha
                      </span>
                      <span className="my-0.5 font-display text-3xl font-bold leading-none tabular-nums text-[#e3c374] sm:text-4xl">
                        34%
                      </span>
                      <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-[#f4ead2]/90">
                        de desconto
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
                <div className="flex flex-col justify-center lg:col-span-6">
                  <p className="text-xs font-medium tracking-wide text-tc-gold-400">
                    Atacado e revenda
                  </p>
                  <h1 className="mt-3 font-display text-[clamp(2.1rem,3.8vw,3.4rem)] font-bold leading-[1.12] text-tc-cream-50">
                    Cacau em grande quantidade, com{' '}
                    <em className="not-italic text-tc-gold-300">preço de origem</em>
                  </h1>
                  <p className="mt-5 max-w-xl text-base leading-relaxed text-tc-cream-200">
                    Para confeiteiros, chocolateiros, lojas e indústrias: registre sua cotação com
                    seu celular e retornamos pelo WhatsApp em até 48h com condições diretas.
                  </p>
                  <div className="mt-8 flex flex-wrap items-center gap-3">
                    <a
                      href="#atacado"
                      className="rounded-md bg-tc-gold-400 px-6 py-3 text-sm font-semibold text-tc-forest-950 transition-colors hover:bg-tc-gold-300 whitespace-nowrap"
                    >
                      Pedir cotação
                    </a>
                    <a
                      href="#produtos"
                      className="rounded-md border border-tc-cream-200/40 px-6 py-3 text-sm font-semibold text-tc-cream-50 transition-colors hover:border-tc-gold-300 hover:text-tc-gold-300 whitespace-nowrap"
                    >
                      Ver varejo
                    </a>
                  </div>
                  <p className="mt-7 text-xs text-tc-cream-200/85">
                    Direto do produtor · Bahia, Pará e Espírito Santo · Entrega segura
                  </p>
                </div>

                <div className="flex flex-col justify-center gap-3 lg:col-span-6">
                  {[
                    {
                      title: 'Amêndoas secas',
                      price: 'R$ 14,90',
                      min: 'a partir de 500 kg',
                      img: MEDIA.amendoas,
                      cls: 'object-cover',
                    },
                    {
                      title: 'Nibs de cacau',
                      price: 'R$ 69,90',
                      min: 'a partir de 10 kg',
                      img: MEDIA.nibs,
                      cls: 'object-cover',
                    },
                    {
                      title: 'Massa de cacau 100%',
                      price: 'R$ 189,90',
                      min: 'a partir de 5 kg',
                      img: MEDIA.manteigaMassa,
                      cls: 'object-cover object-[82%_50%] scale-110',
                    },
                  ].map((tile) => (
                    <a
                      key={tile.title}
                      href="#atacado"
                      className="flex items-center gap-4 rounded-lg border border-tc-forest-700 bg-tc-forest-800/80 p-3.5 transition-colors hover:border-tc-gold-400/60"
                    >
                      <div className="h-20 w-24 shrink-0 overflow-hidden rounded-md bg-tc-forest-950">
                        <img
                          src={tile.img}
                          alt={tile.title}
                          referrerPolicy="no-referrer"
                          className={`h-full w-full ${tile.cls}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base font-semibold text-tc-cream-50">{tile.title}</h3>
                        <p className="mt-0.5 font-display text-xl font-bold tabular-nums text-tc-gold-300">
                          {tile.price}
                          <span className="font-sans text-xs font-normal text-tc-cream-200">/kg</span>
                        </p>
                        <p className="text-xs text-tc-cream-200/80">{tile.min}</p>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Carousel Controls */}
            <div className="mt-8 flex items-center justify-between border-t border-tc-forest-700/60 pt-5">
              <div className="flex items-center gap-2">
                {[0, 1].map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Ir para o destaque ${idx + 1}`}
                    onClick={() => setHeroSlide(idx)}
                    className={`h-2 rounded-sm transition-all ${
                      heroSlide === idx ? 'w-8 bg-tc-gold-400' : 'w-3 bg-tc-forest-700 hover:bg-tc-cream-200/60'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Destaque anterior"
                  onClick={() => setHeroSlide((prev) => (prev === 0 ? 1 : 0))}
                  className="rounded-md border border-tc-forest-700 p-2 text-tc-cream-200 transition-colors hover:border-tc-gold-400 hover:text-tc-gold-300"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Próximo destaque"
                  onClick={() => setHeroSlide((prev) => (prev === 0 ? 1 : 0))}
                  className="rounded-md border border-tc-forest-700 p-2 text-tc-cream-200 transition-colors hover:border-tc-gold-400 hover:text-tc-gold-300"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Perks Strip */}
        <div className="border-b border-tc-line bg-tc-cream-50">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-6 py-4 text-center text-xs font-medium text-tc-forest-800 sm:grid-cols-4">
            <span>Produto 100% natural</span>
            <span>Qualidade garantida</span>
            <span>Entrega para todo o Brasil</span>
            <span>Retorno em até 48h pelo WhatsApp</span>
          </div>
        </div>

        {/* Retail Products Catalog — identical to reference */}
        <section id="produtos" className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#8c6516]">
              <span aria-hidden="true" className="inline-block h-[1px] w-6 bg-[#8c6516]" />
              <span>Varejo</span>
            </div>
            <h2 className="mt-2 font-display text-3xl font-bold uppercase tracking-[0.02em] text-[#0f2419] sm:text-4xl">
              Nossos produtos
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#55645a]">
              Preços por quilo, já com 34% de desconto em relação ao valor original do mercado
              brasileiro. Escolha a quantidade e monte o seu pedido.
            </p>
          </div>

          {/* Interactive Category Filter Buttons */}
          <div
            role="group"
            aria-label="Filtrar produtos"
            className="mt-6 flex flex-wrap items-center gap-2"
          >
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={selectedCategory === tab.id}
                onClick={() => setSelectedCategory(tab.id)}
                className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  selectedCategory === tab.id
                    ? 'border-[#0f3b29] bg-[#0f3b29] text-[#f4ead2]'
                    : 'border-[#d6d2bb] bg-[#fbfaf3] text-[#17261d] hover:border-[#0f3b29]/60'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filteredProducts.map((product) => {
              const visual = getProductVisual(product.imageKey);
              const qty = cardQty[product.id] ?? 1;
              return (
                <article
                  key={product.id}
                  className="flex h-full flex-col overflow-hidden rounded-xl border border-[#d6d2bb] bg-[#fbfaf3] transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="relative aspect-square overflow-hidden bg-[#140d07]">
                    <img
                      src={visual.src}
                      alt={product.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className={`h-full w-full transition-transform duration-300 ${visual.imageClass}`}
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#120b06]/90 to-transparent" />
                    <span className="absolute left-2.5 top-2.5 rounded bg-[#e0be6e] px-2 py-0.5 text-[11px] font-bold leading-none tabular-nums text-[#1a1306]">
                      −{product.discountPercent}%
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <h3 className="text-[15px] font-semibold leading-snug text-[#17261d]">
                      {product.name}
                    </h3>

                    <div className="mt-2.5">
                      <p className="text-xs text-[#69786d] line-through tabular-nums">
                        Preço original: {formatBRL(product.originalPrice)}/{product.unit}
                      </p>
                      <p className="mt-0.5 text-xl font-bold tabular-nums text-[#0f3b29]">
                        {formatBRL(product.price)}
                        <span className="ml-0.5 text-xs font-normal text-[#55645a]">
                          /{product.unit}
                        </span>
                      </p>
                    </div>

                    <div className="mt-3.5 flex items-center gap-2">
                      <div className="inline-flex h-9 items-center rounded-md border border-[#d6d2bb] bg-white">
                        <button
                          type="button"
                          aria-label={`Diminuir quantidade de ${product.name}`}
                          onClick={() =>
                            setCardQty((prev) => ({
                              ...prev,
                              [product.id]: Math.max(1, (prev[product.id] ?? 1) - 1),
                            }))
                          }
                          className="flex h-full items-center justify-center px-2 text-[#17261d] hover:bg-[#f1efe3]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={9999}
                          aria-label={`Quantidade em kg de ${product.name}`}
                          value={qty}
                          onChange={(e) => {
                            const val = Math.max(1, Math.min(9999, Math.floor(Number(e.target.value) || 1)));
                            setCardQty((prev) => ({ ...prev, [product.id]: val }));
                          }}
                          className="h-full w-9 border-x border-[#d6d2bb] bg-white text-center text-xs font-semibold tabular-nums text-[#17261d] outline-none"
                        />
                        <button
                          type="button"
                          aria-label={`Aumentar quantidade de ${product.name}`}
                          onClick={() =>
                            setCardQty((prev) => ({
                              ...prev,
                              [product.id]: Math.min(9999, (prev[product.id] ?? 1) + 1),
                            }))
                          }
                          className="flex h-full items-center justify-center px-2 text-[#17261d] hover:bg-[#f1efe3]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddToCart(product)}
                        className="h-9 flex-1 rounded-md bg-[#0f3b29] px-3 text-xs font-semibold text-[#f4ead2] transition-colors hover:bg-[#0a2a1d] whitespace-nowrap"
                      >
                        Adicionar
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOrderSingleProduct(product)}
                      className="mt-3 text-left text-[11px] font-medium text-[#55645a] underline underline-offset-2 transition-colors hover:text-[#0f3b29]"
                    >
                      Pedir só este item no WhatsApp
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Gallery Showcase — identical 2-column horizontal cards */}
        <section id="galeria" className="bg-[#f1efe3] py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#8c6516]">
                <span aria-hidden="true" className="inline-block h-[1px] w-6 bg-[#8c6516]" />
                <span>Galeria</span>
              </div>
              <h2 className="mt-2 font-display text-3xl font-bold uppercase tracking-[0.02em] text-[#0f2419] sm:text-4xl">
                Veja de onde vem o seu cacau
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#55645a]">
                Da lavoura ao caminhão: o caminho que cada amêndoa faz até chegar ao seu negócio ou
                à sua cozinha. Toque em uma foto para ampliar e peça direto pelo WhatsApp.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {GALLERY_STORIES.map((story, idx) => (
                <article
                  key={story.id}
                  className="grid overflow-hidden rounded-xl border border-[#d6d2bb] bg-[#fbfaf3] sm:grid-cols-[44%_1fr]"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxIdx(idx)}
                    aria-label={`Ampliar foto: ${story.title}`}
                    className="group relative h-full min-h-[240px] w-full overflow-hidden bg-[#140d07]"
                  >
                    <img
                      src={story.image}
                      alt={story.alt}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className={`h-full w-full transition-transform duration-300 group-hover:scale-[1.04] ${story.imageClass}`}
                    />
                    <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded bg-[#0c1f16]/90 px-2.5 py-1 text-[11px] font-medium text-[#f4ead2]">
                      <ZoomIn className="h-3 w-3" />
                      Ampliar
                    </span>
                  </button>

                  <div className="flex flex-col justify-between p-5">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8c6516]">
                        {story.kicker}
                      </p>
                      <h3 className="mt-1.5 font-display text-[15px] font-bold uppercase leading-snug tracking-[0.02em] text-[#0f2419]">
                        {story.title}
                      </h3>
                      <p className="mt-2.5 text-xs leading-relaxed text-[#55645a]">
                        {story.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleGalleryCta(story.suggestedProductId)}
                      className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#0f3b29] px-3 py-2.5 text-xs font-semibold text-[#f4ead2] transition-colors hover:bg-[#0a2a1d]"
                    >
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{story.ctaLabel}</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Wholesale & Quote Form */}
        <section id="atacado" className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-7">
              <p className="text-xs font-medium tracking-wide text-tc-gold-700">
                Atacado e revenda
              </p>
              <h2 className="mt-1.5 font-display text-3xl font-bold text-tc-forest-900 sm:text-4xl">
                Preço de origem para quem compra em volume
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-tc-muted sm:text-base">
                Tabela de referência por quilo com pedido mínimo por produto. Registre sua
                cotação ao lado e retornamos pelo WhatsApp em até 48h.
              </p>

              <div className="mt-8 overflow-hidden rounded-lg border border-tc-line bg-tc-cream-50">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-tc-line bg-tc-cream-200/60 text-xs text-tc-muted">
                      <th className="px-5 py-3 font-semibold">Produto</th>
                      <th className="px-5 py-3 text-right font-semibold">Preço/kg</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-tc-line">
                    {WHOLESALE_ITEMS.map((item) => (
                      <tr key={item.id}>
                        <td className="px-5 py-4">
                          <p className="font-semibold text-tc-forest-900">{item.name}</p>
                          <p className="mt-0.5 text-xs text-tc-muted tabular-nums">
                            A partir de {item.minKg} kg
                            {item.note ? ` · ${item.note}` : ''}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-right font-display text-lg font-bold tabular-nums text-tc-forest-800 whitespace-nowrap">
                          {formatBRL(item.pricePerKg)}
                          <span className="font-sans text-xs font-normal text-tc-muted">/kg</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-lg border border-tc-line bg-tc-cream-50 p-6 sm:p-8 lg:col-span-5">
              <h3 className="font-display text-xl font-bold text-tc-forest-900">
                Peça sua cotação
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-tc-muted">
                Escolha o produto e a quantidade. Ao enviar, você informa seu cadastro com celular
                e nossa equipe retorna em até 48h.
              </p>

              <form onSubmit={handleWholesaleSubmit} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="ws-prod" className="mb-1 block text-xs font-medium text-tc-ink">
                    Produto
                  </label>
                  <select
                    id="ws-prod"
                    value={wsProductId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setWsProductId(nextId);
                      const found = WHOLESALE_ITEMS.find((w) => w.id === nextId);
                      if (found) setWsQuantity(String(found.minKg));
                    }}
                    className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none focus:border-tc-forest-800"
                  >
                    {WHOLESALE_ITEMS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({formatBRL(item.pricePerKg)}/kg, mín. {item.minKg} kg)
                      </option>
                    ))}
                    <option value="outro">Outro produto</option>
                  </select>
                </div>

                {wsProductId === 'outro' && (
                  <div>
                    <label htmlFor="ws-custom" className="mb-1 block text-xs font-medium text-tc-ink">
                      Qual produto você precisa?
                    </label>
                    <input
                      id="ws-custom"
                      type="text"
                      required
                      maxLength={120}
                      value={wsCustomName}
                      onChange={(e) => setWsCustomName(e.target.value)}
                      placeholder="Descreva o produto desejado"
                      className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none focus:border-tc-forest-800"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ws-qty" className="mb-1 block text-xs font-medium text-tc-ink">
                      Quantidade (kg)
                    </label>
                    <input
                      id="ws-qty"
                      type="number"
                      min={1}
                      max={100000}
                      required
                      value={wsQuantity}
                      onChange={(e) => setWsQuantity(e.target.value)}
                      className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm tabular-nums text-tc-ink outline-none focus:border-tc-forest-800"
                    />
                  </div>
                  <div>
                    <label htmlFor="ws-empresa" className="mb-1 block text-xs font-medium text-tc-ink">
                      Negócio (opcional)
                    </label>
                    <input
                      id="ws-empresa"
                      type="text"
                      maxLength={120}
                      value={wsEmpresa}
                      onChange={(e) => setWsEmpresa(e.target.value)}
                      placeholder="Confeitaria, loja..."
                      className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none focus:border-tc-forest-800"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="ws-cidade" className="mb-1 block text-xs font-medium text-tc-ink">
                    Cidade e estado
                  </label>
                  <input
                    id="ws-cidade"
                    type="text"
                    maxLength={120}
                    value={wsCidadeEstado}
                    onChange={(e) => setWsCidadeEstado(e.target.value)}
                    placeholder="Ex.: Curitiba / PR"
                    className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none focus:border-tc-forest-800"
                  />
                </div>

                <div>
                  <label htmlFor="ws-obs" className="mb-1 block text-xs font-medium text-tc-ink">
                    Observações (opcional)
                  </label>
                  <textarea
                    id="ws-obs"
                    rows={3}
                    maxLength={600}
                    value={wsObs}
                    onChange={(e) => setWsObs(e.target.value)}
                    placeholder="Frequência de compra, detalhes de entrega..."
                    className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none focus:border-tc-forest-800"
                  />
                </div>

                {wsError && (
                  <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                    {wsError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submittingOrder}
                  className="w-full rounded-md bg-tc-forest-800 px-5 py-3 text-sm font-semibold text-tc-cream-50 transition-colors hover:bg-tc-forest-900 disabled:opacity-60"
                >
                  {customer ? 'Registrar cotação' : 'Continuar para cadastro e cotar'}
                </button>

                <div className="flex items-start gap-2 text-xs leading-relaxed text-tc-muted">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-tc-gold-700" />
                  <span>Retornamos para o seu WhatsApp cadastrado em até 48 horas.</span>
                </div>
              </form>
            </div>
          </div>
        </section>

        {/* Origin & Process */}
        <section id="origem" className="border-y border-tc-line bg-tc-forest-900 py-16 text-tc-cream-50 sm:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium tracking-wide text-tc-gold-400">Nossa origem</p>
              <h2 className="mt-1.5 font-display text-3xl font-bold text-tc-cream-50 sm:text-4xl">
                Do pé de cacau ao seu pedido
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-tc-cream-200 sm:text-base">
                Trabalhamos com cacau de alta qualidade da <strong className="text-tc-gold-300">Bahia</strong>, do{' '}
                <strong className="text-tc-gold-300">Pará</strong> e do{' '}
                <strong className="text-tc-gold-300">Espírito Santo</strong>, com negociação direta
                com o produtor.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {ORIGIN_STEPS.map((step) => (
                <div
                  key={step.number}
                  className="rounded-lg border border-tc-forest-700 bg-tc-forest-800/60 p-6"
                >
                  <p className="font-mono text-xs font-semibold tabular-nums text-tc-gold-400">
                    {step.number}
                  </p>
                  <h3 className="mt-2 font-display text-xl font-bold text-tc-cream-50">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-tc-cream-200/90">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section id="perguntas" className="mx-auto max-w-4xl px-6 py-16 sm:py-20">
          <div className="text-center">
            <p className="text-xs font-medium tracking-wide text-tc-gold-700">
              Perguntas frequentes
            </p>
            <h2 className="mt-1.5 font-display text-3xl font-bold text-tc-forest-900 sm:text-4xl">
              Antes de pedir
            </h2>
          </div>

          <div className="mt-10 divide-y divide-tc-line rounded-lg border border-tc-line bg-tc-cream-50">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left text-sm font-semibold text-tc-forest-900 transition-colors hover:bg-tc-cream-200/40"
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-tc-muted transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm leading-relaxed text-tc-muted">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Closing CTA */}
        <section id="contato" className="bg-tc-cream-200 py-16">
          <div className="mx-auto max-w-3xl px-6 text-center">
            <p className="text-xs font-medium tracking-wide text-tc-gold-700">
              Atendimento exclusivo sob cadastro
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-tc-forest-900 sm:text-4xl">
              Escolha seu cacau e aguarde nosso contato
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-tc-muted sm:text-base">
              Faça seu cadastro com seu celular e informe os itens desejados. Nossa equipe analisa
              e chama você no WhatsApp em até 48 horas com o frete e a condição ideal.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (customer) {
                    setCartOpen(true);
                  } else {
                    setPendingPayload(null);
                    setPendingSummary(null);
                    setAuthInitialMode('register');
                    setAuthModalOpen(true);
                  }
                }}
                className="rounded-md bg-tc-forest-800 px-6 py-3 text-sm font-semibold text-tc-cream-50 transition-colors hover:bg-tc-forest-900 whitespace-nowrap"
              >
                {customer ? 'Revisar meu carrinho' : 'Fazer meu cadastro'}
              </button>
              <a
                href="#produtos"
                className="rounded-md border border-tc-forest-800 px-6 py-3 text-sm font-semibold text-tc-forest-800 transition-colors hover:bg-tc-cream-50 whitespace-nowrap"
              >
                Ver catálogo completo
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-tc-forest-700 bg-tc-forest-950 text-tc-cream-200">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <CacaoEmblem className="h-6 w-6" />
              <span className="font-display text-base font-bold tracking-wider text-tc-cream-50">
                Terra do Cacau
              </span>
            </div>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-tc-cream-200/75">
              Qualidade direto da origem. Cacau da Bahia, do Pará e do Espírito Santo.
              Atacado e varejo para todo o Brasil com retorno pelo WhatsApp em até 48h.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium">
            <button
              type="button"
              onClick={() => void handleOpenMyOrders()}
              className="text-tc-cream-200 transition-colors hover:text-tc-gold-300 whitespace-nowrap"
            >
              {customer ? 'Meus pedidos' : 'Entrar / Cadastrar'}
            </button>
            <a href="#produtos" className="text-tc-cream-200 transition-colors hover:text-tc-gold-300 whitespace-nowrap">
              Produtos
            </a>
            <a href="#atacado" className="text-tc-cream-200 transition-colors hover:text-tc-gold-300 whitespace-nowrap">
              Atacado
            </a>
          </div>
        </div>
      </footer>

      {/* Lightbox Modal for Gallery */}
      {lightboxIdx !== null && GALLERY_STORIES[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-tc-forest-950/90 p-4"
        >
          <button
            type="button"
            aria-label="Fechar imagem ampliada"
            onClick={() => setLightboxIdx(null)}
            className="absolute right-4 top-4 rounded-md bg-tc-forest-800/80 p-2 text-tc-cream-50 hover:bg-tc-forest-700"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="w-full max-w-3xl overflow-hidden rounded-lg border border-tc-forest-700 bg-tc-forest-900">
            <img
              src={GALLERY_STORIES[lightboxIdx].image}
              alt={GALLERY_STORIES[lightboxIdx].alt}
              referrerPolicy="no-referrer"
              className="max-h-[70vh] w-full object-contain bg-black"
            />
            <div className="p-5 text-tc-cream-50">
              <p className="text-xs text-tc-gold-400">{GALLERY_STORIES[lightboxIdx].kicker}</p>
              <h3 className="mt-1 font-display text-xl font-bold">
                {GALLERY_STORIES[lightboxIdx].title}
              </h3>
              <p className="mt-1.5 text-sm text-tc-cream-200">
                {GALLERY_STORIES[lightboxIdx].description}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-md border border-tc-gold-400/50 bg-tc-forest-950 px-4 py-2.5 text-xs font-medium text-tc-cream-50 shadow-xl whitespace-nowrap"
        >
          {toastMsg}
        </div>
      )}

      {/* Modals & Drawers */}
      <CartDrawer
        open={cartOpen}
        items={cart}
        customer={customer}
        observacoes={cartObs}
        submitting={submittingOrder}
        error={cartError}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemove={handleRemoveCartItem}
        onObservacoesChange={setCartObs}
        onSubmitOrder={handleCartCheckout}
      />

      <AuthModal
        open={authModalOpen}
        initialMode={authInitialMode}
        pendingSelection={pendingSummary}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingPayload(null);
          setPendingSummary(null);
        }}
        onAuthenticated={handleAuthenticated}
        onAdminAuthenticated={handleAdminAuthenticated}
      />

      <OrderSuccessModal
        order={successOrder}
        onClose={() => setSuccessOrder(null)}
        onOpenMyOrders={() => void handleOpenMyOrders()}
      />

      <MyOrdersModal
        open={myOrdersOpen}
        customer={customer}
        orders={myOrders}
        loading={loadingMyOrders}
        onClose={() => setMyOrdersOpen(false)}
        onLogout={() => void handleCustomerLogout()}
      />
    </div>
  );
}
