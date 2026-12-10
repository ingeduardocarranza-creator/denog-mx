// Tipos de bolsa de Empacado (chico / mediano / grande). Los usa la
// preparación de domicilios.
export const TIPO_EMPAQUE = {
  chico:   { label: 'Chico',   sub: 'Bolsa blanca o cartón', icon: '🥡', color: '#2563eb', fondo: 'rgba(37,99,235,0.12)' },
  mediano: { label: 'Mediano', sub: 'Bolsa blanca',          icon: '🛍️', color: '#d97706', fondo: 'rgba(245,158,11,0.16)' },
  grande:  { label: 'Grande',  sub: 'Bolsa TJ Maxx',         icon: '🛒', color: '#ea580c', fondo: 'rgba(249,115,22,0.16)' },
}

// El tipo se guarda en cada pedido; en Empacado se le pone a todos los de la
// bolsa, así que basta con el primero que lo traiga.
export const bolsaDe = (items) => TIPO_EMPAQUE[(items || []).find(i => i.tipo_empaque)?.tipo_empaque] || null
