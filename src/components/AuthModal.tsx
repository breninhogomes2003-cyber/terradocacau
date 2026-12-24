import { useEffect, useState, type FormEvent } from 'react';
import { X, Clock, ShieldCheck } from 'lucide-react';
import {
  formatBRL,
  formatPhoneBR,
  normalizePhoneDigits,
  type CustomerProfile,
} from '../data/catalog';
import {
  ApiRequestError,
  apiAdminSetup,
  apiLoginCustomer,
  apiRegisterCustomer,
} from '../lib/api';

export interface PendingSelectionSummary {
  label: string;
  items: { name: string; quantityKg: number; subtotal: number }[];
  totalEstimado: number;
}

interface AuthModalProps {
  open: boolean;
  initialMode?: 'register' | 'login';
  pendingSelection?: PendingSelectionSummary | null;
  onClose: () => void;
  onAuthenticated: (token: string, customer: CustomerProfile) => void;
  onAdminAuthenticated: (token: string, username: string) => void;
}

export function AuthModal({
  open,
  initialMode = 'register',
  pendingSelection,
  onClose,
  onAuthenticated,
  onAdminAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'register' | 'login'>(initialMode);
  const [nome, setNome] = useState('');
  const [celular, setCelular] = useState('');
  const [email, setEmail] = useState('');
  const [cidade, setCidade] = useState('');
  const [estado, setEstado] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [senha, setSenha] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [adminSetupPending, setAdminSetupPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setError('');
    setAdminSetupPending(false);
  }, [open, initialMode]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'register') {
        const digits = normalizePhoneDigits(celular);
        if (digits.length < 10 || digits.length > 11) {
          setError('Informe um celular válido com DDD para que possamos chamar você no WhatsApp.');
          setSubmitting(false);
          return;
        }
        const res = await apiRegisterCustomer({
          nome,
          celular,
          email: email.trim() || undefined,
          senha,
          cidade: cidade.trim() || undefined,
          estado: estado.trim() || undefined,
          empresa: empresa.trim() || undefined,
        });
        onAuthenticated(res.token, res.customer);
      } else if (adminSetupPending) {
        const setupRes = await apiAdminSetup({
          username: identifier.trim(),
          password: senha,
        });
        setAdminSetupPending(false);
        onAdminAuthenticated(setupRes.token, setupRes.admin.username);
      } else {
        const res = await apiLoginCustomer({ identifier, senha });
        if (res.role === 'admin') {
          onAdminAuthenticated(res.token, res.admin.username);
        } else {
          onAuthenticated(res.token, res.customer);
        }
      }
    } catch (err) {
      if (err instanceof ApiRequestError && err.setupRequired) {
        setAdminSetupPending(true);
        setError(
          'Primeiro acesso administrativo detectado. Clique em "Ativar e entrar" para salvar esta senha como acesso do painel.'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao autenticar.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-tc-forest-950/75 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg border border-tc-line bg-tc-cream-50 p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela"
          className="absolute right-4 top-4 rounded-md p-2 text-tc-muted transition-colors hover:bg-tc-cream-200 hover:text-tc-ink focus-visible:outline-2 focus-visible:outline-tc-forest-800"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-5 pr-8">
          <p className="text-xs font-medium tracking-wide text-tc-gold-700">
            Terra do Cacau · Área do cliente
          </p>
          <h2
            id="auth-modal-title"
            className="mt-1 font-display text-2xl font-bold text-tc-forest-900"
          >
            {mode === 'register' ? 'Finalize seu cadastro' : 'Entrar na sua conta'}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-tc-muted">
            {pendingSelection
              ? 'Para registrar os itens escolhidos, informe seus dados. Nossa equipe entrará em contato pelo WhatsApp em até 48h.'
              : 'Entre com seu login e senha ou crie sua conta com celular para montar pedidos.'}
          </p>
        </div>

        {pendingSelection && pendingSelection.items.length > 0 && (
          <div className="mb-5 rounded-md border border-tc-line bg-tc-cream-100 p-3.5 text-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-tc-forest-800">
              <span>{pendingSelection.label}</span>
              <span className="tabular-nums">
                {pendingSelection.totalEstimado > 0
                  ? formatBRL(pendingSelection.totalEstimado)
                  : 'Sob cotação'}
              </span>
            </div>
            <ul className="mt-2 space-y-1 text-xs text-tc-muted">
              {pendingSelection.items.slice(0, 4).map((item, idx) => (
                <li key={`${item.name}-${idx}`} className="flex items-center justify-between gap-2">
                  <span className="truncate">{item.name}</span>
                  <span className="shrink-0 tabular-nums">{item.quantityKg} kg</span>
                </li>
              ))}
              {pendingSelection.items.length > 4 && (
                <li className="text-xs italic">
                  + {pendingSelection.items.length - 4} item(ns) no pedido
                </li>
              )}
            </ul>
          </div>
        )}

        {/* Mode Tabs */}
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-md bg-tc-cream-200 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
              setAdminSetupPending(false);
            }}
            className={`rounded px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-tc-forest-800 text-tc-cream-50'
                : 'text-tc-ink hover:text-tc-forest-900'
            }`}
          >
            Criar cadastro
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`rounded px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-tc-forest-800 text-tc-cream-50'
                : 'text-tc-ink hover:text-tc-forest-900'
            }`}
          >
            Já tenho conta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-tc-ink" htmlFor="reg-nome">
                  Nome completo *
                </label>
                <input
                  id="reg-nome"
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Maria Oliveira"
                  className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none transition-colors focus:border-tc-forest-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-tc-ink" htmlFor="reg-celular">
                  Celular com WhatsApp *
                </label>
                <input
                  id="reg-celular"
                  type="tel"
                  required
                  value={celular}
                  onChange={(e) => setCelular(formatPhoneBR(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm tabular-nums text-tc-ink outline-none transition-colors focus:border-tc-forest-800"
                />
                <p className="mt-1 text-xs text-tc-muted">
                  Usaremos este número para chamar você no WhatsApp em até 48h.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-tc-ink" htmlFor="reg-email">
                    E-mail (opcional)
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                    className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none transition-colors focus:border-tc-forest-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-tc-ink" htmlFor="reg-empresa">
                    Negócio / Empresa (opcional)
                  </label>
                  <input
                    id="reg-empresa"
                    type="text"
                    value={empresa}
                    onChange={(e) => setEmpresa(e.target.value)}
                    placeholder="Confeitaria, loja..."
                    className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none transition-colors focus:border-tc-forest-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-medium text-tc-ink" htmlFor="reg-cidade">
                    Cidade (opcional)
                  </label>
                  <input
                    id="reg-cidade"
                    type="text"
                    value={cidade}
                    onChange={(e) => setCidade(e.target.value)}
                    placeholder="Ex.: Salvador"
                    className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none transition-colors focus:border-tc-forest-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-tc-ink" htmlFor="reg-uf">
                    UF
                  </label>
                  <input
                    id="reg-uf"
                    type="text"
                    maxLength={2}
                    value={estado}
                    onChange={(e) => setEstado(e.target.value.toUpperCase().slice(0, 2))}
                    placeholder="BA"
                    className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm uppercase text-tc-ink outline-none transition-colors focus:border-tc-forest-800"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-tc-ink" htmlFor="reg-senha">
                  Crie uma senha *
                </label>
                <input
                  id="reg-senha"
                  type="password"
                  required
                  minLength={6}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none transition-colors focus:border-tc-forest-800"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-tc-ink" htmlFor="login-id">
                  Celular, e-mail ou usuário *
                </label>
                <input
                  id="login-id"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (adminSetupPending) setAdminSetupPending(false);
                  }}
                  placeholder="(11) 99999-9999, e-mail ou usuário"
                  className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none transition-colors focus:border-tc-forest-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-tc-ink" htmlFor="login-senha">
                  Senha *
                </label>
                <input
                  id="login-senha"
                  type="password"
                  required
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  placeholder="Digite sua senha"
                  className="w-full rounded-md border border-tc-line bg-white px-3.5 py-2.5 text-sm text-tc-ink outline-none transition-colors focus:border-tc-forest-800"
                />
              </div>
            </>
          )}

          {error && (
            <div className="rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-tc-forest-800 px-5 py-3 text-sm font-semibold text-tc-cream-50 transition-colors hover:bg-tc-forest-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? 'Processando...'
              : mode === 'register'
                ? pendingSelection
                  ? 'Cadastrar e enviar pedido'
                  : 'Concluir cadastro'
                : adminSetupPending
                  ? 'Ativar e entrar'
                  : pendingSelection
                    ? 'Entrar e enviar pedido'
                    : 'Entrar'}
          </button>

          <div className="flex items-start gap-2.5 pt-1 text-xs leading-relaxed text-tc-muted">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-tc-gold-700" />
            <span>
              Não há contato direto por WhatsApp nesta página. Após o envio, chamamos você em até{' '}
              <strong className="text-tc-ink">48 horas</strong> com valores finais, frete e prazo.
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-tc-muted">
            <ShieldCheck className="h-4 w-4 shrink-0 text-tc-forest-700" />
            <span>Seus dados e celular ficam restritos à nossa equipe de atendimento.</span>
          </div>
        </form>
      </div>
    </div>
  );
}
