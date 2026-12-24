export type ProductCategory = 'todos' | 'po' | 'nibs' | 'gord';

export interface RetailProduct {
  id: string;
  name: string;
  category: Exclude<ProductCategory, 'todos'>;
  categoryLabel: string;
  originalPrice: number;
  price: number;
  discountPercent: number;
  unit: string;
  imageKey: 'amendoa' | 'po_natural' | 'po_alcalino' | 'po_black' | 'po_red' | 'po_50' | 'po_70' | 'nibs' | 'nibs_torrado' | 'manteiga' | 'massa';
  description: string;
}

export interface WholesaleItem {
  id: string;
  name: string;
  minKg: number;
  pricePerKg: number;
  note?: string;
}

export interface OriginStep {
  number: string;
  title: string;
  description: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  quantityKg: number;
  unitPrice: number;
  subtotal: number;
  category: string;
}

export type OrderStatus = 'pendente' | 'em_atendimento' | 'confirmado' | 'finalizado';

export interface OrderRecord {
  id: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  tipo: 'varejo' | 'atacado';
  status: OrderStatus;
  totalEstimado: number;
  cidadeEstado: string;
  empresa: string;
  observacoes: string;
  adminNotes: string;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomerProfile {
  id: string;
  nome: string;
  celular: string;
  email: string;
  cidade: string;
  estado: string;
  empresa: string;
  createdAt: string;
}

export const RETAIL_PRODUCTS: RetailProduct[] = [
  {
    id: 'amendoa',
    name: 'Amêndoas de cacau',
    category: 'nibs',
    categoryLabel: 'Amêndoas e nibs',
    originalPrice: 22.9,
    price: 15.11,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'amendoa',
    description: 'Amêndoas fermentadas e secas ao sol, selecionadas manualmente direto da Bahia, Pará e Espírito Santo.',
  },
  {
    id: 'natural',
    name: 'Cacau em pó natural 100%',
    category: 'po',
    categoryLabel: 'Cacau em pó',
    originalPrice: 34.9,
    price: 23.21,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'po_natural',
    description: 'Sabor intenso e levemente ácido, ideal para receitas naturais, vitaminas e confeitaria artesanal.',
  },
  {
    id: 'alcalino',
    name: 'Cacau em pó alcalino 100%',
    category: 'po',
    categoryLabel: 'Cacau em pó',
    originalPrice: 34.9,
    price: 23.21,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'po_alcalino',
    description: 'Cor mais escura e sabor suave, dissolve com facilidade em bolos, caldas, brigadeiros e bebidas.',
  },
  {
    id: 'black',
    name: 'Cacau em pó black 100%',
    category: 'po',
    categoryLabel: 'Cacau em pó',
    originalPrice: 49.9,
    price: 33.19,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'po_black',
    description: 'Alta alcalinização com tom grafite profundo, perfeito para biscoitos escuros e sobremesas marcantes.',
  },
  {
    id: 'red',
    name: 'Cacau em pó red 100%',
    category: 'po',
    categoryLabel: 'Cacau em pó',
    originalPrice: 134.9,
    price: 89.81,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'po_red',
    description: 'Coloração avermelhada vibrante e perfil aromático sofisticado para alta confeitaria.',
  },
  {
    id: 'p50',
    name: 'Cacau em pó 50%',
    category: 'po',
    categoryLabel: 'Cacau em pó',
    originalPrice: 44.9,
    price: 29.93,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'po_50',
    description: 'Equilíbrio prático entre cacau puro e doçura para uso diário em cafés, bolos e recheios.',
  },
  {
    id: 'p70',
    name: 'Cacau em pó 70%',
    category: 'po',
    categoryLabel: 'Cacau em pó',
    originalPrice: 52.9,
    price: 35.27,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'po_70',
    description: 'Perfil meio amargo encorpado para quem busca rendimento profissional e presença de cacau.',
  },
  {
    id: 'nibs',
    name: 'Nibs de cacau',
    category: 'nibs',
    categoryLabel: 'Amêndoas e nibs',
    originalPrice: 104.9,
    price: 69.83,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'nibs',
    description: 'Fragmentos puros de amêndoas quebradas, crocantes e sem açúcar para granolas e chocolates.',
  },
  {
    id: 'nibstorrado',
    name: 'Nibs de cacau torrado',
    category: 'nibs',
    categoryLabel: 'Amêndoas e nibs',
    originalPrice: 112.9,
    price: 75.35,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'nibs_torrado',
    description: 'Torra precisa que realça notas de nozes e café, pronto para finalizar sobremesas e panificação.',
  },
  {
    id: 'manteiga',
    name: 'Manteiga de cacau',
    category: 'gord',
    categoryLabel: 'Manteiga e massa',
    originalPrice: 179.9,
    price: 119.93,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'manteiga',
    description: 'Gordura natural prensada a frio, essencial para brilho, fluidez e temperagem perfeita do chocolate.',
  },
  {
    id: 'massa',
    name: 'Massa de cacau 100%',
    category: 'gord',
    categoryLabel: 'Manteiga e massa',
    originalPrice: 289.9,
    price: 193.45,
    discountPercent: 34,
    unit: 'kg',
    imageKey: 'massa',
    description: 'Lícor puro de cacau moído fino, base nobre para produção de chocolates bean-to-bar e ganaches.',
  },
];

export const WHOLESALE_ITEMS: WholesaleItem[] = [
  {
    id: 'amendoa_atacado',
    name: 'Amêndoas de cacau secas a granel',
    minKg: 500,
    pricePerKg: 14.9,
    note: 'Valor pode variar conforme a região e a qualidade.',
  },
  {
    id: 'po_natural_atacado',
    name: 'Cacau em pó natural',
    minKg: 25,
    pricePerKg: 23.9,
  },
  {
    id: 'nibs_atacado',
    name: 'Nibs de cacau',
    minKg: 10,
    pricePerKg: 69.9,
  },
  {
    id: 'manteiga_atacado',
    name: 'Manteiga de cacau pura',
    minKg: 5,
    pricePerKg: 117.9,
  },
  {
    id: 'massa_atacado',
    name: 'Massa de cacau 100%',
    minKg: 5,
    pricePerKg: 189.9,
  },
];

export const ORIGIN_STEPS: OriginStep[] = [
  {
    number: '01',
    title: 'Colheita',
    description: 'Os frutos maduros são cortados do pé e abertos para retirar as amêndoas frescas.',
  },
  {
    number: '02',
    title: 'Fermentação',
    description: 'As amêndoas fermentam em cochos de madeira por alguns dias, etapa que desenvolve o aroma e o sabor do cacau.',
  },
  {
    number: '03',
    title: 'Secagem',
    description: 'Secam ao sol em barcaças até a umidade ideal para armazenar sem perder qualidade.',
  },
  {
    number: '04',
    title: 'Seleção',
    description: 'São separadas por tamanho e aspecto antes de virar pó, nibs, manteiga ou massa.',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Como faço o meu pedido?',
    answer:
      'Escolha os produtos desejados, ajuste as quantidades no carrinho e clique em Finalizar pedido. Você fará um cadastro rápido informando seu celular com WhatsApp. Após o envio, nossa equipe analisa seu pedido e entra em contato com você em até 48h.',
  },
  {
    question: 'Posso chamar vocês diretamente no WhatsApp?',
    answer:
      'O atendimento é feito exclusivamente pela nossa equipe após o registro do seu cadastro e escolha dos itens aqui no site. Assim já chegamos na conversa com o seu orçamento, frete e disponibilidade prontos em até 48h.',
  },
  {
    question: 'Como funciona o pagamento?',
    answer:
      'A forma de pagamento é combinada diretamente durante o nosso retorno pelo WhatsApp, depois que confirmamos todos os itens, quantidades e o frete do seu pedido.',
  },
  {
    question: 'Qual o prazo e o valor do frete?',
    answer:
      'Entregamos para todo o Brasil. O prazo e o valor do frete dependem da sua cidade e do peso total do pedido, e enviamos as opções na nossa mensagem de retorno em até 48h.',
  },
  {
    question: 'Existe quantidade mínima?',
    answer:
      'No varejo atendemos a partir de 1 kg por item. No atacado, cada produto possui uma quantidade mínima indicada na tabela de atacado e revenda.',
  },
  {
    question: 'Como guardar o cacau corretamente?',
    answer:
      'Mantenha em recipiente bem fechado, em local seco, fresco e protegido da luz solar. Assim o cacau em pó, os nibs, as amêndoas e a manteiga preservam o aroma por muito mais tempo.',
  },
];

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function formatPhoneBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pendente: 'Aguardando contato',
  em_atendimento: 'Em atendimento',
  confirmado: 'Confirmado',
  finalizado: 'Finalizado',
};
