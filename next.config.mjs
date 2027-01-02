/** @type {import('next').NextConfig} */
const nextConfig = {
  // @napi-rs/canvas trae un binario nativo (.node). Turbopack no lo puede meter
  // dentro del paquete: hay que dejarlo fuera para que la funcion lo cargue en
  // tiempo de ejecucion. Sin esto el build truena con "non-ecmascript placeable
  // asset". Va junto con el render de estados de cuenta en servidor.
  serverExternalPackages: ['@napi-rs/canvas'],

  // El render del estado de cuenta en el servidor lee las fuentes y el logo del
  // disco. Sin esto, Vercel no los sube con la funcion y la imagen sale sin
  // texto (o revienta al no encontrar el archivo).
  outputFileTracingIncludes: {
    '/api/estados-cuenta/**': [
      './lib/estadosCuenta/fuentes/**',
      './public/logo-estado-cuenta.png',
    ],
    // El ticket usa el mismo motor y por lo tanto las mismas fuentes y el mismo
    // logo. Sin esta línea la imagen del ticket saldría sin texto: Vercel no
    // sube archivos que no ve referenciados desde la ruta.
    '/api/tickets/**': [
      './lib/estadosCuenta/fuentes/**',
      './public/logo-estado-cuenta.png',
    ],
    // El ticket de domicilio ahora lo dibuja y manda el servidor al cerrar la
    // entrega (transacciones y domicilios/actualizar), y se reenvía desde
    // whatsapp/enviar-ticket*: necesitan las mismas fuentes y el logo.
    '/api/transacciones': [
      './lib/estadosCuenta/fuentes/**',
      './public/logo-estado-cuenta.png',
    ],
    '/api/domicilios/actualizar': [
      './lib/estadosCuenta/fuentes/**',
      './public/logo-estado-cuenta.png',
    ],
    '/api/whatsapp/enviar-ticket': [
      './lib/estadosCuenta/fuentes/**',
      './public/logo-estado-cuenta.png',
    ],
    '/api/whatsapp/enviar-ticket-entrega': [
      './lib/estadosCuenta/fuentes/**',
      './public/logo-estado-cuenta.png',
    ],
    // Imagen del aviso "tu domicilio quedó agendado": mismas fuentes, más
    // Chapo en la moto y el logo de Denog.
    '/api/whatsapp/enviar-domicilio-agendado': [
      './lib/estadosCuenta/fuentes/**',
      './public/assets/aviso1-cerca-moto.jpg',
      './public/assets/wordmark-v2.png',
    ],
  },
  // Las fotos del catálogo se sirven chicas en las listas (lib/fotos/miniatura.js).
  // Nunca cambian: una foto nueva estrena nombre, así que se guardan 31 días.
  images: {
    remotePatterns: [new URL('https://sepcucddwbxqmppuqqha.supabase.co/storage/v1/object/public/productos/**')],
    minimumCacheTTL: 2678400,
  },

  // Las pantallas son fijas y piden sus datos aparte: la pantalla guardada sirve
  // media hora y cambiar de sección no espera al internet.
  experimental: { staleTimes: { static: 1800 } },

  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // connect.facebook.net: SDK del diálogo de Embedded Signup en
              // /admin/conectar-whatsapp (B7) — coexistencia de WhatsApp.
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://connect.facebook.net",
              "style-src 'self' 'unsafe-inline'",
              // tile.openstreetmap.org: mapa para confirmar el punto exacto del domicilio.
              // tiles.openfreemap.org: mapa del seguimiento del repartidor.
              "img-src 'self' data: blob: https://*.supabase.co https://*.mlstatic.com https://tile.openstreetmap.org https://tiles.openfreemap.org",
              // Videos cortos de los productos (pantalla de la tienda y catálogo).
              "media-src 'self' blob: https://*.supabase.co",
              "connect-src 'self' https://tiles.openfreemap.org https://*.supabase.co wss://*.supabase.co https://graph.facebook.com https://*.facebook.com",
              // www.youtube.com: la playlist que corre abajo en la pantalla de la tienda.
              "frame-src https://www.facebook.com https://web.facebook.com https://staticxx.facebook.com https://www.youtube.com",
              "font-src 'self'",
              "frame-ancestors 'none'",
            ].join('; '),
          },
        ],
      },
    ]
  },
};

export default nextConfig;
