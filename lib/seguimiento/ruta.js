// Ruta por calles entre dos puntos, como [[lng, lat], ...].
// Primero Google Directions (ya tenemos la llave en el servidor); si no
// responde, OSRM (gratis); si tampoco, devuelve null y el mapa dibuja recta.

function decodificar(poly) {
  const out = []
  let i = 0, lat = 0, lng = 0
  while (i < poly.length) {
    let b, shift = 0, res = 0
    do { b = poly.charCodeAt(i++) - 63; res |= (b & 31) << shift; shift += 5 } while (b >= 32)
    lat += res & 1 ? ~(res >> 1) : res >> 1
    shift = 0; res = 0
    do { b = poly.charCodeAt(i++) - 63; res |= (b & 31) << shift; shift += 5 } while (b >= 32)
    lng += res & 1 ? ~(res >> 1) : res >> 1
    out.push([lng / 1e5, lat / 1e5])
  }
  return out
}

async function google(o, d) {
  const key = process.env.GOOGLE_MAPS_API_KEY
  if (!key) return null
  try {
    const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${o.lat},${o.lng}&destination=${d.lat},${d.lng}&mode=driving&key=${key}`
    const r = await fetch(url, { cache: 'no-store' }).then((x) => x.json())
    // Se usan los pasos (calle por calle) y no el resumen, que corta esquinas.
    const pasos = r?.routes?.[0]?.legs?.[0]?.steps
    if (pasos?.length) {
      const pts = []
      for (const s of pasos) if (s?.polyline?.points) pts.push(...decodificar(s.polyline.points))
      if (pts.length > 1) return pts
    }
    const poly = r?.routes?.[0]?.overview_polyline?.points
    return poly ? decodificar(poly) : null
  } catch { return null }
}

async function osrm(o, d) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${o.lng},${o.lat};${d.lng},${d.lat}?overview=full&geometries=geojson`
    const r = await fetch(url, { cache: 'no-store' }).then((x) => x.json())
    return r?.routes?.[0]?.geometry?.coordinates || null
  } catch { return null }
}

const cache = new Map() // clave -> { t, ruta }

export async function obtenerRuta(origen, destino) {
  const clave = [origen.lat, origen.lng, destino.lat, destino.lng].map((n) => n.toFixed(4)).join(',')
  const c = cache.get(clave)
  if (c && Date.now() - c.t < 40000) return c.ruta
  const ruta = (await google(origen, destino)) || (await osrm(origen, destino))
  cache.set(clave, { t: Date.now(), ruta })
  if (cache.size > 200) cache.delete(cache.keys().next().value)
  return ruta
}
