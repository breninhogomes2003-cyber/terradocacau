import type { RetailProduct } from '../data/catalog';

export const MEDIA = {
  hero: '/src/assets/images/hero_cacau_origem_1798083006631.jpg',
  amendoas: '/src/assets/images/product_amendoas_1798083006976.jpg',
  cacauPo: '/src/assets/images/product_cacau_po_1798083006213.jpg',
  nibs: '/src/assets/images/product_nibs_1798083006936.jpg',
  manteigaMassa: '/src/assets/images/product_manteiga_massa_1798083007054.jpg',
  colheita: '/src/assets/images/gallery_colheita_1798083006784.jpg',
} as const;

export interface ProductVisual {
  src: string;
  imageClass: string;
  tintClass?: string;
}

export function getProductVisual(imageKey: RetailProduct['imageKey']): ProductVisual {
  switch (imageKey) {
    case 'amendoa':
      return {
        src: MEDIA.amendoas,
        imageClass: 'object-cover object-center',
      };
    case 'po_natural':
      return {
        src: MEDIA.cacauPo,
        imageClass: 'object-cover object-center brightness-[1.06] saturate-[1.08]',
      };
    case 'po_alcalino':
      return {
        src: MEDIA.cacauPo,
        imageClass: 'object-cover object-center brightness-[0.88] contrast-[1.1]',
      };
    case 'po_black':
      return {
        src: MEDIA.cacauPo,
        imageClass: 'object-cover object-center grayscale-[0.65] brightness-[0.58] contrast-[1.28]',
      };
    case 'po_red':
      return {
        src: MEDIA.cacauPo,
        imageClass: 'object-cover object-center sepia-[0.38] hue-rotate-[-22deg] saturate-[1.7] brightness-[0.88]',
      };
    case 'po_50':
      return {
        src: MEDIA.cacauPo,
        imageClass: 'object-cover object-center brightness-[1.16] saturate-[0.85] contrast-[0.94]',
      };
    case 'po_70':
      return {
        src: MEDIA.cacauPo,
        imageClass: 'object-cover object-center brightness-[0.96] contrast-[1.06]',
      };
    case 'nibs':
      return {
        src: MEDIA.nibs,
        imageClass: 'object-cover object-center brightness-[1.04]',
      };
    case 'nibs_torrado':
      return {
        src: MEDIA.nibs,
        imageClass: 'object-cover object-center brightness-[0.8] contrast-[1.18] saturate-[1.15]',
      };
    case 'manteiga':
      return {
        src: MEDIA.manteigaMassa,
        imageClass: 'object-cover object-[22%_50%] scale-115',
      };
    case 'massa':
      return {
        src: MEDIA.manteigaMassa,
        imageClass: 'object-cover object-[82%_50%] scale-115',
      };
  }
}

export interface GalleryStory {
  id: string;
  kicker: string;
  title: string;
  description: string;
  ctaLabel: string;
  image: string;
  alt: string;
  imageClass: string;
  suggestedProductId: string;
}

