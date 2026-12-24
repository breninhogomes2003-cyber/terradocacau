import { CheckCircle2, Clock, X } from 'lucide-react';
import { formatBRL, type OrderRecord } from '../data/catalog';

interface OrderSuccessModalProps {
  order: OrderRecord | null;
  onClose: () => void;
  onOpenMyOrders: () => void;
}

export function OrderSuccessModal({ order, onClose, onOpenMyOrders }: OrderSuccessModalProps) {
  if (!order) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-tc-forest-950/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="success-title"
    >
      <div className="relative w-full max-w-lg rounded-lg border border-tc-line bg-tc-cream-50 p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar confirmação"
          className="absolute right-4 top-4 rounded-md p-2 text-tc-muted transition-colors hover:bg-tc-cream-200 hover:text-tc-ink"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3 text-tc-forest-800">
          <CheckCircle2 className="h-8 w-8 shrink-0" />
          <div>
            <p className="text-xs font-medium text-tc-gold-700 tabular-nums">
              Protocolo {order.id}
            </p>
            <h2 id="success-title" className="font-display text-2xl font-bold text-tc-forest-900">
              Pedido registrado
            </h2>
          </div>
        </div>

        <div className="mt-5 rounded-md border border-tc-gold-400/50 bg-tc-cream-100 p-4">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-tc-gold-700" />
            <div className="text-sm leading-relaxed text-tc-ink">
              <p className="font-semibold text-tc-forest-900">
                Entraremos em contato pelo WhatsApp em até 48 horas.
              </p>
              <p className="mt-1 text-xs text-tc-muted">
                Não é necessário nos chamar. Nossa equipe falará diretamente com{' '}
                <strong className="text-tc-ink tabular-nums">{order.customerPhone}</strong> para
                confirmar frete, prazo e forma de pagamento.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 space-y-2 border-t border-tc-line pt-4 text-sm">
          <div className="flex items-center justify-between text-xs text-tc-muted">
            <span>Cliente</span>
            <span className="font-medium text-tc-ink">{order.customerName}</span>
          </div>
          <div className="flex items-center justify-between text-xs text-tc-muted">
            <span>Modalidade</span>
            <span className="font-medium text-tc-ink">
              {order.tipo === 'atacado' ? 'Atacado e revenda' : 'Varejo'}
            </span>
          </div>

          <ul className="mt-3 divide-y divide-tc-line border-y border-tc-line py-1 text-xs">
            {order.items.map((item, idx) => (
              <li key={`${item.productId}-${idx}`} className="flex items-center justify-between gap-2 py-2">
                <span className="text-tc-ink">
                  {item.name} <span className="text-tc-muted tabular-nums">({item.quantityKg} kg)</span>
                </span>
                <span className="font-medium tabular-nums text-tc-forest-800">
                  {item.subtotal > 0 ? formatBRL(item.subtotal) : 'Sob cotação'}
                </span>
              </li>
            ))}
          </ul>

          <div className="flex items-baseline justify-between pt-2">
            <span className="text-xs font-medium text-tc-muted">Total estimado</span>
            <span className="font-display text-xl font-bold tabular-nums text-tc-forest-900">
              {order.totalEstimado > 0 ? formatBRL(order.totalEstimado) : 'Sob cotação'}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onOpenMyOrders}
            className="flex-1 rounded-md border border-tc-forest-800 px-4 py-2.5 text-sm font-semibold text-tc-forest-800 transition-colors hover:bg-tc-cream-200"
          >
            Ver meus pedidos
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-md bg-tc-forest-800 px-4 py-2.5 text-sm font-semibold text-tc-cream-50 transition-colors hover:bg-tc-forest-900"
          >
            Continuar navegando
          </button>
        </div>
      </div>
    </div>
  );
}
