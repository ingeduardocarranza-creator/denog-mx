// Números de la pestaña Análisis. Recibe los renglones ya leídos y no toca la
// base, para poder probarlo aparte.
//
// Fechas: las ventas vienen en UTC y se pasan a hora de Hermosillo (UTC−7, sin
// horario de verano). La bitácora YA guarda hora de Hermosillo: no se mueve.

const DIA = 86400000;
const num = (n) => Number(n) || 0;
const local = (iso) => new Date(new Date(iso).getTime() - 7 * 3600000).toISOString();
export const NOMBRE_MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

// Cuándo se dio de alta cada artículo. La tabla no guarda esa fecha: se toma la
// más vieja entre la hora de su foto y su primer movimiento, y como los números
// de artículo van en orden, ninguno puede ser más nuevo que los que le siguen.
function fechasDeAlta(productos, movs) {
  const alta = new Map();
  let tope = Infinity;
  for (const p of [...productos].sort((a, b) => b.id - a.id)) {
    const foto = String(p.imagen_url || '').match(/(1[67]\d{11})/)?.[1];
    const primero = movs.get(String(p.id))?.[0];
    tope = Math.min(tope, foto ? Number(foto) - 7 * 3600000 : Infinity, primero ? Date.parse(`${primero.cuando}Z`) : Infinity);
    alta.set(p.id, tope);
  }
  return alta;
}

