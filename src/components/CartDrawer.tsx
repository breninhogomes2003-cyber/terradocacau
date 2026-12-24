import { X, Trash2, Minus, Plus, Clock, ShoppingBag } from 'lucide-react';
import { formatBRL, type CustomerProfile, type RetailProduct } from '../data/catalog';
import { getProductVisual } from '../lib/media';

export interface CartEntry {
  product: RetailProduct;
  quantityKg: number;
}

interface CartDrawerProps {
  open: boolean;
  items: CartEntry[];
  customer: CustomerProfile | null;
  observacoes: string;
  submitting: boolean;
  error: string;
  onClose: () => void;
  onUpdateQty: (productId: string, nextQty: number) => void;
  onRemove: (productId: string) => void;
  onObservacoesChange: (val: string) => void;
  onSubmitOrder: () => void;
}

export function CartDrawer({
  open,
  items,
  customer,
  observacoes,
  submitting,
  error,
  onClose,
  onUpdateQty,
  onRemove,
  onObservacoesChange,
  onSubmitOrder,
}: CartDrawerProps) {
  if (!open) return null;

  const totalKg = items.reduce((sum, entry) => sum + entry.quantityKg, 0);
  const totalEstimado = items.reduce(
    (sum, entry) => sum + entry.product.price * entry.quantityKg,
    0
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Seu carrinho">
      <button
        type="button"
        aria-label="Fechar carrinho"
        onClick={onClose}
        className="fixed inset-0 bg-tc-forest-950/65 backdrop-blur-[2px]"
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-tc-line bg-tc-cream-50 shadow-2xl">
        <div className="flex items-center justify-between border-b border-tc-line px-6 py-5">
          <div>
            <h2 className="font-display text-xl font-bold text-tc-forest-900">Seu carrinho</h2>
            <p className="text-xs text-tc-muted tabular-nums">
              {totalKg} kg selecionado{totalKg === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar carrinho"
            className="rounded-md p-2 text-tc-muted transition-colors hover:bg-tc-cream-200 hover:text-tc-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <ShoppingBag className="h-10 w-10 text-tc-line" />
              <p className="mt-4 text-sm font-medium text-tc-ink">Seu carrinho está vazio</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-tc-muted">
                Escolha seus produtos de cacau no catálogo e defina a quantidade em quilos para montar seu pedido.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 rounded-md bg-tc-forest-800 px-5 py-2.5 text-xs font-semibold text-tc-cream-50 hover:bg-tc-forest-900"
              >
                Ver produtos
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((entry) => {
                const visual = getProductVisual(entry.product.imageKey);
                const subtotal = entry.product.price * entry.quantityKg;
                return (
                  <div
                    key={entry.product.id}
                    className="flex gap-3.5 border-b border-tc-line pb-4 last:border-b-0"
                  >
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md bg-tc-cream-200">
                      <img
                        src={visual.src}
                        alt={entry.product.name}
                        referrerPolicy="no-referrer"
                        className={`h-full w-full ${visual.imageClass}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-sm font-semibold text-tc-ink">
                          {entry.product.name}
                        </h3>
                        <button
                          type="button"
                          onClick={() => onRemove(entry.product.id)}
                          aria-label={`Remover ${entry.product.name}`}
                          className="shrink-0 p-1 text-tc-muted hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-xs text-tc-muted tabular-nums">
                        {formatBRL(entry.product.price)}/kg
                      </p>
                      <div className="mt-2.5 flex items-center justify-between gap-3">
                        <div className="inline-flex items-center rounded border border-tc-line bg-white">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.product.id, entry.quantityKg - 1)}
                            aria-label="Diminuir quantidade"
                            className="px-2 py-1.5 text-tc-ink hover:bg-tc-cream-100"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[44px] text-center text-xs font-semibold tabular-nums text-tc-ink">
                            {entry.quantityKg} kg
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(entry.product.id, entry.quantityKg + 1)}
                            aria-label="Aumentar quantidade"
                            className="px-2 py-1.5 text-tc-ink hover:bg-tc-cream-100"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-tc-forest-800">
                          {formatBRL(subtotal)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="pt-2">
                <label htmlFor="cart-obs" className="mb-1.5 block text-xs font-medium text-tc-ink">
                  Observações para nossa equipe (opcional)
                </label>
                <textarea
                  id="cart-obs"
                  rows={2}
                  maxLength={600}
                  value={observacoes}
                  onChange={(e) => onObservacoesChange(e.target.value)}
                  placeholder="Ex.: preferência de entrega, horário para contato..."
                  className="w-full rounded-md border border-tc-line bg-white px-3 py-2 text-sm text-tc-ink outline-none focus:border-tc-forest-800"
                />
              </div>
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-tc-line bg-tc-cream-100 px-6 py-5">
            <div className="mb-4 flex items-baseline justify-between">
              <span className="text-sm font-medium text-tc-muted">Total estimado</span>
              <span className="font-display text-2xl font-bold tabular-nums text-tc-forest-900">
                {formatBRL(totalEstimado)}
              </span>
            </div>

            {customer && (
              <p className="mb-3 text-xs text-tc-muted">
                Contato registrado: <strong className="text-tc-ink">{customer.nome}</strong> ·{' '}
                <span className="tabular-nums">{customer.celular}</span>
              </p>
            )}

            {error && (
              <div className="mb-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={onSubmitOrder}
              className="w-full rounded-md bg-tc-gold-400 px-5 py-3 text-sm font-semibold text-tc-forest-950 transition-colors hover:bg-tc-gold-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? 'Registrando pedido...'
                : customer
                  ? 'Confirmar e enviar pedido'
                  : 'Continuar para cadastro e enviar'}
            </button>

            <div className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-tc-muted">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-tc-gold-700" />
              <span>
                Nossa equipe entrará em contato com você pelo WhatsApp em até{' '}
                <strong className="text-tc-ink">48 horas</strong> com frete e forma de pagamento.
              </span>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
