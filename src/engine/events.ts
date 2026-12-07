import type { PendingEvent } from './types';

export interface EventDef {
  id: string;
  title: string;
  text: string;
  options: {
    id: string;
    label: string;
    hint: string;
  }[];
  /** Condición opcional: turno mínimo. */
  minTurn?: number;
}

/**
 * Eventos de reino. Las consecuencias se aplican en game.resolveEvent para
 * mantener el estado del juego serializable.
 */
export const EVENTS: EventDef[] = [
  {
    id: 'harvest',
    title: 'La cosecha de oro',
    text: 'Los campos de tu reino han madurado antes de tiempo. Los intendentes discuten cómo repartir la abundancia.',
    options: [
      { id: 'food', label: 'Llenar los graneros', hint: '+30 de trigo' },
      { id: 'gold', label: 'Vender el excedente', hint: '+22 de oro' },
      { id: 'wood', label: 'Reforzar empalizadas', hint: '+16 de madera' },
    ],
  },
  {
    id: 'merchant',
    title: 'El mercader de caballos',
    text: 'Un mercader del sur ofrece dos jinetes entrenados. Su precio es alto, pero la guerra no espera.',
    options: [
      { id: 'buy', label: 'Pagar 40 de oro', hint: '+2 jinetes en la capital' },
      { id: 'decline', label: 'Rechazar la oferta', hint: '+8 de trigo por el trueque' },
    ],
  },
  {
    id: 'plague',
    title: 'Fiebre en los cuarteles',
    text: 'Una fiebre se extiende por los campamentos. El sanador real pide recursos para contenerla.',
    options: [
      { id: 'pay', label: 'Pagar 28 de oro', hint: 'La enfermedad se contiene sin bajas' },
      { id: 'food', label: 'Consumir 18 de trigo', hint: 'Pierdes trigo, no tropas' },
      { id: 'ignore', label: 'Confiar en la suerte', hint: 'Una compañía enferma y deserta' },
    ],
  },
  {
    id: 'spy',
    title: 'El espía de la corte',
    text: 'Un espía ofrece información sobre los reinos rivales. Su lealtad es dudosa; su precio, también.',
    options: [
      { id: 'steal', label: 'Pagar 20 de oro', hint: 'Roba 35 de oro al reino más rico' },
      { id: 'rangers', label: 'Reclutar a sus exploradores', hint: '+10 de madera y +6 de trigo' },
      { id: 'ignore', label: 'Expulsarlo', hint: '+6 de oro y reputación intacta' },
    ],
  },
  {
    id: 'winter',
    title: 'El invierno largo',
    text: 'El frío llega antes de lo previsto. Hay que decidir qué sacrificar para que el reino sobreviva.',
    options: [
      { id: 'food', label: 'Racionar el trigo', hint: '−14 de trigo' },
      { id: 'gold', label: 'Comprar leña', hint: '−24 de oro' },
      { id: 'army', label: 'Disolver una compañía', hint: '−1 compañía del ejército más débil' },
    ],
  },
  {
    id: 'oath',
    title: 'El juramento del noble',
    text: 'Un noble menor ofrece su lanza y la de sus hombres. Solo pide oro para equiparlos.',
    options: [
      { id: 'accept', label: 'Aceptar por 32 de oro', hint: '+2 lanceros en la capital' },
      { id: 'decline', label: 'Agradecer y rechazar', hint: '+7 de trigo de su diezmo' },
    ],
  },
  {
    id: 'bandits',
    title: 'Bandidos en el camino',
    text: 'Una partida de bandidos corta la ruta comercial. La guardia puede dispersarlos, pero no gratis.',
    options: [
      { id: 'pay', label: 'Pagar 18 de oro', hint: 'El comercio sigue fluyendo' },
      { id: 'fight', label: 'Enviar a la guardia', hint: 'Pierdes 1 compañía, ganas 12 de oro' },
      { id: 'ignore', label: 'Cambiar de ruta', hint: '−12 de oro' },
    ],
  },
  {
    id: 'crown',
    title: 'La Corona de Hierro',
    text: 'Los heraldos hablan de la Corona de Hierro, el castillo central. Quien la controle dictará el ritmo de la guerra.',
    options: [
      { id: 'emissaries', label: 'Enviar emisarios', hint: '−18 de oro, +16 de trigo, +10 de madera' },
      { id: 'challenge', label: 'Proclamar la guerra', hint: '−10 de oro, +1 lancero y +1 arquero en la capital' },
      { id: 'wait', label: 'Esperar y observar', hint: '+8 de oro' },
    ],
  },
  {
    id: 'deserters',
    title: 'Desertores del frente',
    text: 'Un grupo de soldados rivales, cansados de la guerra, ofrece sus espadas a cambio de comida.',
    options: [
      { id: 'hire', label: 'Darles 14 de trigo', hint: '+1 lancero y +1 arquero en la capital' },
      { id: 'turn', label: 'Entregarlos por recompensa', hint: '+20 de oro' },
    ],
  },
  {
    id: 'stone',
    title: 'La cantera olvidada',
    text: 'Tus exploradores encuentran una cantera abandonada. La piedra podría reforzar tus murallas.',
    options: [
      { id: 'fortify', label: 'Reforzar la capital', hint: '+1 nivel de murallas en la capital' },
      { id: 'sell', label: 'Vender la piedra', hint: '+24 de oro' },
      { id: 'stock', label: 'Almacenar materiales', hint: '+18 de madera' },
    ],
  },
];

export function eventById(id: string): EventDef | undefined {
  return EVENTS.find((e) => e.id === id);
}

export function eventView(def: EventDef): PendingEvent {
  return {
    id: def.id,
    title: def.title,
    text: def.text,
    options: def.options.map((o) => ({ ...o })),
  };
}
