'use client'
import { useState, useEffect } from 'react'
import MenuLateral from '../components/MenuLateral'
import JarvisRegistro from '../components/JarvisRegistro'
import AvisoEspera from '../components/mercadito/AvisoEspera'
import { FIJOS_COLABORADOR, GRUPOS_COLABORADOR } from '../../lib/menuColaborador'
import { useTema } from '../../lib/tema'

// Menú del admin, por prioridad (Lalo, 31 dic 2026): arriba lo que se usa casi
// diario, medido con los días con movimiento de un mes; lo demás, agrupado, en
// el panel de "Más". Ninguna sección se quitó y ninguna sale dos veces.
//
// `icono` es el nombre de un icono de lucide (ver ICONOS en MenuLateral) y
// `corto` el texto del botón cuando el nombre completo no cabe. El menú de
// colaboradores es aparte (lib/menuColaborador.js).

// Siempre a la vista. En el celular, los primeros cuatro van en la barra.
const fijos = [
  { label: 'Punto de venta', corto: 'Venta', icono: 'Store', href: '/admin/punto-venta' },
  { label: 'Anticipos',  icono: 'CreditCard', href: '/admin/anticipos' },
  { label: 'Caja',       icono: 'Wallet',     href: '/admin/caja' },
  { label: 'Pedidos',    icono: 'FileText',   href: '/admin/pedidos', badgeKey: 'pendientes' },
  { label: 'Catálogo',   icono: 'Tag',        href: '/admin/catalogo' },
  { label: 'Domicilios', icono: 'Truck',      href: '/admin/domicilios', badgeKey: 'domicilios' },
  { label: 'Empacado',   icono: 'Package',    href: '/admin/empacado' },
  { label: 'Chapo · Mis misiones', corto: 'Chapo', icono: 'PawPrint', href: '/admin/jarvis' },
]

const grupos = [
  {
    label: 'Encargos', tono: '#cfdcf0',
    items: [
      { label: 'Entregas', icono: 'Calendar', href: '/admin/entregas' },
      { label: 'Envíos foráneos', icono: 'Plane', href: '/admin/envios-foraneos' },
      { label: 'Cotizador', icono: 'Calculator', href: '/admin/cotizador' },
      { label: 'Paquetes Nogales', icono: 'PackageCheck', href: '/admin/paquetes-nogales' },
    ],
  },
  {
    label: 'Dinero', tono: '#f6dfa6',
    items: [
      { label: 'Estados de cuenta', icono: 'ClipboardList', href: '/admin/estados-cuenta' },
      { label: 'Cobranza', icono: 'Phone', href: '/admin/cobranza' },
      { label: 'Reportes', icono: 'ChartColumn', href: '/admin/reportes' },
      { label: 'Gastos', icono: 'Receipt', href: '/admin/gastos', badgeKey: 'gastos' },
    ],
  },
  {
    label: 'Tienda', tono: '#f5cdb9',
    items: [
      { label: 'Apartados', icono: 'Bookmark', href: '/admin/apartados' },
      { label: 'Inventario', icono: 'Archive', href: '/admin/inventario' },
      { label: 'Pantalla', icono: 'Tv', href: '/admin/pantalla' },
    ],
  },
  {
    label: 'MercadoLibre', tono: '#f3e98f',
    items: [
      { label: 'Por comprar', icono: 'ShoppingCart', href: '/admin/mercadolibre/por-comprar' },
      { label: 'Empacar MercadoLibre', icono: 'Package', href: '/admin/mercadolibre/empaque' },
      { label: 'Conexión y publicaciones', icono: 'Link2', href: '/admin/mercadolibre' },
      { label: 'Borradores de publicación', icono: 'FileText', href: '/admin/mercadolibre/borradores' },
      { label: 'Oportunidades', icono: 'Lightbulb', href: '/admin/mercadolibre/oportunidades' },
    ],
  },
  {
    label: 'Publicar', tono: '#f2c9d3',
    items: [
      { label: 'Marketplace', icono: 'Store', href: '/admin/marketplace' },
      { label: 'Reenvío WhatsApp', icono: 'Send', href: '/admin/reenvio-whatsapp' },
      { label: 'Tendencias', icono: 'TrendingUp', href: '/admin/tendencias' },
    ],
  },
  {
    label: 'Gente', tono: '#d5d0ee',
    items: [
      { label: 'Clientes', icono: 'Users', href: '/admin/clientes' },
      { label: 'Colaboradores', icono: 'Trophy', href: '/admin/colaboradores' },
      { label: 'Gestión equipo', icono: 'User', href: '/admin/colaboradores-admin' },
      // Sólo en el menú de admin: es el registro de quién tocó el dinero.
      { label: 'Bitácora', icono: 'ScrollText', href: '/admin/bitacora' },
    ],
  },
  {
    label: 'Mercadito', tono: '#cfe3cd',
    items: [
      { label: 'Pedidos del Mercadito', icono: 'ShoppingBasket', href: '/admin/mercadito', badgeKey: 'mercadito' },
      { label: 'Reportes del Mercadito', icono: 'ChartColumn', href: '/admin/mercadito/reportes' },
    ],
  },
]

export default function AdminLayout({ children }) {
  const [usuario, setUsuario] = useState(null)
  const { clase } = useTema()

  useEffect(() => {
    const datos = localStorage.getItem('cliente')
    if (datos) setUsuario(JSON.parse(datos))
  }, [])

  const esAdmin = usuario?.rol === 'admin'

  // De esta clase cuelgan los tokens de color que usan el menú y las 22
  // pantallas.
  return (
    <div className={clase} style={{ minHeight: '100vh' }}>
      <MenuLateral fijos={esAdmin ? fijos : FIJOS_COLABORADOR} grupos={esAdmin ? grupos : GRUPOS_COLABORADOR}>{esAdmin && <AvisoEspera />}{children}</MenuLateral>
      <JarvisRegistro />
    </div>
  )
}