export function calcularAnalisis({ productos, ventas, bitacora, ahora = new Date() }) {
  const hoy = local(ahora);
  const corte = Date.parse(hoy) - 90 * DIA; // en hora local
  const aprobados = productos.filter((p) => !p.pendiente_aprobacion);
  const enVenta = aprobados.filter((p) => p.activo && num(p.stock) > 0);

  // Movimientos de piezas por artículo, del más viejo al más nuevo.
  const movs = new Map();
  for (const b of [...bitacora].sort((a, c) => a.id - c.id)) {
    const antes = b.antes?.stock, despues = b.despues?.stock;
    if (antes == null || despues == null || num(antes) === num(despues)) continue;
    const m = { cuando: String(b.ocurrio_en).replace(' ', 'T').slice(0, 19), antes: num(antes), despues: num(despues), costo: num(b.despues?.costo) };
    if (!movs.has(String(b.registro_id))) movs.set(String(b.registro_id), []);
    movs.get(String(b.registro_id)).push(m);
  }
  const alta = fechasDeAlta(productos, movs);

  // Mercancía de hoy: lo que costó y lo que dejaría.
  const conCosto = enVenta.filter((p) => num(p.costo) > 0);
  const sinCosto = enVenta.filter((p) => !(num(p.costo) > 0));
  const cat = {};
  const deCat = (c) => (cat[c || 'Sin categoría'] ||= { nombre: c || 'Sin categoría', invertido: 0, venta: 0, ganancia90: 0 });
  for (const p of conCosto) {
    deCat(p.categoria).invertido += num(p.costo) * num(p.stock);
    deCat(p.categoria).venta += num(p.precio_venta) * num(p.stock);
  }
  const suma = (l, f) => l.reduce((n, x) => n + f(x), 0);
  const mercancia = {
    invertido: suma(conCosto, (p) => num(p.costo) * num(p.stock)),
    venta: suma(conCosto, (p) => num(p.precio_venta) * num(p.stock)),
    piezas: suma(conCosto, (p) => num(p.stock)),
    sinCosto: { n: sinCosto.length, venta: suma(sinCosto, (p) => num(p.precio_venta) * num(p.stock)) },
  };

  // Ventas.
  const catDe = new Map(productos.map((p) => [p.id, p.categoria]));
  const meses = {};
  const vend = new Map(); // artículo → { piezas, ganancia } en 90 días
  const porDia = {};
  const porHora = Array(24).fill(0);
  for (const v of ventas) {
    const f = local(v.creado_en);
    const total = num(v.precio_unitario) * num(v.cantidad);
    const gana = v.costo_unitario == null ? 0 : (num(v.precio_unitario) - num(v.costo_unitario)) * num(v.cantidad);
    const m = (meses[f.slice(0, 7)] ||= { venta: 0, ganancia: 0, tickets: new Set(), dias: new Set(), porMonto: 0, nPorMonto: 0 });
    m.venta += total;
    m.ganancia += gana;
    m.tickets.add(v.transaccion_id || v.pago_id || v.id);
    m.dias.add(f.slice(0, 10));
    if (v.producto_id == null) { m.porMonto += total; m.nPorMonto += 1; }
    if (Date.parse(f) < corte) continue;
    porDia[f.slice(0, 10)] = (porDia[f.slice(0, 10)] || 0) + total;
    porHora[Number(f.slice(11, 13))] += total;
    if (v.producto_id != null) {
      const x = vend.get(v.producto_id) || { piezas: 0, ganancia: 0 };
      x.piezas += num(v.cantidad);
      x.ganancia += gana;
      vend.set(v.producto_id, x);
      deCat(catDe.get(v.producto_id) || v.categoria).ganancia90 += gana;
    }
  }

  // Compras y salidas a costo. Es un cálculo: piezas iniciales y subidas de
  // piezas por su costo. Lo registrado con la pantalla nueva queda exacto.
  const compras = {}, salidas = {};
  for (const p of aprobados) {
    const l = movs.get(String(p.id)) || [];
    const iniciales = l.length ? l[0].antes : num(p.stock);
    const f = alta.get(p.id);
    if (Number.isFinite(f) && iniciales > 0) {
      const k = new Date(f).toISOString().slice(0, 7);
      compras[k] = (compras[k] || 0) + iniciales * num(p.costo);
    }
    for (const m of l) {
      const k = m.cuando.slice(0, 7), dif = (m.despues - m.antes) * (m.costo || num(p.costo));
      if (dif > 0) compras[k] = (compras[k] || 0) + dif; else salidas[k] = (salidas[k] || 0) - dif;
    }
  }

  const listaMeses = Object.keys(meses).sort().slice(-6).map((k) => ({
    clave: k, nombre: NOMBRE_MES[Number(k.slice(5)) - 1], venta: meses[k].venta, ganancia: meses[k].ganancia,
    ventas: meses[k].tickets.size, dias: meses[k].dias.size, porMonto: meses[k].porMonto, nPorMonto: meses[k].nPorMonto,
    compras: compras[k] || 0, salidas: salidas[k] || 0,
  }));

  // Días y horas (promedio por día abierto).
  const sem = DIAS.map((d) => ({ dia: d, total: 0, n: 0 }));
  for (const [d, t] of Object.entries(porDia)) { const s = sem[new Date(`${d}T12:00:00Z`).getUTCDay()]; s.total += t; s.n += 1; }
  const dias = [...sem.slice(1), sem[0]].filter((s) => s.n).map((s) => ({ dia: s.dia, promedio: s.total / s.n }));
  const total90 = suma(porHora, (x) => x);
  let pico = null;
  for (let h = 0; h <= 21; h++) {
    const t = porHora[h] + porHora[h + 1] + porHora[h + 2];
    if (total90 > 0 && (!pico || t > pico.total)) pico = { desde: h, hasta: h + 3, total: t, pct: Math.round((t / total90) * 100) };
  }

  const ficha = (p) => ({
    id: p.id, nombre: p.nombre, foto: p.imagen_url || null, stock: num(p.stock), costo: num(p.costo), precio: num(p.precio_venta), vendidas: vend.get(p.id)?.piezas || 0,
  });
  const activos = aprobados.filter((p) => p.activo);

  // Se venden y ya casi no hay.
  const comprar = activos
    .filter((p) => (vend.get(p.id)?.piezas || 0) >= 2 && num(p.stock) <= 1)
    .sort((a, b) => vend.get(b.id).ganancia - vend.get(a.id).ganancia)
    .map((p) => ({ ...ficha(p), compra: Math.max(1, Math.ceil(vend.get(p.id).piezas / 2) - num(p.stock)) }));

  // No se han vendido y ya llevan tres meses en la tienda.
  const parado = enVenta
    .filter((p) => !vend.has(p.id) && num(p.costo) > 0 && alta.get(p.id) < corte)
    .sort((a, b) => num(b.costo) * num(b.stock) - num(a.costo) * num(a.stock))
    .map(ficha);

  // Se venden, pero hay para más de cinco meses.
  const exceso = enVenta
    .filter((p) => vend.has(p.id) && num(p.stock) >= 6 && (num(p.stock) / vend.get(p.id).piezas) * 3 >= 5)
    .sort((a, b) => num(b.costo) * num(b.stock) - num(a.costo) * num(a.stock))
    .slice(0, 5)
    .map((p) => ({ ...ficha(p), meses: Math.round((num(p.stock) / vend.get(p.id).piezas) * 3) }));

  // Dejan menos del 30%.
  const precios = conCosto
    .filter((p) => num(p.precio_venta) > 0 && (num(p.precio_venta) - num(p.costo)) / num(p.precio_venta) < 0.3)
    .sort((a, b) => num(a.precio_venta) / num(a.costo) - num(b.precio_venta) / num(b.costo))
    .map((p) => ({ ...ficha(p), sugerido: Math.ceil(num(p.costo) / 0.6 / 5) * 5 }));

  const categorias = Object.values(cat)
    .filter((c) => c.invertido > 0)
    .map((c) => ({ ...c, rinde: Math.round((c.ganancia90 / c.invertido) * 100) }));

  return {
    hoy: hoy.slice(0, 10), mercancia, meses: listaMeses, dias, pico, comprar, parado, exceso, precios, categorias,
    diasPorMes: Math.max(1, Math.round(Object.keys(porDia).length / 3)),
  };
}
