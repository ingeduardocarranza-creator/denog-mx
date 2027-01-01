// Menú reducido para colaboradores/vendedores: sólo lo que necesitan para
// operar. Compartido por app/admin/layout.js (cuando el usuario no es admin) y
// los layouts de /pos — una sola fuente de verdad.
//
// Una cosa que estuvo aquí y ya no:
// · WHATSAPP → Pendientes. No funciona para el colaborador; sólo le mostraba
//   un contador de 99+ que no podía atender.
//
// Domicilios es el único lugar donde se gestionan: el punto de venta tenía
// además su pestaña y Lalo la quitó por repetida (30 dic 2026). El POS lo usa
// una persona a la vez; aquí los puede atender cualquiera.

// Siempre a la vista. En el celular, los primeros cuatro van en la barra.
export const FIJOS_COLABORADOR = [
  { label: 'Punto de venta',   corto: 'Venta', icono: 'Store',    href: '/pos/punto-venta' },
  { label: 'Catálogo',         icono: 'Tag',      href: '/pos/catalogo' },
  { label: 'Domicilios',       icono: 'Truck',    href: '/admin/domicilios', badgeKey: 'domicilios' },
  { label: 'Apartados',        icono: 'Bookmark', href: '/admin/apartados' },
  { label: 'Chapo · Mi turno', corto: 'Chapo', icono: 'PawPrint', href: '/admin/jarvis' },
]

export const GRUPOS_COLABORADOR = [
  {
    label: 'Lo demás', tono: '#cfdcf0',
    items: [
      { label: 'Inventario',            icono: 'Archive',        href: '/admin/inventario' },
      { label: 'Empacar MercadoLibre',  icono: 'Package',        href: '/admin/mercadolibre/empaque' },
      { label: 'Pedidos del Mercadito', icono: 'ShoppingBasket', href: '/admin/mercadito', badgeKey: 'mercadito' },
      { label: 'Pantalla de la tienda', icono: 'Tv',             href: '/admin/pantalla-tienda' },
    ],
  },
]
