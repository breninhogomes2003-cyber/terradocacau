import { X, LogOut, Clock } from 'lucide-react';
import {
  formatBRL,
  ORDER_STATUS_LABEL,
  type CustomerProfile,
  type OrderRecord,
} from '../data/catalog';

interface MyOrdersModalProps {
  open: boolean;
  customer: CustomerProfile | null;
  orders: OrderRecord[];
  loading: boolean;
  onClose: () => void;
  onLogout: () => void;
}

export function MyOrdersModal({
  open,
  customer,
  orders,
  loading,
  onClose,
  onLogout,
}: MyOrdersModalProps) {
  if (!open || !customer) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-tc-forest-950/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-orders-title"
    >
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-tc-line bg-tc-cream-50 p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar meus pedidos"
          className="absolute right-4 top-4 rounded-md p-2 text-tc-muted transition-colors hover:bg-tc-cream-200 hover:text-tc-ink"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-tc-line pb-5 pr-8">
          <div>
            <p className="text-xs font-medium text-tc-gold-700">Minha conta</p>
            <h2 id="my-orders-title" className="mt-1 font-display text-2xl font-bold text-tc-forest-900">
              {customer.nome}
            </h2>
            <p className="mt-1 text-xs text-tc-muted tabular-nums">
              {customer.celular}
              {customer.email ? ` · ${customer.email}` : ''}
              {customer.cidade ? ` · ${customer.cidade}${customer.estado ? `/${customer.estado}` : ''}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-md border border-tc-line px-3 py-2 text-xs font-medium text-tc-muted transition-colors hover:border-tc-forest-800 hover:text-tc-ink whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-md bg-tc-cream-100 p-3.5 text-xs leading-relaxed text-tc-muted">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-tc-gold-700" />
          <span>
            Nossa equipe entra em contato diretamente pelo WhatsApp cadastrado em até{' '}
            <strong className="text-tc-ink">48 horas</strong> após o envio de cada pedido.
          </span>
        </div>

        <div className="mt-5">
          <h3 className="text-xs font-semibold tracking-wide text-tc-muted">
            Pedidos enviados ({orders.length})
          </h3>

          {loading ? (
            <div className="mt-4 space-y-3">
              <div className="h-20 animate-pulse rounded-md bg-tc-cream-200" />
              <div className="h-20 animate-pulse rounded-md bg-tc-cream-200" />
            </div>
          ) : orders.length === 0 ? (
            <p className="mt-4 rounded-md border border-tc-line bg-white p-6 text-center text-sm text-tc-muted">
              Você ainda não enviou nenhum pedido. Escolha seus produtos no catálogo para começar.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-tc-line rounded-md border border-tc-line bg-white">
              {orders.map((order) => (
                <div key={order.id} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-tc-muted">
                      <span className="font-mono font-semibold text-tc-forest-900 tabular-nums">
                        {order.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{order.tipo === 'atacado' ? 'Atacado' : 'Varejo'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(order.createdAt).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                    <span className="font-semibold text-tc-gold-700">
                      {ORDER_STATUS_LABEL[order.status]}
                    </span>
                  </div>
                  <ul className="mt-2.5 space-y-1 text-xs text-tc-ink">
                    {order.items.map((item, idx) => (
                      <li key={`${item.productId}-${idx}`} className="flex items-center justify-between gap-2">
                        <span>
                          {item.name} · <span className="tabular-nums text-tc-muted">{item.quantityKg} kg</span>
                        </span>
                        <span className="tabular-nums font-medium">
                          {item.subtotal > 0 ? formatBRL(item.subtotal) : 'Sob cotação'}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2.5 flex items-center justify-between border-t border-tc-cream-200 pt-2 text-xs">
                    <span className="text-tc-muted">Total estimado</span>
                    <span className="font-semibold tabular-nums text-tc-forest-900">
                      {order.totalEstimado > 0 ? formatBRL(order.totalEstimado) : 'Sob cotação'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
