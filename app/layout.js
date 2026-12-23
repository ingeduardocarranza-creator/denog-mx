import localFont from "next/font/local";
import "./globals.css";
import FloatingSocialBar from "./components/FloatingSocialBar";

// Las letras viven en app/fuentes (subconjunto latin de Google Fonts, licencia
// OFL). Antes se bajaban de Google en cada publicación, y cuando Google no
// respondía Vercel no podía publicar el sitio.
const fredoka = localFont({
  variable: "--font-fredoka",
  src: "./fuentes/fredoka.woff2",
  weight: "400 700",
});

// Tipografía exclusiva de la sección Mercadito (catálogo/carrito/checkout
// del cliente), distinta del resto del sistema — ver handoff de diseño.
const baloo2 = localFont({
  variable: "--font-baloo2",
  src: "./fuentes/baloo2.woff2",
  weight: "500 800",
});

const poppins = localFont({
  variable: "--font-poppins",
  src: [
    { path: "./fuentes/poppins-400.woff2", weight: "400" },
    { path: "./fuentes/poppins-500.woff2", weight: "500" },
    { path: "./fuentes/poppins-600.woff2", weight: "600" },
    { path: "./fuentes/poppins-700.woff2", weight: "700" },
  ],
});

const plusJakarta = localFont({
  variable: "--font-plus-jakarta",
  src: "./fuentes/plus-jakarta.woff2",
  weight: "400 800",
});

const geistSans = localFont({
  variable: "--font-geist-sans",
  src: "./fuentes/geist.woff2",
  weight: "100 900",
});

const geistMono = localFont({
  variable: "--font-geist-mono",
  src: "./fuentes/geist-mono.woff2",
  weight: "100 900",
});

export const metadata = {
  title: 'Denog USA Compras',
  description: 'Sistema de gestión Denog',
  icons: {
    icon: [
      { url: '/icon.png', sizes: '256x256' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: '/apple-icon.png',
  },
  // iPhone: al guardarlo en la pantalla de inicio se abre a pantalla completa.
  appleWebApp: { capable: true, title: 'Denog', statusBarStyle: 'default' },
  other: {
    // Comprueba ante Meta que denog.mx es nuestro. Requisito para la
    // verificación del negocio, que a su vez es prerequisito de los permisos
    // de la API de WhatsApp. Meta lee esta etiqueta del HTML servido, así que
    // tiene que salir en el <head> del render del servidor — no la muevas a
    // un componente de cliente. Ver docs/TICKET_META.md.
    'facebook-domain-verification': 'blwyu8tnhwipg3rmz9fmv8959cedzv',
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',   // usa toda la pantalla del iPhone; el contenido respeta las zonas seguras
  themeColor: '#c1553a',
}

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${fredoka.variable} ${plusJakarta.variable} ${baloo2.variable} ${poppins.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <FloatingSocialBar />
      </body>
    </html>
  );
}
