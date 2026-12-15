// Chapo dentro del círculo naranja, hecho con el dibujo original de la mascota
// (los mismos cuadros de su animación de la portada) más audífonos y un teclado.
// Dos estados, que cambia la clase del contenedor (ver ChapoOrbe.jsx):
//   escuchando: patitas quietas sobre el teclado, cabeza ladeada, ondas de sonido.
//   tecleando: teclea y mueve la boca, como cuando te contesta.
// uid evita choques de ids cuando hay más de un Chapo en la misma pantalla.
export default function chapoSvg(uid = 'c', imgs = {}) {
  const id = (n) => `${n}-${uid}`
  const NEUTRAL = imgs.neutral || '/assets/chapo/chapo-neutral.webp'
  const HABLA = imgs.habla || '/assets/chapo/chapo-habla.webp'
  const L = '#3a5078' // contorno, igual que el dibujo
  const PIEL = '#d6bca9'

  // teclado de aluminio en perspectiva
  const ky0 = 151, ky1 = 202, kxl0 = 38, kxr0 = 162, kxl1 = 2, kxr1 = 198
  const xl = (y) => kxl0 + (kxl1 - kxl0) * (y - ky0) / (ky1 - ky0)
  const xr = (y) => kxr0 + (kxr1 - kxr0) * (y - ky0) / (ky1 - ky0)
  const filas = [{ y: 155, h: 6, n: 13 }, { y: 163, h: 7, n: 13 }, { y: 172, h: 7, n: 12 }, { y: 181, h: 7, n: 11 }]
  const teclas = []
  const tecla = {}
  const poli = (a, b, x1a, x2a, x1b, x2b) => `${x1a.toFixed(1)},${a} ${x2a.toFixed(1)},${a} ${x2b.toFixed(1)},${b} ${x1b.toFixed(1)},${b}`
  filas.forEach((f, r) => {
    const a = f.y, b = f.y + f.h, m = 6, g = 1.6
    const la = xl(a) + m, ra = xr(a) - m, lb = xl(b) + m, rb = xr(b) - m
    const wa = (ra - la - g * (f.n - 1)) / f.n, wb = (rb - lb - g * (f.n - 1)) / f.n
    for (let i = 0; i < f.n; i++) {
      const p = poli(a, b, la + i * (wa + g), la + i * (wa + g) + wa, lb + i * (wb + g), lb + i * (wb + g) + wb)
      tecla[`${r}-${i}`] = p
      teclas.push(`<polygon points="${p}" fill="url(#${id('tk')})" stroke="#c3cad6" stroke-width=".6"/>`)
    }
  })
  const sy = 190, sh = 7
  const esp = poli(sy, sy + sh, xl(sy) + 46, xr(sy) - 46, xl(sy + sh) + 46, xr(sy + sh) - 46)
  teclas.push(`<polygon points="${esp}" fill="url(#${id('tk')})" stroke="#c3cad6" stroke-width=".6"/>`)
  const luz = (k, cls) => `<polygon class="cb ${cls}" points="${tecla[k] || k}" fill="#bfe6ff"/>`

  // brazo delgado y patita, con el mismo trazo del dibujo
  const brazo = (lado) => {
    const x = (v) => (lado === 'i' ? v : 200 - v)
    return `
    <g class="cb cb-pata-${lado}">
      <path d="M${x(66)} 148 C ${x(67)} 155, ${x(72)} 160, ${x(79)} 164" fill="none" stroke="${L}" stroke-width="10" stroke-linecap="round"/>
      <path d="M${x(66)} 148 C ${x(67)} 155, ${x(72)} 160, ${x(79)} 164" fill="none" stroke="${PIEL}" stroke-width="6.6" stroke-linecap="round"/>
      <ellipse cx="${x(81)}" cy="166" rx="8.5" ry="5.6" fill="${PIEL}" stroke="${L}" stroke-width="1.8"/>
      <path d="M${x(78.5)} 169 L${x(79)} 165.5 M${x(82.5)} 169.5 L${x(82.5)} 166" stroke="${L}" stroke-width="1.2" stroke-linecap="round"/>
    </g>`
  }

  // párpado para parpadear (el dibujo no trae ojos cerrados con la cara quieta)
  const parpado = (cx, rx, lado) => `
    <clipPath id="${id('oj' + lado)}"><ellipse cx="${cx}" cy="85" rx="${rx + 4}" ry="26"/></clipPath>
    <g clip-path="url(#${id('oj' + lado)})">
      <g class="cb cb-parpado">
        <rect x="${cx - rx - 6}" y="20" width="${rx * 2 + 12}" height="84" fill="${PIEL}"/>
        <path d="M${cx - rx - 2} 98 Q${cx} 106 ${cx + rx + 2} 98" fill="none" stroke="${L}" stroke-width="2.4"/>
      </g>
    </g>`

  const cascoLado = (cx) => `
      <ellipse cx="${cx}" cy="93" rx="6.5" ry="13.5" fill="#202b3f"/>
      <ellipse cx="${cx < 100 ? cx - 3 : cx + 3}" cy="93" rx="8" ry="14.5" fill="url(#${id('cup')})" stroke="#1a2333" stroke-width="1.4"/>
      <ellipse cx="${cx < 100 ? cx - 5 : cx + 5}" cy="87" rx="2.2" ry="5" fill="#fff" opacity=".28"/>
      <circle class="cb cb-led" cx="${cx < 100 ? cx - 4 : cx + 4}" cy="101" r="1.4" fill="#ff9a3c"/>`

  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" aria-hidden="true">
  <defs>
    <radialGradient id="${id('orbe')}" cx="36%" cy="28%" r="80%">
      <stop offset="0" stop-color="#ffe7c6"/>
      <stop offset=".22" stop-color="#ffc06a"/>
      <stop offset=".58" stop-color="#ff8f22"/>
      <stop offset="1" stop-color="#c84c05"/>
    </radialGradient>
    <radialGradient id="${id('borde')}" cx="50%" cy="50%" r="50%">
      <stop offset=".8" stop-color="#7a2400" stop-opacity="0"/>
      <stop offset="1" stop-color="#7a2400" stop-opacity=".4"/>
    </radialGradient>
    <radialGradient id="${id('fondo')}" cx="50%" cy="48%" r="45%">
      <stop offset="0" stop-color="#fff3d6" stop-opacity=".6"/>
      <stop offset="1" stop-color="#fff3d6" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('espec')}" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#fff" stop-opacity=".75"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id('cup')}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4a5670"/>
      <stop offset="1" stop-color="#1f2838"/>
    </linearGradient>
    <linearGradient id="${id('alu')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f1f3f7"/>
      <stop offset=".6" stop-color="#d4d9e1"/>
      <stop offset="1" stop-color="#aeb5c1"/>
    </linearGradient>
    <linearGradient id="${id('tk')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#e6e9ef"/>
    </linearGradient>
    <filter id="${id('bl3')}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
    <filter id="${id('bl8')}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
    <clipPath id="${id('circ')}"><circle cx="100" cy="100" r="100"/></clipPath>
  </defs>

  <g clip-path="url(#${id('circ')})">
    <circle cx="100" cy="100" r="100" fill="url(#${id('orbe')})"/>
    <g class="cb cb-gira">
      <ellipse cx="100" cy="30" rx="80" ry="22" fill="#fff" opacity=".2" filter="url(#${id('bl8')})"/>
      <ellipse cx="100" cy="176" rx="60" ry="16" fill="#ffe0a8" opacity=".22" filter="url(#${id('bl8')})"/>
    </g>
    <circle cx="100" cy="98" r="90" fill="url(#${id('fondo')})"/>

    <!-- ondas de sonido: solo cuando escucha -->
    <g class="cb-escucha" fill="none" stroke="#fff" stroke-width="2">
      <circle class="cb cb-onda1" cx="100" cy="92" r="58"/>
      <circle class="cb cb-onda2" cx="100" cy="92" r="58"/>
      <circle class="cb cb-onda3" cx="100" cy="92" r="58"/>
    </g>

    <ellipse cx="100" cy="150" rx="56" ry="34" fill="#8a3200" opacity=".2" filter="url(#${id('bl8')})"/>

    <!-- Chapo (dibujo original) con audífonos -->
    <g class="cb cb-cabeza">
      <image class="cb-cara" href="${NEUTRAL}" x="0" y="0" width="200" height="200" preserveAspectRatio="none"/>
      <image class="cb cb-habla" href="${HABLA}" x="0" y="0" width="200" height="200" preserveAspectRatio="none"/>
      <g class="cb-ojos">
        ${parpado(75, 19.5, 'i')}
        ${parpado(128.5, 20.5, 'd')}
      </g>
      <path d="M45 82 C41 45, 158 45, 154 82" fill="none" stroke="#1a2333" stroke-width="6" stroke-linecap="round"/>
      <path d="M45 82 C41 45, 158 45, 154 82" fill="none" stroke="#4a5670" stroke-width="3" stroke-linecap="round"/>
      <path d="M60 58 C80 48, 120 48, 140 58" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2" stroke-linecap="round"/>
      ${cascoLado(46)}
      ${cascoLado(153)}
    </g>

    <!-- teclado -->
    <ellipse cx="100" cy="203" rx="96" ry="12" fill="#5a1d00" opacity=".35" filter="url(#${id('bl3')})"/>
    <polygon points="${kxl0},${ky0} ${kxr0},${ky0} ${kxr1},${ky1} ${kxl1},${ky1}" fill="url(#${id('alu')})" stroke="#9aa2b0" stroke-width="1.2" stroke-linejoin="round"/>
    <line x1="${kxl0 + 1}" y1="${ky0 + .8}" x2="${kxr0 - 1}" y2="${ky0 + .8}" stroke="#fff" stroke-width="1.2"/>
    ${teclas.join('')}
    <g class="cb-teclea">
      ${luz('1-3', 'cb-k-i')}
      ${luz('1-9', 'cb-k-d')}
      ${luz('0-5', 'cb-k-a')}
      ${luz('2-7', 'cb-k-b')}
      ${luz('2-2', 'cb-k-c')}
      ${luz(esp, 'cb-k-e')}
    </g>

    <!-- brazos y patitas -->
    ${brazo('i')}
    ${brazo('d')}
  </g>

  <!-- volumen del círculo -->
  <circle cx="100" cy="100" r="100" fill="url(#${id('borde')})"/>
  <ellipse cx="66" cy="36" rx="36" ry="16" fill="url(#${id('espec')})" opacity=".45" transform="rotate(-28 66 36)"/>
</svg>`
}
