// Dibujo de Chapo (SVG) para el círculo naranja. uid evita choques de ids
// cuando hay más de un Chapo en la misma pantalla.
export default function chapoSvg(uid = 'c') {
  const id = (n) => `${n}-${uid}`
  const L = '#2f5487' // contorno azul
  const PIEL = '#ddb99f'
  const CLARO = '#f4dfcf'
  const OREJA = '#eaa79c'

  // teclado en perspectiva
  const ky0 = 154, ky1 = 196, kxl0 = 46, kxr0 = 154, kxl1 = 16, kxr1 = 184
  const xl = (y) => kxl0 + (kxl1 - kxl0) * (y - ky0) / (ky1 - ky0)
  const xr = (y) => kxr0 + (kxr1 - kxr0) * (y - ky0) / (ky1 - ky0)
  const filas = [{ y: 159, h: 7, n: 10 }, { y: 168, h: 8, n: 9 }, { y: 178, h: 8, n: 9 }]
  const teclas = []
  const tecla = {}
  filas.forEach((f, r) => {
    const a = f.y, b = f.y + f.h, m = 5, g = 2
    const la = xl(a) + m, ra = xr(a) - m, lb = xl(b) + m, rb = xr(b) - m
    const wa = (ra - la - g * (f.n - 1)) / f.n, wb = (rb - lb - g * (f.n - 1)) / f.n
    for (let i = 0; i < f.n; i++) {
      const p = `${(la + i * (wa + g)).toFixed(1)},${a} ${(la + i * (wa + g) + wa).toFixed(1)},${a} ${(lb + i * (wb + g) + wb).toFixed(1)},${b} ${(lb + i * (wb + g)).toFixed(1)},${b}`
      tecla[`${r}-${i}`] = p
      teclas.push(`<polygon points="${p}" fill="url(#${id('tk')})"/>`)
    }
  })
  // barra espaciadora
  const sy = 188, sh = 5
  const esp = `${(xl(sy) + 40).toFixed(1)},${sy} ${(xr(sy) - 40).toFixed(1)},${sy} ${(xr(sy + sh) - 40).toFixed(1)},${sy + sh} ${(xl(sy + sh) + 40).toFixed(1)},${sy + sh}`
  teclas.push(`<polygon points="${esp}" fill="url(#${id('tk')})"/>`)

  const brilla = (k, cls, color = '#ffd27a') =>
    `<polygon class="cb ${cls}" points="${tecla[k] || k}" fill="${color}"/>`

  const brazo = (lado) => {
    const s = lado === 'i' ? 1 : -1
    const x = (v) => (lado === 'i' ? v : 200 - v)
    return `
    <g class="cb cb-pata-${lado}">
      <path d="M${x(64)} 136 C ${x(61)} 150, ${x(70)} 161, ${x(80)} 168" fill="none" stroke="${L}" stroke-width="20" stroke-linecap="round"/>
      <path d="M${x(64)} 136 C ${x(61)} 150, ${x(70)} 161, ${x(80)} 168" fill="none" stroke="${PIEL}" stroke-width="13" stroke-linecap="round"/>
      <ellipse cx="${x(80)}" cy="169" rx="12.5" ry="8.5" fill="${PIEL}" stroke="${L}" stroke-width="3.5"/>
      <path d="M${x(76)} 173 L${x(76.5)} 168.5 M${x(81)} 174 L${x(81)} 169 M${x(85.5)} 173 L${x(85)} 168.5" stroke="${L}" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="${x(77)}" cy="165.5" rx="4" ry="2" fill="#fff" opacity=".45" transform="rotate(${-15 * s} ${x(77)} 165.5)"/>
    </g>`
  }

  const ojo = (cx, lado) => `
    <g class="cb cb-ojo">
      <clipPath id="${id('ojo' + lado)}"><ellipse cx="${cx}" cy="90" rx="14" ry="16"/></clipPath>
      <ellipse cx="${cx}" cy="90" rx="14" ry="16" fill="#fff"/>
      <g clip-path="url(#${id('ojo' + lado)})">
        <g class="cb cb-iris">
          <ellipse cx="${cx + 1.5}" cy="95" rx="9.5" ry="11.5" fill="${L}"/>
          <ellipse cx="${cx + 1.5}" cy="97" rx="5" ry="6" fill="#1d3a66"/>
          <circle cx="${cx - 2}" cy="90.5" r="3.6" fill="#fff"/>
          <circle cx="${cx + 5}" cy="100" r="1.7" fill="#fff"/>
        </g>
        <path d="M${cx - 16} 72 L${cx + 16} 72 L${cx + 16} 80 Q${cx} 75 ${cx - 16} 80 Z" fill="${PIEL}"/>
        <ellipse cx="${cx}" cy="90" rx="14" ry="16" fill="url(#${id('ojosom')})"/>
      </g>
      <path d="M${cx - 14} 80.5 Q${cx} 75 ${cx + 14} 80.5" fill="none" stroke="${L}" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="${cx}" cy="90" rx="14" ry="16" fill="none" stroke="${L}" stroke-width="3.5"/>
    </g>`

  const oreja = (lado) => {
    const x = (v) => (lado === 'i' ? v : 200 - v)
    return `
    <g class="cb cb-oreja-${lado}">
      <path d="M${x(78)} 60 Q${x(52)} 36 ${x(40)} 24 Q${x(36)} 54 ${x(56)} 84 Z" fill="${PIEL}" stroke="${L}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M${x(72)} 62 Q${x(54)} 44 ${x(45)} 35 Q${x(44)} 58 ${x(58)} 78 Z" fill="${OREJA}"/>
      <path d="M${x(66)} 60 Q${x(55)} 50 ${x(49)} 44" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2.5" stroke-linecap="round"/>
    </g>`
  }

  const cascoLado = (lado) => {
    const x = (v) => (lado === 'i' ? v : 200 - v)
    const rx = lado === 'i' ? 38 : 200 - 38 - 22
    return `
      <rect x="${lado === 'i' ? 53 : 200 - 53 - 9}" y="80" width="9" height="32" rx="4.5" fill="#1b2a44"/>
      <rect x="${rx}" y="76" width="22" height="40" rx="10" fill="url(#${id('cup')})" stroke="#1b2f52" stroke-width="3"/>
      <rect x="${rx + 4.5}" y="83" width="13" height="26" rx="6.5" fill="none" stroke="#ff8a1e" stroke-width="2.6"/>
      <circle class="cb cb-led" cx="${x(49)}" cy="96" r="2.4" fill="#ffd27a"/>
      <path d="M${x(42)} 84 Q${x(43)} 79 ${x(48)} 78.5" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/>`
  }

  return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" aria-hidden="true">
  <defs>
    <radialGradient id="${id('orbe')}" cx="36%" cy="28%" r="80%">
      <stop offset="0" stop-color="#ffe7c6"/>
      <stop offset=".22" stop-color="#ffc06a"/>
      <stop offset=".58" stop-color="#ff8f22"/>
      <stop offset="1" stop-color="#c84c05"/>
    </radialGradient>
    <radialGradient id="${id('borde')}" cx="50%" cy="50%" r="50%">
      <stop offset=".78" stop-color="#7a2400" stop-opacity="0"/>
      <stop offset="1" stop-color="#7a2400" stop-opacity=".45"/>
    </radialGradient>
    <radialGradient id="${id('fondo')}" cx="50%" cy="62%" r="45%">
      <stop offset="0" stop-color="#fff3d6" stop-opacity=".55"/>
      <stop offset="1" stop-color="#fff3d6" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('espec')}" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#fff" stop-opacity=".75"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('pantalla')}" cx="50%" cy="100%" r="70%">
      <stop offset="0" stop-color="#9fe3ff" stop-opacity=".35"/>
      <stop offset="1" stop-color="#9fe3ff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id('cabeza')}" cx="40%" cy="30%" r="75%">
      <stop offset="0" stop-color="#ecd0bb"/>
      <stop offset=".6" stop-color="${PIEL}"/>
      <stop offset="1" stop-color="#c99f84"/>
    </radialGradient>
    <linearGradient id="${id('ojosom')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2f5487" stop-opacity=".22"/>
      <stop offset=".35" stop-color="#2f5487" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="${id('cup')}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#4b73ad"/>
      <stop offset="1" stop-color="#22406e"/>
    </linearGradient>
    <linearGradient id="${id('teclado')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#34496c"/>
      <stop offset="1" stop-color="#18253c"/>
    </linearGradient>
    <linearGradient id="${id('tk')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#55709c"/>
      <stop offset="1" stop-color="#3a5279"/>
    </linearGradient>
    <linearGradient id="${id('rgb')}" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ff8a1e"/>
      <stop offset=".5" stop-color="#ffd27a"/>
      <stop offset="1" stop-color="#7fd8ff"/>
    </linearGradient>
    <filter id="${id('bl3')}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
    <filter id="${id('bl8')}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
    <clipPath id="${id('circ')}"><circle cx="100" cy="100" r="100"/></clipPath>
  </defs>

  <g clip-path="url(#${id('circ')})">
    <circle cx="100" cy="100" r="100" fill="url(#${id('orbe')})"/>
    <g class="cb cb-gira">
      <ellipse cx="100" cy="30" rx="80" ry="22" fill="#fff" opacity=".22" filter="url(#${id('bl8')})"/>
      <ellipse cx="100" cy="176" rx="60" ry="16" fill="#ffe0a8" opacity=".25" filter="url(#${id('bl8')})"/>
    </g>
    <circle cx="100" cy="112" r="90" fill="url(#${id('fondo')})"/>

    <!-- notas de música que salen de los audífonos -->
    <g class="cb cb-nota1"><path d="M160 84 L160 70 L168 67 L168 80" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="157.5" cy="84.5" rx="3.4" ry="2.6" fill="#fff"/><ellipse cx="165.5" cy="80.5" rx="3.4" ry="2.6" fill="#fff"/></g>
    <g class="cb cb-nota2"><path d="M26 82 L26 70" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M26 70 Q31 72 32 77" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="23.5" cy="82.5" rx="3.4" ry="2.6" fill="#fff"/></g>

    <!-- sombra suave detrás de Chapo -->
    <ellipse cx="100" cy="150" rx="62" ry="40" fill="#8a3200" opacity=".22" filter="url(#${id('bl8')})"/>

    <!-- cuerpo -->
    <path d="M48 210 C50 172, 60 146, 84 131 L116 131 C140 146, 150 172, 152 210 Z" fill="${PIEL}" stroke="${L}" stroke-width="4" stroke-linejoin="round"/>
    <ellipse cx="100" cy="160" rx="21" ry="26" fill="${CLARO}"/>
    <ellipse cx="100" cy="135" rx="30" ry="6" fill="${L}" opacity=".18"/>

    <!-- teclado -->
    <ellipse cx="100" cy="200" rx="92" ry="14" fill="#6a2200" opacity=".35" filter="url(#${id('bl3')})"/>
    <polygon points="${kxl0},${ky0} ${kxr0},${ky0} ${kxr1},${ky1} ${kxl1},${ky1}" fill="url(#${id('teclado')})" stroke="#142039" stroke-width="3" stroke-linejoin="round"/>
    <line x1="${kxl0 + 2}" y1="${ky0 + 1.5}" x2="${kxr0 - 2}" y2="${ky0 + 1.5}" stroke="#7d97c2" stroke-width="1.5" opacity=".7"/>
    ${teclas.join('')}
    ${brilla('1-2', 'cb-k-i')}
    ${brilla('1-6', 'cb-k-d', '#9fe3ff')}
    ${brilla('0-3', 'cb-k-a')}
    ${brilla('0-7', 'cb-k-b', '#9fe3ff')}
    ${brilla('2-4', 'cb-k-c')}
    ${brilla(esp, 'cb-k-e', '#ffe2a8')}
    <line class="cb cb-rgb" x1="${kxl1 + 6}" y1="${ky1 - 1.5}" x2="${kxr1 - 6}" y2="${ky1 - 1.5}" stroke="url(#${id('rgb')})" stroke-width="2.4" stroke-linecap="round"/>

    <!-- luz del teclado debajo de cada patita -->
    <ellipse class="cb cb-k-i" cx="80" cy="176" rx="17" ry="6" fill="#ffd27a" filter="url(#${id('bl3')})"/>
    <ellipse class="cb cb-k-d" cx="120" cy="176" rx="17" ry="6" fill="#9fe3ff" filter="url(#${id('bl3')})"/>
    <!-- brazos y patitas tecleando -->
    ${brazo('i')}
    ${brazo('d')}

    <!-- cabeza -->
    <g class="cb cb-cabeza">
      ${oreja('i')}
      ${oreja('d')}
      <ellipse cx="100" cy="91" rx="47" ry="43" fill="url(#${id('cabeza')})" stroke="${L}" stroke-width="4"/>
      <path d="M78 58 Q100 50 122 58" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="100" cy="117" rx="23" ry="15" fill="${CLARO}"/>
      <ellipse cx="64" cy="110" rx="8" ry="5" fill="#f79aa3" opacity=".55"/>
      <ellipse cx="136" cy="110" rx="8" ry="5" fill="#f79aa3" opacity=".55"/>
      ${ojo(80, 'i')}
      ${ojo(120, 'd')}
      <path d="M92 107 Q100 102.5 108 107 Q105 114.5 100 115.5 Q95 114.5 92 107 Z" fill="${L}"/>
      <ellipse cx="97" cy="106.5" rx="2.6" ry="1.4" fill="#fff" opacity=".7"/>
      <path class="cb cb-lengua" d="M103 120.5 Q104.5 130 110.5 127 Q112.5 122 108 119.5 Z" fill="#f2869a" stroke="${L}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M100 115.5 L100 119.5 M90.5 118 Q95 124 100 119.5 Q105 124 109.5 118" fill="none" stroke="${L}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <ellipse class="cb cb-luz" cx="100" cy="128" rx="50" ry="26" fill="url(#${id('pantalla')})"/>
      <!-- audífonos -->
      <path d="M50 94 C46 32, 154 32, 150 94" fill="none" stroke="#1b2f52" stroke-width="11" stroke-linecap="round"/>
      <path d="M50 94 C46 32, 154 32, 150 94" fill="none" stroke="#3d62a0" stroke-width="6" stroke-linecap="round"/>
      <path d="M62 56 C78 42, 122 42, 138 56" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/>
      ${cascoLado('i')}
      ${cascoLado('d')}
      <!-- micrófono -->
      <path d="M46 114 Q52 132 76 128" fill="none" stroke="#1b2f52" stroke-width="3.2" stroke-linecap="round"/>
      <ellipse cx="79" cy="127.5" rx="4.6" ry="3.8" fill="#ff8a1e" stroke="#1b2f52" stroke-width="2"/>
    </g>
  </g>

  <!-- volumen del círculo -->
  <circle cx="100" cy="100" r="100" fill="url(#${id('borde')})"/>
  <ellipse cx="68" cy="40" rx="38" ry="18" fill="url(#${id('espec')})" opacity=".55" transform="rotate(-28 68 40)"/>
</svg>`
}
