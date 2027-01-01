// Controla la escena 3: carga el 3D cuando hace falta, marca el paso activo y
// deja saltar a cualquiera de los tres. Si el equipo no puede con el 3D, o la
// persona pidió menos movimiento, se queda con una imagen fija de cada paso.
const B = '/assets/portada/pasos/'
const SEG_FIJO = 5

export function iniciarPasos() {
  const s3 = document.getElementById('s3'), s2 = document.getElementById('s2')
  const caja = document.getElementById('p3e'), foto = document.getElementById('p3f')
  if (!s3 || !caja || !foto) return () => {}
  const botones = [...s3.querySelectorAll('[data-paso]')]
  const barras = botones.map((b) => b.querySelector('em'))
  const reduce = window.matchMedia('(prefers-reduced-motion:reduce)').matches
  let motor = null, pidiendo = false, muerto = false, paso = -1, reloj = null

  const marcar = (k, avance) => {
    if (k !== paso) {
      paso = k
      botones.forEach((b, i) => b.setAttribute('aria-current', i === k))
      if (!motor) foto.src = `${B}paso${k + 1}.webp`
    }
    barras.forEach((b, i) => { b.style.transform = `scaleX(${i === k ? avance : 0})` })
  }

  // ---- Respaldo: imagen fija que cambia sola (o solo al tocar, con menos movimiento)
  const fijo = (k) => {
    clearInterval(reloj)
    marcar(k, 1)
    if (!reduce && !muerto && s3.classList.contains('in')) reloj = setInterval(() => marcar((paso + 1) % 3, 1), SEG_FIJO * 1000)
  }
  const aFijo = () => {
    motor?.destruir(); motor = null
    caja.classList.remove('vivo')
    const k = Math.max(0, paso); paso = -1
    fijo(k)
  }

  const cargar = async () => {
    if (pidiendo || reduce) return
    pidiendo = true
    try {
      const { crearPasos3D } = await import('./pasos3d')
      if (muerto) return
      const m = await crearPasos3D(caja, { base: B, alAvanzar: marcar, alIrLento: aFijo })
      if (muerto) { m.destruir(); return }
      clearInterval(reloj)
      motor = m
      caja.classList.add('vivo')
      if (s3.classList.contains('in')) motor.iniciar()
    } catch (e) {
      console.warn('Escena 3D no disponible; se queda la imagen fija.', e)
    }
  }

  // motor.js pone la clase «in» a la escena que se está viendo.
  let dentro = false
  const revisar = () => {
    if (s2?.classList.contains('in') || s3.classList.contains('in')) cargar()
    const ahora = s3.classList.contains('in')
    if (ahora === dentro) return
    dentro = ahora
    if (motor) { if (ahora) motor.iniciar(); else motor.pausar() }
    else if (ahora) fijo(0)
    else clearInterval(reloj)
  }
  const ojo = new MutationObserver(revisar)
  ojo.observe(s3, { attributes: true, attributeFilter: ['class'] })
  if (s2) ojo.observe(s2, { attributes: true, attributeFilter: ['class'] })

  const tocar = (e) => {
    const b = e.target.closest('[data-paso]')
    if (!b) return
    const k = Number(b.dataset.paso)
    if (motor) motor.irA(k); else fijo(k)
  }
  s3.addEventListener('click', tocar)
  marcar(0, 0)
  revisar()

  return () => {
    muerto = true
    ojo.disconnect(); clearInterval(reloj)
    s3.removeEventListener('click', tocar)
    motor?.destruir(); motor = null
  }
}
