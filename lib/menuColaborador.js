// Menú lateral reducido para colaboradores/vendedores: sólo lo que necesitan
// para operar. Compartido por app/admin/layout.js (cuando el usuario no es
// admin) y app/pos/punto-venta/layout.js (para que el menú esté integrado ahí
// mismo, sin necesidad de un botón aparte) — una sola fuente de verdad.
//
// Una cosa que estuvo aquí y ya no:
// · WHATSAPP → Pendientes. No funciona para el colaborador; sólo le mostraba
//   un contador de 99+ que no podía atender.
//
// OPERACIONES → Domicilios es el único lugar donde se gestionan: el punto de
// venta tenía además su pestaña y Lalo la quitó por repetida (30 dic 2026). El
// POS lo usa una persona a la vez; aquí los puede atender cualquiera.
export const GRUPOS_COLABORADOR = [
  {
    label: 'OPERACIONES',
    items: [
      { label: 'Chapo · Mi turno', icon: '🐶', href: '/admin/jarvis' },
      { label: 'Punto de venta', icon: '🏪', href: '/pos/punto-venta' },
      { label: 'Apartados',      icon: '🛍️', href: '/admin/apartados' },
      { label: 'Domicilios',     icon: '🚚', href: '/admin/domicilios', badgeKey: 'domicilios' },
      { label: 'Catálogo',       icon: '🏷️', href: '/pos/catalogo' },
      { label: 'Inventario',    icon: '🗃️', href: '/admin/inventario' },
      { label: 'Pantalla de la tienda', icon: '📺', href: '/admin/pantalla-tienda' },
    ],
  },
  {
    label: 'MERCADOLIBRE',
    items: [
      { label: 'Empacar MercadoLibre', icon: '📦', href: '/admin/mercadolibre/empaque' },
    ],
  },
  {
    label: 'MERCADITO',
    items: [
      { label: 'Pedidos', icon: '🛍️', href: '/admin/mercadito', badgeKey: 'mercadito' },
    ],
  },
]
