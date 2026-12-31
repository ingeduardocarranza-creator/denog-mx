// Costo, impuesto y precio sugerido de un artículo del Catálogo.

export const IMPUESTOS = [
  { pct: 8.6, nombre: 'Arizona 8.6%' },
  { pct: 7.75, nombre: 'California 7.75%' },
  { pct: 0, nombre: 'Sin impuesto' },
];

const centavos = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Lo que cuesta en pesos algo que se pagó en dólares.
export const costoDeUsd = (usd, pct, tc) => centavos((Number(usd) || 0) * (1 + (Number(pct) || 0) / 100) * (Number(tc) || 0));

// Con qué impuesto y tipo de cambio se calculó el costo guardado. A los
// artículos viejos les falta el tipo de cambio: se deduce del costo que tienen.
export function cotizacionDe(p, tcActual) {
  const usd = Number(p?.costo_usd) || 0;
  const pct = p?.costo_impuesto_pct != null ? Number(p.costo_impuesto_pct) : 8.6;
  let tc = p?.costo_tipo_cambio != null ? Number(p.costo_tipo_cambio) : null;
  if (tc == null && usd > 0 && Number(p?.costo) > 0) tc = centavos(Number(p.costo) / (usd * (1 + pct / 100)));
  return { usd: p?.costo_usd != null ? String(p.costo_usd) : '', pct, tc: String(tc || tcActual) };
}

// El tipo de cambio del artículo más reciente que lo trae.
export function tipoCambioReciente(productos) {
  let mejor = null;
  for (const p of productos || []) if (Number(p.costo_tipo_cambio) > 0 && (!mejor || p.id > mejor.id)) mejor = p;
  return mejor ? Number(mejor.costo_tipo_cambio) : 18.5;
}

// La comida y la bebida casi nunca pagan impuesto en Arizona.
export const impuestoDeCategoria = (c) => (/snack|dulce|bebida|caf[eé]|comida/i.test(c || '') ? 0 : 8.6);

const mediana = (l) => { const o = [...l].sort((a, b) => a - b); return o[Math.floor(o.length / 2)]; };

// Por cuánto multiplica Lalo su costo en cada categoría (la mitad de sus
// artículos va arriba y la mitad abajo). Con pocos artículos se usa el general.
export function multiplicadores(productos) {
  const todos = [];
  const porCat = {};
  for (const p of productos || []) {
    const c = Number(p.costo), v = Number(p.precio_venta);
    if (p.pendiente_aprobacion || !(c > 0) || !(v > c)) continue;
    todos.push(v / c);
    (porCat[p.categoria] ||= []).push(v / c);
  }
  const general = todos.length >= 5 ? mediana(todos) : 1.8;
  return (categoria) => (porCat[categoria]?.length >= 5 ? mediana(porCat[categoria]) : general);
}

// Precio cerrado a 5 pesos hacia arriba.
export const precioSugerido = (costo, multiplicador) => (Number(costo) > 0 ? Math.ceil((costo * multiplicador) / 5 - 1e-9) * 5 : 0);

export const pesos = (n) => {
  const v = Number(n) || 0;
  const conCentavos = Math.abs(v % 1) > 0.004;
  return `${v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('es-MX', { minimumFractionDigits: conCentavos ? 2 : 0, maximumFractionDigits: 2 })}`;
};
export const redondo = (n) => pesos(Math.round(Number(n) || 0));
export const piezas = (n) => `${n} ${Number(n) === 1 ? 'pieza' : 'piezas'}`;
export const codigoNuevo = () => `GEN-${Date.now().toString().slice(-8)}`;

// El mismo código puede venir de 12 dígitos (UPC) o de 13 con un cero (EAN).
export const mismoCodigo = (a, b) => {
  const n = (x) => { const t = String(x || '').trim().toLowerCase(); return /^\d+$/.test(t) ? t.replace(/^0+/, '') : t; };
  return n(a) !== '' && n(a) === n(b);
};
