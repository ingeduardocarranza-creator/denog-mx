// Escena 3 de la portada: «Tres pasos y listo».
// Los textos viven aquí; la animación 3D está en pasos3d.js y la arranca
// pasos.js solo cuando la persona se acerca a esta sección.
const PASOS = [
  ['Pide por WhatsApp', 'Escríbenos lo que quieres o elígelo en el Mercadito.'],
  ['Denog compra y trae', 'Amazon, Walmart, Target, Costco, TJ Maxx, Ross y Marshalls.'],
  ['Te lo entregamos', 'Cada 15 días, con seguimiento en tu cuenta.'],
]

export const ESCENA3 = `<div class="wrap p3">
  <h2>Tres pasos y <span>listo</span></h2>
  <div class="p3e" id="p3e" aria-hidden="true"><img class="p3f" id="p3f" alt="" width="640" height="600"></div>
  <ol class="p3l">${PASOS.map(([t, d], i) => `
    <li><button type="button" data-paso="${i}" aria-current="${i === 0}"><s aria-hidden="true">${i + 1}</s><b>${t}</b><span>${d}</span><i><em></em></i></button></li>`).join('')}
  </ol>
</div>`
