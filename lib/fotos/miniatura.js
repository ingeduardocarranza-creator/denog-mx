// Las fotos del catálogo se guardan en su tamaño original (hasta 2.6 MB) y en
// las listas se ven de 50 a 300 px. Aquí se pide la versión chica, que hace
// Vercel. Solo para el bucket público: las fotos con firma cambian de dirección
// cada vez y se volverían a procesar sin parar.
//
// Quien la use debe regresar a la foto original si esta falla (onError): así,
// si Vercel no puede hacerla, la foto se sigue viendo.
const PUBLICAS = '/storage/v1/object/public/productos/'

// `ancho` tiene que ser uno de los que permite Next (256, 384, 640, 750…).
export const miniatura = (url, ancho = 256) => (
  typeof url === 'string' && url.startsWith('https://') && url.includes(PUBLICAS)
    ? `/_next/image?url=${encodeURIComponent(url)}&w=${ancho}&q=75`
    : url
)
