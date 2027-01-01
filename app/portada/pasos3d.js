// La escena 3D de «Tres pasos y listo». Todo se calcula a partir del tiempo
// (ver `poner`), así que saltar a un paso es solo cambiar el reloj.
//   Paso 1: un celular con el pedido por WhatsApp.
//   Paso 2: Chapo empuja el carrito, señala la caja, los productos brincan
//           adentro y él mismo la empuja para llevársela.
//   Paso 3: llega empujándola hasta la casa; se abre y Chapo festeja.
// Las hojas de Chapo salen de sus animaciones originales (jalar, caminar,
// señalar y saludar): no está redibujado.
import {
  AmbientLight, BoxGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, DirectionalLight, DoubleSide,
  ExtrudeGeometry, Group, HemisphereLight, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShadowMaterial, Shape, SRGBColorSpace,
  TorusGeometry, Vector3, WebGLRenderer,
} from 'three'

const DUR = [6, 8.6, 8]
const TERRA = '#c1553a', AZUL = '#3f5f9a', CIELO = '#8aabdc', CARTON = '#d3a574'

const corta = (x) => Math.max(0, Math.min(1, x))
const sua = (t, a, b) => { const x = corta((t - a) / (b - a)); return x * x * (3 - 2 * x) }
// Entra pasándose un poquito, como resorte.
const pop = (t, a, d = 0.55) => { const x = corta((t - a) / d) - 1; return 1 + 2.6 * x * x * x + 1.6 * x * x }

const cargaImg = (src) => new Promise((ok, no) => {
  const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('No cargó ' + src)); i.src = src
})

