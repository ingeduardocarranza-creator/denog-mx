// Permite guardar el sitio en la pantalla de inicio del iPhone ("Compartir" >
// "Añadir a pantalla de inicio") y abrirlo a pantalla completa, como app.
export default function manifest() {
  return {
    name: 'Denog USA Compras',
    short_name: 'Denog',
    description: 'Sistema de gestión Denog',
    start_url: '/admin',
    display: 'standalone',
    background_color: '#f5ecdf',
    theme_color: '#c1553a',
    icons: [
      { src: '/icon.png', sizes: '256x256', type: 'image/png' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  }
}