export const GALLERY_STORIES: GalleryStory[] = [
  {
    id: 'lavoura',
    kicker: 'Na lavoura',
    title: 'Frutos maduros, colhidos no ponto',
    description:
      'Amarelos, vermelhos e cheios de vida. O cacau que chega até você começa assim, entre as árvores, nas mãos de quem conhece cada fruto. É a origem que aparece no sabor da sua receita e no brilho do seu chocolate.',
    ctaLabel: 'Quero comprar direto da origem',
    image: MEDIA.colheita,
    alt: 'Frutos de cacau maduros amarelos e vermelhos no tronco do cacaueiro',
    imageClass: 'object-cover object-center',
    suggestedProductId: 'amendoa',
  },
  {
    id: 'secagem',
    kicker: 'Secagem ao sol',
    title: 'Sol, tempo e cuidado até o ponto certo',
    description:
      'Sob cobertura e com o sol da região, as amêndoas secam devagar e são viradas com cuidado. O resultado é um cacau com aroma intenso, pronto para guardar e para render muito na sua produção.',
    ctaLabel: 'Quero amêndoas de cacau',
    image: MEDIA.hero,
    alt: 'Trabalhadores virando amêndoas de cacau secando ao sol nas barcaças',
    imageClass: 'object-cover object-[35%_45%]',
    suggestedProductId: 'amendoa',
  },
  {
    id: 'selecao',
    kicker: 'Seleção',
    title: 'Escolhido à mão, amêndoa por amêndoa',
    description:
      'Um olhar atento separa o que é bom do que não é. Amêndoas secas, selecionadas e pesadas, prontas para virar chocolate, nibs, cacau em pó ou manteiga. Qualidade que o seu cliente percebe na primeira prova.',
    ctaLabel: 'Pedir amêndoas selecionadas',
    image: MEDIA.amendoas,
    alt: 'Amêndoas de cacau secas e selecionadas em colher de juta',
    imageClass: 'object-cover object-center',
    suggestedProductId: 'amendoa',
  },
  {
    id: 'beneficiamento',
    kicker: 'Beneficiamento',
    title: 'Da amêndoa ao produto, com capricho',
    description:
      'Máquinas e mãos cuidadosas transformam a amêndoa seca no cacau que o seu negócio precisa: pó, nibs, manteiga e massa. Cada pedido recebe o cuidado que o seu produto final merece.',
    ctaLabel: 'Pedir meu cacau',
    image: MEDIA.cacauPo,
    alt: 'Cacau em pó puro em tigela artesanal de cerâmica',
    imageClass: 'object-cover object-center',
    suggestedProductId: 'natural',
  },
  {
    id: 'chocolateiros',
    kicker: 'Para quem faz chocolate',
    title: 'Matéria-prima boa faz chocolate de verdade',
    description:
      'Quem trabalha com chocolate sabe: tudo começa pela matéria-prima. Nibs, massa e manteiga de cacau de boa origem fazem diferença no aroma, no brilho e no sabor de cada receita que sai da sua cozinha.',
    ctaLabel: 'Quero nibs e massa de cacau',
    image: MEDIA.manteigaMassa,
    alt: 'Manteiga de cacau dourada ao lado de blocos de massa de cacau 100%',
    imageClass: 'object-cover object-center',
    suggestedProductId: 'massa',
  },
  {
    id: 'recebimento',
    kicker: 'Recebimento e carga',
    title: 'Cada saca conferida antes de seguir viagem',
    description:
      'Da caçamba cheia de amêndoas ao caminhão carregado, o ritmo é de quem trabalha com volume e organização. É assim que cada pedido sai certo, do quilo avulso à carga grande.',
    ctaLabel: 'Fazer meu pedido',
    image: MEDIA.amendoas,
    alt: 'Conferência de amêndoas de cacau secas selecionadas',
    imageClass: 'object-cover object-[70%_50%] scale-115 brightness-95',
    suggestedProductId: 'amendoa',
  },
  {
    id: 'estoque',
    kicker: 'Estoque',
    title: 'Pronto para sair, no volume que você precisa',
    description:
      'Sacas empilhadas, pedido conferido e caminhão carregando. Do pedido de poucos quilos à carga grande, a gente atende você em todo o Brasil, com a tranquilidade de comprar de quem tem cacau.',
    ctaLabel: 'Pedir cotação de atacado',
    image: MEDIA.nibs,
    alt: 'Nibs de cacau torrados selecionados para expedição',
    imageClass: 'object-cover object-center',
    suggestedProductId: 'nibs',
  },
  {
    id: 'expedicao',
    kicker: 'Expedição',
    title: 'Pedido separado, carga pronta, estrada à frente',
    description:
      'Sacas organizadas, carga conferida e caminhão saindo. Seja um pedido pequeno ou uma carga grande, o seu cacau chega a todo o Brasil. Peça agora e receba o frete e o prazo para o seu endereço.',
    ctaLabel: 'Ver frete para minha cidade',
    image: MEDIA.hero,
    alt: 'Equipe preparando amêndoas de cacau para expedição',
    imageClass: 'object-cover object-[75%_40%] brightness-90',
    suggestedProductId: 'natural',
  },
  {
    id: 'volumes',
    kicker: 'Grandes volumes',
    title: 'Preparado para o tamanho do seu negócio',
    description:
      'Paletes protegidos, contêineres carregados e logística de quem pensa grande. Se você revende ou fabrica, fale com a gente e negocie direto com o produtor, com preço de origem e condições especiais para maior volume.',
    ctaLabel: 'Negociar atacado',
    image: MEDIA.manteigaMassa,
    alt: 'Blocos de manteiga e massa de cacau preparados para grandes volumes',
    imageClass: 'object-cover object-[82%_50%] scale-115',
    suggestedProductId: 'massa',
  },
  {
    id: 'origem',
    kicker: 'Direto da origem',
    title: 'Tudo isso começa em uma árvore de cacau',
    description:
      'Fruto, amêndoa, nibs e chocolate: toda a linha da Terra do Cacau nasce da mesma origem e do mesmo cuidado. Escolha o seu produto e aproveite 34% de desconto em relação ao valor original do mercado.',
    ctaLabel: 'Quero a lista de preços',
    image: MEDIA.colheita,
    alt: 'Frutos maduros de cacau direto do cacaueiro na lavoura',
    imageClass: 'object-cover object-[50%_65%] scale-110 brightness-105',
    suggestedProductId: 'alcalino',
  },
];