export async function crearPasos3D(el, { base, alAvanzar, alIrLento }) {
  const [te, chocolates, cartera, tinta, empuja, senala, festeja, logo] = await Promise.all(
    ['te', 'chocolates', 'cartera', 'tinta', 'chapo-empuja', 'chapo-senala', 'chapo-festeja', 'logo'].map((n) => cargaImg(`${base}${n}.webp`)))
  const css = getComputedStyle(el)
  const letra = css.getPropertyValue('--font-baloo2').trim() || 'system-ui'
  const texto = css.getPropertyValue('--font-poppins').trim() || 'system-ui'
  await Promise.all([document.fonts.load(`800 40px ${letra}`), document.fonts.load(`500 30px ${texto}`)]).catch(() => {})

  const r = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  let ppp = Math.min(window.devicePixelRatio || 1, 3)
  r.setPixelRatio(ppp)
  r.shadowMap.enabled = true
  r.shadowMap.type = PCFShadowMap
  const escena = new Scene(), cam = new PerspectiveCamera(30, 1, 0.1, 60)
  const basura = []
  const guarda = (x) => { basura.push(x); return x }

  escena.add(new HemisphereLight('#ffffff', '#e2c3a4', 1.9), new AmbientLight('#ffffff', 0.35))
  const sol = new DirectionalLight('#fff6ea', 2.3)
  sol.position.set(-4, 8, 7)
  sol.castShadow = true
  sol.shadow.mapSize.set(1024, 1024)
  Object.assign(sol.shadow.camera, { left: -6, right: 6, top: 6, bottom: -4, near: 1, far: 24 })
  sol.shadow.radius = 5
  sol.shadow.normalBias = 0.03
  escena.add(sol)

  // ---------- ayudas para construir ----------
  const mat = (color, op = {}) => guarda(new MeshStandardMaterial({ color, roughness: 0.82, ...op }))
  const malla = (geo, m, p, x = 0, y = 0, z = 0) => {
    const o = new Mesh(guarda(geo), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o
  }
  const bloque = (w, h, d, m, p, x, y, z) => malla(new BoxGeometry(w, h, d), m, p, x, y, z)
  const grupo = (p = escena) => { const g = new Group(); p.add(g); return g }
  const lienzo = (w, h, dibuja) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    dibuja(c.getContext('2d'), w, h)
    const t = guarda(new CanvasTexture(c)); t.colorSpace = SRGBColorSpace; t.anisotropy = 4
    return t
  }
  const deImagen = (img) => lienzo(img.width, img.height, (x) => x.drawImage(img, 0, 0))
  const redondo = (w, h, rr) => {
    const s = new Shape(), a = w / 2, b = h / 2
    s.moveTo(-a + rr, -b); s.lineTo(a - rr, -b); s.quadraticCurveTo(a, -b, a, -b + rr); s.lineTo(a, b - rr)
    s.quadraticCurveTo(a, b, a - rr, b); s.lineTo(-a + rr, b); s.quadraticCurveTo(-a, b, -a, b - rr)
    s.lineTo(-a, -b + rr); s.quadraticCurveTo(-a, -b, -a + rr, -b)
    return s
  }
  // Recorte plano que siempre mira de frente (Chapo, cartera, tinta).
  const recorte = (tex, w, h, p) => {
    const m = malla(new PlaneGeometry(w, h), guarda(new MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.25, side: DoubleSide })), p)
    m.receiveShadow = false
    return m
  }
  const tinte = (img, color) => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'
    x.fillStyle = color; x.fillRect(0, 0, c.width, c.height)
    return c
  }

  const piso = new Mesh(guarda(new PlaneGeometry(40, 20)), guarda(new ShadowMaterial({ color: '#7a4526', opacity: 0.2 })))
  piso.rotation.x = -Math.PI / 2; piso.receiveShadow = true; escena.add(piso)

  // ---------- paso 1: celular ----------
  const tel = grupo()
  {
    const negro = mat('#23283a', { roughness: 0.35, metalness: 0.25 })
    const g = new ExtrudeGeometry(redondo(1.94, 3.84, 0.3), { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 10 })
    malla(g, negro, tel, 0, 0, -0.16)
    const pantalla = lienzo(512, 1024, (x, w, h) => {
      x.beginPath(); x.roundRect(0, 0, w, h, 66); x.clip()
      x.fillStyle = '#efe7dc'; x.fillRect(0, 0, w, h)
      x.fillStyle = '#e3d8c8'
      for (let i = 0; i < 60; i++) { x.beginPath(); x.arc((i * 137) % w, 170 + ((i * 89) % 760), 5 + (i % 3) * 3, 0, 7); x.fill() }
      x.fillStyle = '#0b7a66'; x.fillRect(0, 0, w, 158)
      x.fillStyle = '#fff'; x.beginPath(); x.arc(82, 100, 40, 0, 7); x.fill()
      x.drawImage(logo, 54, 74, 56, 56 * logo.height / logo.width)
      x.fillStyle = '#fff'; x.font = `800 44px ${letra}`; x.fillText('Denog', 142, 102)
      x.font = `500 24px ${texto}`; x.fillStyle = '#cfeee6'; x.fillText('en línea', 142, 136)
      x.fillStyle = '#fff'; x.beginPath(); x.roundRect(24, h - 104, w - 130, 72, 36); x.fill()
      x.fillStyle = '#9a9184'; x.font = `500 27px ${texto}`; x.fillText('Mensaje', 62, h - 58)
      x.fillStyle = '#1fa855'; x.beginPath(); x.arc(w - 58, h - 68, 38, 0, 7); x.fill()
      x.fillStyle = '#fff'; x.beginPath(); x.moveTo(w - 72, h - 86); x.lineTo(w - 38, h - 68); x.lineTo(w - 72, h - 50); x.lineTo(w - 65, h - 68); x.fill()
    })
    const p = new Mesh(guarda(new PlaneGeometry(1.84, 3.68)), guarda(new MeshBasicMaterial({ map: pantalla, transparent: true })))
    p.position.z = 0.056; tel.add(p)
  }
  // Mensajes: salen de la pantalla y quedan flotando enfrente.
  const globo = (w, h, pw, ph, color, dibuja) => {
    const g = grupo(tel)
    malla(new ExtrudeGeometry(redondo(w, h, 0.16), { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 6 }), mat(color), g)
    const t = new Mesh(guarda(new PlaneGeometry(w, h)), guarda(new MeshBasicMaterial({ map: lienzo(pw, ph, dibuja), transparent: true })))
    t.position.z = 0.075; g.add(t)
    return g
  }
  const globos = [
    globo(1.75, 1.72, 525, 516, '#d9fdd3', (x, w) => {
      x.fillStyle = '#fff'; x.beginPath(); x.roundRect(26, 26, w - 52, 370, 34); x.fill()
      const a = 400, b = a * cartera.height / cartera.width
      x.drawImage(cartera, (w - a) / 2, 211 - b / 2, a, b)
      x.fillStyle = '#1d3b2a'; x.font = `600 46px ${texto}`; x.fillText('¡Quiero esta!', 38, 468)
      x.strokeStyle = '#3a9fe0'; x.lineWidth = 6; x.lineCap = 'round'
      for (const d of [0, 20]) { x.beginPath(); x.moveTo(430 + d, 454); x.lineTo(441 + d, 466); x.lineTo(464 + d, 438); x.stroke() }
    }),
    globo(1.95, 0.62, 585, 186, '#ffffff', (x) => {
      x.fillStyle = '#2a2118'; x.font = `600 46px ${texto}`; x.fillText('¡Claro!', 38, 78)
      x.font = `500 41px ${texto}`; x.fillText('Te la traemos de USA', 38, 140)
    }),
  ]
  const posGlobo = [[0.62, 0.42, 0.62], [-0.55, -1.02, 0.85]]

  // ---------- la caja ----------
  const W = 2, H = 1.3, D = 1.5, E = 0.04
  const caja = grupo(); caja.scale.setScalar(1.1)
  const MEDIA = W * 1.1 / 2, CAJA_X = 2.1 // media caja y dónde espera en el paso 2
  const cuerpo = grupo(caja); cuerpo.position.y = H / 2
  const liso = mat(CARTON), claro = mat('#dfb688')
  {
    const frente = guarda(new MeshStandardMaterial({ roughness: 0.82, map: lienzo(640, 416, (x, w, h) => {
      x.fillStyle = CARTON; x.fillRect(0, 0, w, h)
      const a = 330, b = a * logo.height / logo.width
      x.drawImage(tinte(logo, '#27457c'), (w - a) / 2, (h - b) / 2, a, b)
    }) }))
    bloque(W, E, D, liso, cuerpo, 0, -H / 2, 0)
    bloque(W, H, E, [liso, liso, liso, liso, frente, claro], cuerpo, 0, 0, D / 2)
    bloque(W, H, E, liso, cuerpo, 0, 0, -D / 2)
    bloque(E, H, D - E, liso, cuerpo, W / 2, 0, 0)
    bloque(E, H, D - E, liso, cuerpo, -W / 2, 0, 0)
  }
  const tapas = [['x', 1], ['x', -1], ['z', 1], ['z', -1]].map(([eje, s]) => {
    const g = grupo(cuerpo)
    if (eje === 'x') { g.position.set(0, H / 2 + 0.025, s * D / 2); bloque(W, 0.03, D / 2, claro, g, 0, 0, -s * D / 4) }
    else { g.position.set(s * W / 2, H / 2, 0); bloque(W * 0.38, 0.03, D - 0.08, claro, g, -s * W * 0.19, 0, 0) }
    return [g, eje, s]
  })
  const cinta = bloque(W + 0.02, 0.012, 0.22, mat(CIELO, { roughness: 0.35 }), cuerpo, 0, H / 2 + 0.05, 0)
  const abrir = (a) => { for (const [g, eje, s] of tapas) g.rotation[eje] = (eje === 'x' ? 1 : -1) * s * 2.2 * (eje === 'x' ? sua(a, 0, 0.75) : sua(a, 0.3, 1)) }

  // ---------- productos ----------
  const prods = [
    (() => { const g = grupo(); const c = mat('#f1dc9a'); bloque(0.62, 1.02, 0.36, [c, c, c, c, guarda(new MeshStandardMaterial({ map: deImagen(te), roughness: 0.7 })), c], g); return g })(),
    (() => { const g = grupo(); recorte(deImagen(cartera), 1.12, 1.12 * cartera.height / cartera.width, g); return g })(),
    (() => { const g = grupo(); const c = mat('#7a1640'); bloque(1.14, 0.56, 0.2, [c, c, c, c, guarda(new MeshStandardMaterial({ map: deImagen(chocolates), roughness: 0.7 })), c], g); return g })(),
    (() => { const g = grupo(); recorte(deImagen(tinta), 0.8, 0.8 * tinta.height / tinta.width, g); return g })(),
  ]

  // ---------- carrito de súper ----------
  const CARRO = 0.7
  const carro = grupo(); carro.scale.setScalar(CARRO)
  const ruedas = []
  {
    const tubos = []
    const t = (ax, ay, az, bx, by, bz, g = 0.018) => tubos.push([new Vector3(ax, ay, az), new Vector3(bx, by, bz), g])
    const arr = { x0: -0.95, x1: 0.95, y: 1.72, z: 0.52 }, aba = { x0: -0.72, x1: 0.72, y: 0.82, z: 0.4 }
    for (const f of [0, 0.33, 0.66, 1]) {
      const m = (k) => aba[k] + (arr[k] - aba[k]) * f, g = f === 1 ? 0.035 : 0.016
      for (const s of [-1, 1]) { t(m('x0'), m('y'), s * m('z'), m('x1'), m('y'), s * m('z'), g); t(m(s < 0 ? 'x0' : 'x1'), m('y'), -m('z'), m(s < 0 ? 'x0' : 'x1'), m('y'), m('z'), g) }
    }
    for (let i = 0; i <= 8; i++) { const k = i / 8; for (const s of [-1, 1]) t(aba.x0 + k * 1.44, aba.y, s * aba.z, arr.x0 + k * 1.9, arr.y, s * arr.z) }
    for (let i = 0; i <= 4; i++) { const k = i / 4 * 2 - 1; for (const s of ['x0', 'x1']) t(aba[s], aba.y, k * aba.z, arr[s], arr.y, k * arr.z); t(aba.x0, aba.y, k * aba.z, aba.x1, aba.y, k * aba.z) }
    for (const s of [-1, 1]) { t(-0.95, 1.72, s * 0.5, -0.62, 0.3, s * 0.42, 0.032); t(-0.68, 0.3, s * 0.42, 0.75, 0.3, s * 0.38, 0.032); t(0.72, 0.82, s * 0.38, 0.72, 0.3, s * 0.38, 0.03); t(-0.95, 1.72, s * 0.5, -1.2, 1.92, s * 0.5, 0.032) }
    const im = new InstancedMesh(guarda(new CylinderGeometry(1, 1, 1, 6)), mat('#aab4c4', { metalness: 0.55, roughness: 0.35 }), tubos.length)
    const o = new Object3D(), arriba = new Vector3(0, 1, 0), q = new Quaternion(), v = new Vector3()
    tubos.forEach(([a, b, g], i) => {
      v.subVectors(b, a); const l = v.length(); q.setFromUnitVectors(arriba, v.normalize())
      o.position.addVectors(a, b).multiplyScalar(0.5); o.quaternion.copy(q); o.scale.set(g, l, g); o.updateMatrix(); im.setMatrixAt(i, o.matrix)
    })
    im.castShadow = true; carro.add(im)
    const mango = malla(new CylinderGeometry(0.06, 0.06, 1.06, 10), mat(TERRA), carro, -1.2, 1.92, 0); mango.rotation.x = Math.PI / 2
    const goma = mat('#39404f')
    for (const x of [-0.6, 0.7]) for (const z of [-0.4, 0.4]) { const w = malla(new CylinderGeometry(0.14, 0.14, 0.09, 14), goma, carro, x, 0.14, z); w.rotation.x = Math.PI / 2; ruedas.push(w) }
    guarda(im)
  }
  const enCarro = [[-0.55, 1.55, 0.05, 0.12], [0.02, 1.52, 0.2, -0.08], [0.1, 1.95, -0.12, 0.1], [0.66, 1.6, 0.02, -0.14]]

  // ---------- Chapo ----------
  // Cada hoja trae cuadros cuadrados en fila; las medidas van en un cuadro de CELDA unidades. `alto` es lo que mide Chapo
  // parado dentro de la celda y `pies` dónde pisa (`dx` lo centra), para que mida igual en todas.
  const CELDA = 280, TALLA = 2.35
  const actor = (img, alto, pies, dx = 0) => {
    const n = Math.round(img.width / img.height), tex = deImagen(img), lado = TALLA * CELDA / alto
    tex.repeat.set(1 / n, 1)
    const m = recorte(tex, lado, lado, escena), sube = lado / 2 - (CELDA - pies) * lado / CELDA
    m.castShadow = false
    return { m, ver(x, z, cuadro) { m.visible = true; m.position.set(x + dx * lado / CELDA, sube, z); tex.offset.x = (Math.floor(cuadro) % n) / n } }
  }
  const empujando = actor(empuja, 257, 272), senalando = actor(senala, 215, 275, 10), festejando = actor(festeja, 210, 270)
  const chapos = [empujando, senalando, festejando]
  const MANOS = 1.1 // del centro de Chapo a sus puños cuando empuja
  const sombraCh = new Mesh(guarda(new CircleGeometry(0.62, 24)), guarda(new MeshBasicMaterial({ color: '#7a4526', transparent: true, opacity: 0.16, depthWrite: false })))
  sombraCh.rotation.x = -Math.PI / 2; sombraCh.scale.y = 0.3; escena.add(sombraCh)
  const pisa = (x, z) => { sombraCh.visible = true; sombraCh.position.set(x, 0.012, z) }

  // ---------- la casa ----------
  const casa = grupo(); casa.scale.setScalar(1.14)
  let puerta
  {
    const pared = mat('#fbe3cd'), marco = mat('#ffffff'), vidrio = mat('#bcd3f2', { roughness: 0.25 })
    bloque(3.7, 2.9, 1, pared, casa, 0, 1.45, -0.5)
    const techo = new Shape(); techo.moveTo(-2.2, 0); techo.lineTo(2.2, 0); techo.lineTo(0, 1.5); techo.lineTo(-2.2, 0)
    malla(new ExtrudeGeometry(techo, { depth: 1.5, bevelEnabled: false }), mat(TERRA), casa, 0, 2.86, -1.2)
    bloque(1.36, 2.28, 0.08, marco, casa, 0.72, 1.14, 0.03)
    bloque(1.12, 2.1, 0.1, mat('#7c4a2c'), casa, 0.72, 1.07, 0.04)
    puerta = grupo(casa); puerta.position.set(0.16, 1.07, 0.1)
    bloque(1.12, 2.1, 0.07, mat(AZUL), puerta, 0.56, 0, 0)
    for (const y of [0.5, -0.45]) bloque(0.78, 0.7, 0.03, mat('#5476b4'), puerta, 0.56, y, 0.04)
    malla(new CylinderGeometry(0.05, 0.05, 0.1, 12), mat('#f0c256', { metalness: 0.5, roughness: 0.3 }), puerta, 1, 0, 0.09).rotation.x = Math.PI / 2
    bloque(1.1, 1.1, 0.08, marco, casa, -0.95, 1.65, 0.03)
    bloque(0.92, 0.92, 0.09, vidrio, casa, -0.95, 1.65, 0.035)
    bloque(0.05, 0.92, 0.1, marco, casa, -0.95, 1.65, 0.045); bloque(0.92, 0.05, 0.1, marco, casa, -0.95, 1.65, 0.045)
    bloque(1.2, 0.2, 0.3, mat(TERRA), casa, -0.95, 0.98, 0.15)
    const hojas = mat('#5f9a63')
    for (let i = 0; i < 5; i++) malla(new CircleGeometry(0.17, 10), hojas, casa, -1.4 + i * 0.225, 1.17 + (i % 2) * 0.05, 0.2 + (i % 2) * 0.05)
  }

  // ---------- bolsas de tienda ----------
  const bolsa = (color, nombre, tam) => {
    const g = grupo(), c = mat(color)
    const cara = guarda(new MeshStandardMaterial({ roughness: 0.8, map: lienzo(360, 440, (x, w, h) => {
      x.fillStyle = color; x.fillRect(0, 0, w, h)
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `800 ${tam}px ${letra}`; x.fillText(nombre, w / 2, h / 2 + tam * 0.3)
    }) }))
    bloque(0.9, 1.1, 0.42, [c, c, c, c, cara, c], g, 0, 0.55, 0)
    for (const z of [0.2, -0.2]) malla(new TorusGeometry(0.2, 0.022, 6, 16, Math.PI), c, g, 0, 1.1, z)
    return g
  }
  const bolsas = [bolsa('#c8102e', 'TJ Maxx', 82), bolsa('#1d4fa1', 'Marshalls', 74)]

  // ---------- confeti ----------
  const N = 36, conf = new InstancedMesh(guarda(new PlaneGeometry(0.1, 0.16)), guarda(new MeshBasicMaterial({ side: DoubleSide })), N)
  guarda(conf); conf.frustumCulled = false; escena.add(conf)
  const tmp = new Object3D()
  {
    const col = piso.material.color.clone()
    for (let i = 0; i < N; i++) conf.setColorAt(i, col.set([TERRA, CIELO, '#f0c256', AZUL, '#ffffff'][i % 5]))
  }
  const confeti = (t) => {
    conf.visible = t > 0 && t < 2.6
    if (!conf.visible) return
    for (let i = 0; i < N; i++) {
      const a = i * 2.4, v = 0.7 + ((i * 37) % 10) / 9
      tmp.position.set(caja.position.x + Math.cos(a) * v * t * 1.1, 1.3 + (3.1 + (i % 5) * 0.32) * t - 2.1 * t * t, 0.4 + Math.sin(a) * v * t * 0.6)
      tmp.rotation.set(t * 5 + i, t * 3 + i, i); tmp.scale.setScalar(1 - sua(t, 1.9, 2.6)); tmp.updateMatrix(); conf.setMatrixAt(i, tmp.matrix)
    }
    conf.instanceMatrix.needsUpdate = true
  }

  // ---------- la película: k = paso, u = segundos dentro del paso ----------
  const poner = (k, u) => {
    const fin = sua(u, DUR[k] - 0.6, DUR[k])
    tel.visible = k === 0
    carro.visible = k === 1
    chapos.forEach((c) => { c.m.visible = false }); sombraCh.visible = false
    casa.visible = k === 2
    caja.visible = k > 0
    bolsas.forEach((b) => { b.visible = k === 2 })
    prods.forEach((p) => { p.visible = k > 0 })
    conf.visible = false

    if (k === 0) {
      const e = pop(u, 0, 0.9)
      tel.position.set(-0.1 - fin * 6.5, -2.6 + e * 4.75 + Math.sin(u * 1.6) * 0.05, 0)
      tel.rotation.set(-0.04, (1 - e) * -2.4 - 0.34 + Math.sin(u * 0.9) * 0.14 - fin, 0.04)
      globos.forEach((g, i) => {
        const a = corta(pop(u, 1.1 + i * 1.5)) + Math.max(0, pop(u, 1.1 + i * 1.5) - 1), [x, y, z] = posGlobo[i]
        g.visible = u > 1.1 + i * 1.5
        g.scale.setScalar(Math.max(0.001, a)); g.position.set(x, y + Math.sin(u * 1.9 + i * 2) * 0.045, z * a)
      })
      return
    }

    if (k === 1) {
      // El carrito llega empujado; ya vacío, se va rodando por detrás de Chapo.
      const llega = sua(u, 0.1, 1.7), va = sua(u, 4.5, 5.8), X = 0.02
      const cx = X - (1 - llega) * 7 - va * 8
      carro.position.set(cx, 0, 0.1 - sua(u, 4.5, 4.8) * 1.3)
      ruedas.forEach((w) => { w.rotation.y = -cx / 0.1 })
      // Chapo: empuja, señala cada producto que brinca y luego empuja la caja.
      const aCaja = sua(u, 5.7, 6.4), lleva = corta((u - 6.5) / 2.1), viaje = lleva * lleva * 8.5
      const asa = -1.2 * CARRO, parado = X + asa - MANOS, junto = CAJA_X - MEDIA - MANOS + 0.06
      const chx = u < 1.7 ? cx + asa - MANOS : parado + (junto - parado) * aCaja + viaje
      if (u < 1.85 || u > 5.7) {
        const anda = u < 1.7 || (u > 5.7 && u < 6.4) || u > 6.55
        empujando.ver(chx, 0.75, anda ? u * 11 : 3)
      } else if (u < 1.98) senalando.ver(chx, 0.75, 1)
      else senalando.ver(chx, 0.75, 2 + ((u - 1.98) * 9.7) % 6)
      pisa(chx - 0.1, 0.75)
      caja.position.set(CAJA_X + (1 - pop(u, 0, 0.8)) * 6 + viaje, lleva > 0 ? Math.abs(Math.sin(u * 17)) * 0.025 : 0, 0.1)
      caja.rotation.set(0, -0.3, 0)
      let golpe = 0
      abrir(1 - sua(u, 4.55, 5.2))
      const pega = sua(u, 5.2, 5.65); cinta.visible = pega > 0; cinta.scale.x = Math.max(0.001, pega); cinta.position.x = -(W / 2) * (1 - pega)
      prods.forEach((p, i) => {
        const t0 = 1.95 + i * 0.62, t = corta((u - t0) / 0.7), [x, y, z, g] = enCarro[i]
        const ax = cx + x * CARRO, bx = caja.position.x
        p.position.set(ax + (bx - ax) * t, y * CARRO + (0.55 - y * CARRO) * t * t + Math.sin(Math.PI * t) * 1.35, 0.1 + z * (1 - t))
        p.rotation.set(0, t * (i % 2 ? 0 : 6.283), g * (1 - t) + Math.sin(Math.PI * t) * 0.25)
        p.scale.setScalar(0.82 - 0.2 * t); p.visible = t < 1
        if (t >= 1) golpe += Math.max(0, 1 - (u - t0 - 0.7) / 0.28)
      })
      cuerpo.scale.set(1 + golpe * 0.05, 1 - golpe * 0.07, 1 + golpe * 0.05); cuerpo.position.y = H / 2 * cuerpo.scale.y
      return
    }

    // paso 3
    const s = (1 - sua(u, 0, 0.9)) * 7 + fin * -8
    casa.position.set(0.45 + s, 0, -1.6); casa.rotation.y = -0.12
    puerta.rotation.y = -1.25 * sua(u, 1.7, 2.5)
    const cerca = corta((u - 0.4) / 1.6), vx = 1 - (1 - cerca) * (1 - cerca)
    const baja = Math.max(0, 1 - Math.abs(u - 2.5) / 0.16)
    caja.position.set(-7.2 + vx * 7 + fin * -8, cerca < 1 ? Math.abs(Math.sin(u * 17)) * 0.025 : 0, 0.55)
    caja.rotation.set(0, -0.3, 0)
    cuerpo.scale.set(1 + baja * 0.06, 1 - baja * 0.1, 1 + baja * 0.06); cuerpo.position.y = H / 2 * cuerpo.scale.y
    cinta.visible = u < 2.7; cinta.scale.x = 1; cinta.position.x = 0
    abrir(sua(u, 2.75, 3.5))
    bolsas.forEach((b, i) => {
      const t = corta((u - 1.9 - i * 0.25) / 0.45), reb = Math.abs(Math.sin(corta((u - 2.35 - i * 0.25) / 0.35) * Math.PI)) * 0.14
      b.visible = t > 0
      b.position.set([1.6, 2.6][i] + fin * -8, 4.6 * (1 - t * t) + reb, [0.95, 0.7][i]); b.rotation.y = [-0.1, -0.28][i]
    })
    prods.forEach((p, i) => {
      const t = pop(u, 3.1 + i * 0.16, 0.8), v = i - 1.5
      p.visible = u > 3.1 + i * 0.16
      p.position.set(caja.position.x + v * 0.66 * t, 0.7 + t * (1.45 + (i % 2) * 0.5) + Math.sin(u * 1.8 + i) * 0.05, 0.5 + (i % 2 ? 0.28 : -0.1) * t)
      p.rotation.set(0, (i % 2 ? 0 : (1 - t) * 3) + Math.sin(u + i) * 0.16, -v * 0.1 * t); p.scale.setScalar(0.45 + 0.42 * t)
    })
    // Chapo suelta la caja y festeja brincando a un lado.
    const empX = caja.position.x - MEDIA - MANOS + 0.06, sale = sua(u, 2.5, 3.3)
    if (u < 2.1) empujando.ver(empX, 1.15, cerca < 1 ? u * 11 : 3)
    else festejando.ver(empX + sale * 0.5, 1.15 + sale * 0.75, u < 2.45 ? 0 : (u - 2.45) * 11)
    pisa((u < 2.1 ? empX : empX + sale * 0.5) - 0.1, 1.15 + sale * 0.75)
    confeti(u - 3.05)
  }

  // ---------- cámara y reloj ----------
  // Cada paso tiene su encuadre; el cambio se hace suave al entrar.
  const ACERCA = [0.9, 1.22, 1.22]
  let lejos = 1
  const encuadrar = (k, u) => {
    const de = ACERCA[(k + 2) % 3], z = (de + (ACERCA[k] - de) * sua(u, 0, 0.9)) * lejos
    cam.position.set(0, 1.9 + 1.5 * z, 11.4 * z); cam.lookAt(0, 1.9, 0)
  }
  const medir = () => {
    const w = el.clientWidth, h = el.clientHeight
    if (!w || !h) return
    r.setSize(w, h, false); cam.aspect = w / h
    lejos = Math.max(1, 1.06 / cam.aspect); cam.updateProjectionMatrix()
  }
  el.append(r.domElement)
  const ro = new ResizeObserver(() => { medir(); dibujar() }); ro.observe(el)

  const INI = [0, DUR[0], DUR[0] + DUR[1]], TOTAL = DUR[0] + DUR[1] + DUR[2]
  let t = 0, antes = 0, cuadro = 0, andandoYa = false, muestras = 0, suma = 0
  const donde = () => { const k = t >= INI[2] ? 2 : t >= INI[1] ? 1 : 0; return [k, t - INI[k]] }
  function dibujar() { const [k, u] = donde(); poner(k, u); encuadrar(k, u); r.render(escena, cam); alAvanzar(k, u / DUR[k]) }
  function ciclo(ahora) {
    cuadro = requestAnimationFrame(ciclo)
    const dt = antes ? (ahora - antes) / 1000 : 0
    antes = ahora
    t = (t + Math.min(0.06, dt)) % TOTAL
    dibujar()
    // Si el equipo va lento, primero se baja la calidad; si ni así, imagen fija.
    if (dt > 0 && dt < 1 && ++muestras > 12) suma += dt
    if (muestras === 72) {
      const prom = suma / 60; muestras = 0; suma = 0
      if (prom > 0.045) { if (ppp > 1) { ppp = ppp > 2 ? 2 : 1; r.setPixelRatio(ppp); medir() } else { pausar(); alIrLento() } }
    }
  }
  function pausar() { andandoYa = false; cancelAnimationFrame(cuadro) }
  medir(); dibujar()

  return {
    // Cada vez que se entra a la sección, la historia empieza desde el principio.
    iniciar() { if (andandoYa) return; andandoYa = true; t = 0; antes = 0; muestras = suma = 0; cuadro = requestAnimationFrame(ciclo) },
    pausar,
    irA(k) { t = INI[k]; antes = 0; if (!andandoYa) dibujar() },
    destruir() { pausar(); ro.disconnect(); basura.forEach((x) => x.dispose?.()); sol.shadow.dispose?.(); r.dispose(); r.domElement.remove() },
  }
}
