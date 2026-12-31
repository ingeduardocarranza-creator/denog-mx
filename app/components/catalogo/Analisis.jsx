'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/catalogo/api';
import { piezas, redondo } from '@/lib/catalogo/costo';
import { Foto } from './Piezas';

const VENTA = '#d07a58', GANA = '#007a52', COMPRA = '#2f69b0';
const LISTA = 'catalogo_por_comprar';
const DIA = { Lun: 'El lunes', Mar: 'El martes', Mié: 'El miércoles', Jue: 'El jueves', Vie: 'El viernes', Sáb: 'El sábado', Dom: 'El domingo' };
const LARGO = { Ene: 'Enero', Feb: 'Febrero', Mar: 'Marzo', Abr: 'Abril', May: 'Mayo', Jun: 'Junio', Jul: 'Julio', Ago: 'Agosto', Sep: 'Septiembre', Oct: 'Octubre', Nov: 'Noviembre', Dic: 'Diciembre' };
const hora = (h) => (h % 12 === 0 ? 12 : h % 12);
const parte = (h) => (h < 12 ? 'de la mañana' : h < 19 ? 'de la tarde' : 'de la noche');
const miles = (n) => (n >= 950 ? `${Math.round(n / 1000)} mil` : redondo(n));

const Seccion = ({ titulo, detalle, children }) => (
  <section className="pv-vidrio ct-an"><h2>{titulo}</h2><div className="ct-an-s">{detalle}</div>{children}</section>
);
const Leyenda = ({ color, children }) => <span className="ct-ley" style={{ '--c': color }}>{children}</span>;
const Cifra = ({ titulo, valor, detalle }) => <div><span>{titulo}</span><b>{valor}</b><small>{detalle}</small></div>;

// Barras de dos series por mes.
function Barras({ meses, segunda, color, etiquetaSegunda, frase }) {
  const max = Math.max(1, ...meses.flatMap((m) => [m.venta, m[segunda]]));
  return (
    <div className="ct-cols">
      {meses.map((m) => (
        <div key={m.clave} className="ct-colm" tabIndex={0} data-tip={frase(m)}>
          <div className="ct-par">
            <i style={{ height: `${(Math.max(0, m.venta) / max) * 100}%`, background: VENTA }}><em>{miles(m.venta)}</em></i>
            <i style={{ height: `${(Math.max(0, m[segunda]) / max) * 100}%`, background: color }}>{etiquetaSegunda && <em>{miles(m[segunda])}</em>}</i>
          </div>
          <span>{m.nombre}</span>
        </div>
      ))}
    </div>
  );
}

// Empieza con 8 renglones y se abre completa.
function Lista({ items, children, ...resto }) {
  const [todos, setTodos] = useState(false);
  return (
    <div className="ct-alist" {...resto}>
      {(todos ? items : items.slice(0, 8)).map(children)}
      {items.length > 8 && <button type="button" className="ct-liga" onClick={() => setTodos(!todos)}>{todos ? 'Ver menos' : `Ver los ${items.length}`}</button>}
    </div>
  );
}

function Gastos({ gastos, mes, diasPorMes, onGuardar }) {
  const [g, setG] = useState({ renta: '', sueldos: '', luz: '', otros: '', ...gastos });
  const [estado, setEstado] = useState('');
  const total = ['renta', 'sueldos', 'luz', 'otros'].reduce((n, k) => n + (Number(g[k]) || 0), 0);
  const cambio = ['renta', 'sueldos', 'luz', 'otros'].some((k) => (Number(g[k]) || 0) !== (Number(gastos?.[k]) || 0));
  const queda = mes.ganancia - total;
  const deCada = mes.venta > 0 ? mes.ganancia / mes.venta : 0;
  const meta = deCada > 0 ? total / deCada / diasPorMes : 0;
  const alDia = mes.dias ? mes.venta / mes.dias : 0;
  const guardar = async () => {
    setEstado('Guardando…');
    try { await onGuardar(g); setEstado(''); } catch (e) { setEstado(e.message); }
  };
  return (
    <Seccion titulo="Lo que de verdad te queda" detalle="Pones tus gastos una vez y se repiten cada mes. Solo cambias el que suba o baje.">
      <div className="ct-gastos">
        {[['renta', 'Renta'], ['sueldos', 'Sueldos'], ['luz', 'Luz, agua e internet'], ['otros', 'Otros']].map(([k, n]) => (
          <label key={k} className="ct-ec">{n}, al mes<input type="number" inputMode="numeric" min="0" placeholder="0" value={g[k]} onChange={(e) => setG({ ...g, [k]: e.target.value })} /></label>
        ))}
      </div>
      {cambio && <button type="button" className="pv-btn" style={{ marginBottom: 16 }} onClick={guardar}>Guardar mis gastos</button>}
      {estado && <p role="status" className="pv-suave">{estado}</p>}
      {total > 0 ? (
        <>
          <div className="ct-suma">
            <div><span>Ganaste en ventas</span><b>{redondo(mes.ganancia)}</b><small>{LARGO[mes.nombre]}, ya sin el costo</small></div><em>−</em>
            <div><span>Gastos del mes</span><b>{redondo(total)}</b><small>Lo que pusiste arriba</small></div><em>=</em>
            <div><span>{queda >= 0 ? 'Te quedó de verdad' : 'Te faltó'}</span><b className={queda >= 0 ? 'ct-verde' : 'ct-rojo'}>{redondo(Math.abs(queda))}</b><small>{queda >= 0 ? 'Esto sí es tuyo' : 'No alcanzó para los gastos'}</small></div>
          </div>
          {meta > 0 && <p className="ct-meta">Para no perder necesitas vender <b>{redondo(meta)} al día</b>. En {LARGO[mes.nombre].toLowerCase()} vendiste {redondo(alDia)} al día{alDia >= meta ? ', vas arriba.' : ', te falta.'}</p>}
        </>
      ) : <p className="ct-ejem">Escribe tus gastos y aquí te dice cuánto te queda libre y cuánto necesitas vender al día.</p>}
      <p className="ct-nota">Si los encargos también usan el local, pon solo la parte que le toca a la tienda.</p>
    </Seccion>
  );
}

function ComoVoy({ d, mes, antes, irA, onGastos }) {
  const { mercancia: m } = d;
  const util = m.venta - m.invertido;
  const cats = [...d.categorias].sort((a, b) => b.invertido - a.invertido);
  const mayor = Math.max(1, ...cats.map((c) => c.venta));
  const mejor = d.dias.reduce((a, b) => (!a || b.promedio > a.promedio ? b : a), null);
  const veces = antes?.venta > 0 ? mes.venta / antes.venta : null;
  const nombre = LARGO[mes.nombre];
  const enCurso = mes.clave === d.hoy.slice(0, 7);
  const titulo = veces == null ? `Así va ${nombre.toLowerCase()}`
    : veces >= 1.05 ? `En ${nombre.toLowerCase()} vendiste ${veces >= 1.9 ? `${veces.toFixed(1).replace('.0', '')} veces lo de` : `${Math.round((veces - 1) * 100)}% más que en`} ${LARGO[antes.nombre].toLowerCase()}`
    : veces <= 0.95 ? `En ${nombre.toLowerCase()} ${enCurso ? 'llevas' : 'vendiste'} ${Math.round((1 - veces) * 100)}% menos que en ${LARGO[antes.nombre].toLowerCase()}`
    : `${nombre} va igual que ${LARGO[antes.nombre].toLowerCase()}`;
  const parado = d.parado.reduce((n, p) => n + p.costo * p.stock, 0);
  const hacer = [
    d.comprar.length && ['comprar', `Surte ${d.comprar.length} ${d.comprar.length === 1 ? 'artículo que sí se vende' : 'artículos que sí se venden'}`, 'Se vendieron 2 o más en 3 meses y te queda 1 o ninguno'],
    d.parado.length && ['parado', `Mueve ${redondo(parado)} que están parados`, `${d.parado.length} artículos no han vendido nada en 3 meses`],
    d.precios.length && ['deja', `Revisa ${d.precios.length} ${d.precios.length === 1 ? 'precio que te deja' : 'precios que te dejan'} muy poco`, 'Dejan menos de $30 de cada $100'],
    mes.nPorMonto > 0 && ['', 'Elige el artículo al cobrar, no solo el monto', `${mes.nPorMonto} ventas de ${nombre.toLowerCase()} (${redondo(mes.porMonto)}) se cobraron por monto: no bajan piezas ni dicen qué se vendió`],
  ].filter(Boolean);
  return (
    <>
      <Seccion titulo={`Tienes ${redondo(m.invertido)} invertidos en mercancía`} detalle={`Lo que hay hoy en la tienda. Si vendes todo a su precio, te quedan ${redondo(util)} de utilidad.`}>
        <div className="ct-suma">
          <div><span><i style={{ background: VENTA }} />Dinero invertido</span><b>{redondo(m.invertido)}</b><small>Lo que te costó</small></div><em>+</em>
          <div><span><i style={{ background: GANA }} />Utilidad por ganar</span><b className="ct-verde">{redondo(util)}</b><small>De cada $100 te quedan ${m.venta ? Math.round((util / m.venta) * 100) : 0}</small></div><em>=</em>
          <div><span>Si vendes todo</span><b>{redondo(m.venta)}</b><small>{piezas(m.piezas)} a su precio</small></div>
        </div>
        <div className="ct-partes" aria-hidden><i style={{ flex: Math.max(1, m.invertido), background: VENTA }} /><i style={{ flex: Math.max(1, util), background: GANA }} /></div>
        <details className="ct-porcat">
          <summary>Ver por categoría</summary>
          <div className="ct-mc ct-cab"><span>Categoría</span><span /><span>Invertido</span><span>Utilidad</span></div>
          {cats.map((c) => (
            <div key={c.nombre} className="ct-mc"><span>{c.nombre}</span><div><i style={{ width: `${(c.invertido / mayor) * 100}%`, background: VENTA }} /><i style={{ width: `${(Math.max(0, c.venta - c.invertido) / mayor) * 100}%`, background: GANA }} /></div><b>{redondo(c.invertido)}</b><b className="ct-verde">{redondo(c.venta - c.invertido)}</b></div>
          ))}
        </details>
        {m.sinCosto.n > 0 && <p className="ct-nota">No entran {m.sinCosto.n} {m.sinCosto.n === 1 ? 'artículo' : 'artículos'} sin costo capturado, que suman {redondo(m.sinCosto.venta)} a precio de venta. Están en «Por completar».</p>}
      </Seccion>
      <Seccion titulo={titulo} detalle={`${enCurso ? `Lo que va de ${nombre.toLowerCase()}` : `Todo ${nombre.toLowerCase()}`}, solo la tienda. Los encargos no entran aquí.`}>
        <div className="ct-cifras">
          <Cifra titulo="Vendiste" valor={redondo(mes.venta)} detalle={antes ? `${LARGO[antes.nombre]}: ${redondo(antes.venta)}` : ''} />
          <Cifra titulo="Ganaste" valor={redondo(mes.ganancia)} detalle={antes ? `${LARGO[antes.nombre]}: ${redondo(antes.ganancia)}` : ''} />
          <Cifra titulo="De cada $100 te quedan" valor={`$${mes.venta ? Math.round((mes.ganancia / mes.venta) * 100) : 0}`} detalle="Antes de renta y sueldos" />
          <Cifra titulo="Compra promedio" valor={redondo(mes.ventas ? mes.venta / mes.ventas : 0)} detalle={`${mes.ventas} ventas en el mes`} />
        </div>
      </Seccion>
      <Gastos key={JSON.stringify(d.gastos)} gastos={d.gastos} mes={mes} diasPorMes={d.diasPorMes} onGuardar={onGastos} />
      <div className="ct-an-dos">
        <Seccion titulo="Ventas y ganancia por mes" detalle={<><Leyenda color={VENTA}>Vendiste</Leyenda><Leyenda color={GANA}>Ganaste</Leyenda></>}>
          <Barras meses={d.meses} segunda="ganancia" color={GANA} frase={(x) => `${LARGO[x.nombre]}: vendiste ${redondo(x.venta)}, ganaste ${redondo(x.ganancia)}`} />
        </Seccion>
        {mejor && (
          <Seccion titulo={`${DIA[mejor.dia]} es tu mejor día`} detalle="Venta promedio por día abierto, últimos 3 meses">
            <div className="ct-hor">{d.dias.map((x) => <div key={x.dia} className="ct-hf"><span>{x.dia}</span><div><i style={{ width: `${(x.promedio / mejor.promedio) * 100}%`, background: x === mejor ? '#a8402a' : '#dfa78f' }} /></div><b>{redondo(x.promedio)}</b></div>)}</div>
            {d.pico && <p className="ct-nota">De {hora(d.pico.desde)} a {hora(d.pico.hasta)} {parte(d.pico.hasta - 1)} entra el {d.pico.pct}% de la venta: es la hora para tener a alguien más en mostrador.</p>}
          </Seccion>
        )}
      </div>
      {hacer.length > 0 && (
        <Seccion titulo="Qué hacer ahora" detalle="Ordenado por lo que más te conviene">
          <div className="ct-hacer">{hacer.map(([k, t, s], i) => <button key={t} type="button" disabled={!k} onClick={() => irA(k)}><b>{i + 1}</b><span>{t}<small>{s}</small></span>{k && <u>Ver</u>}</button>)}</div>
        </Seccion>
      )}
    </>
  );
}

function QueComprar({ d, mes, onAbrir, avisar }) {
  const [lista, setLista] = useState(() => { try { return JSON.parse(localStorage.getItem(LISTA)) || []; } catch { return []; } });
  const guardar = (l) => { setLista(l); try { localStorage.setItem(LISTA, JSON.stringify(l)); } catch {} };
  const elegidos = d.comprar.filter((p) => lista.includes(p.id));
  const falta = mes.salidas - mes.compras;
  const nombre = LARGO[mes.nombre].toLowerCase();
  const copiar = async () => {
    const texto = `Por comprar para la tienda:\n${elegidos.map((p) => `• ${p.compra} × ${p.nombre}`).join('\n')}`;
    try { await navigator.clipboard.writeText(texto); avisar('Lista copiada. Pégala en WhatsApp o en tus notas.'); } catch { avisar('Tu navegador no dejó copiarla.', true); }
  };
  return (
    <>
      <Seccion titulo={falta > 500 ? `En ${nombre} salió más mercancía de la que repusiste` : falta < -500 ? `En ${nombre} compraste más de lo que salió` : `En ${nombre} repusiste lo que vendiste`} detalle={<><Leyenda color={VENTA}>Vendiste</Leyenda><Leyenda color={COMPRA}>Compraste</Leyenda></>}>
        <div className="ct-cv">
          <Barras meses={d.meses.slice(-3)} segunda="compras" color={COMPRA} etiquetaSegunda frase={(x) => `${LARGO[x.nombre]}: vendiste ${redondo(x.venta)}, compraste cerca de ${redondo(x.compras)}`} />
          <div className="ct-repo">
            <div><span>Salió mercancía que te costó</span><b>{redondo(mes.salidas)}</b></div>
            <div><span>Compraste mercancía por</span><b>{redondo(mes.compras)}</b></div>
            <div className="ct-tot"><span>{falta > 0 ? 'Te falta reponer' : 'Compraste de más'}</span><b>{redondo(Math.abs(falta))}</b><small>{falta > 0 ? `Con eso quedas igual que al empezar ${nombre}. Gástalo en los artículos de abajo, no en lo que está parado.` : 'Antes de comprar otra cosa, dale salida a lo que ya tienes.'}</small></div>
          </div>
        </div>
        <p className="ct-nota">Las compras son un cálculo con el historial de tu Catálogo, a su costo. Lo que registres desde esta pantalla ya queda exacto.</p>
      </Seccion>
      <Seccion titulo={d.comprar.length ? 'Estos se venden y ya casi no te quedan' : 'No hay nada urgente por surtir'} detalle={`${d.comprar.length} ${d.comprar.length === 1 ? 'artículo vendió' : 'artículos vendieron'} 2 o más piezas en 3 meses y te queda 1 o ninguna. Van primero los que más ganancia dejaron.`}>
        {elegidos.length > 0 && <div className="ct-milista"><b>Tu lista: {elegidos.length}</b><button type="button" className="pv-btn" onClick={copiar}>Copiar la lista</button><button type="button" className="ct-liga" onClick={() => guardar([])}>Vaciar</button></div>}
        <Lista items={d.comprar}>
          {(p) => { const en = lista.includes(p.id); return (
            <div key={p.id} className="ct-af"><div className="ct-ft"><Foto url={p.foto} /></div><button type="button" className="ct-tx" onClick={() => onAbrir(p.id)}><b>{p.nombre}</b><span>Vendiste {p.vendidas} · {p.stock ? 'queda 1' : 'ya no hay'}</span></button>
              <div className="ct-dato"><span>Ganas</span><b>{p.costo ? redondo(p.precio - p.costo) : 'Sin costo'}</b></div><div className="ct-dato"><span>Compra</span><b>{p.compra}</b></div>
              <button type="button" className={en ? 'pv-btn' : 'pv-claro'} aria-pressed={en} onClick={() => guardar(en ? lista.filter((x) => x !== p.id) : [...lista, p.id])}>{en ? 'En la lista' : 'A la lista'}</button></div>
          ); }}
        </Lista>
        <p className="ct-nota">«Compra» es lo que alcanza para mes y medio al ritmo que se vendió.</p>
      </Seccion>
    </>
  );
}

function Parado({ d, onAbrir }) {
  const total = d.parado.reduce((n, p) => n + p.costo * p.stock, 0);
  return (
    <>
      <Seccion titulo={d.parado.length ? `${redondo(total)} en ${d.parado.length} artículos que no se han vendido` : 'No tienes dinero parado'} detalle="Llevan 3 meses o más en la tienda sin venderse. Van primero los que más dinero detienen.">
        <Lista items={d.parado}>
          {(p) => { const r = Math.round(p.precio * 0.8); return (
            <div key={p.id} className="ct-af"><div className="ct-ft"><Foto url={p.foto} /></div><button type="button" className="ct-tx" onClick={() => onAbrir(p.id)}><b>{p.nombre}</b><span>{piezas(p.stock)} a {redondo(p.precio)}</span></button>
              <div className="ct-dato"><span>Parado</span><b>{redondo(p.stock * p.costo)}</b></div><div className="ct-dato"><span>Con 20% menos</span><b>{redondo(r)}</b><small>{r > p.costo ? `aún ganas ${redondo(r - p.costo)}` : 'ya no ganas'}</small></div>
              <button type="button" className="pv-claro" onClick={() => onAbrir(p.id, r)}>Bajar precio</button></div>
          ); }}
        </Lista>
        {d.parado.length > 0 && <p className="ct-nota">Al tocar «Bajar precio» se abre el artículo con el precio nuevo y tú decides si lo guardas. Puede haber alguno que sí se vendió pero se cobró solo por monto.</p>}
      </Seccion>
      {d.exceso.length > 0 && (
        <Seccion titulo="De estos ya no compres por ahora" detalle="Se venden, pero tienes para muchos meses">
          <Lista items={d.exceso}>{(p) => (
            <div key={p.id} className="ct-af"><div className="ct-ft"><Foto url={p.foto} /></div><div className="ct-tx"><b>{p.nombre}</b><span>{piezas(p.stock)} · vendiste {p.vendidas} en 3 meses</span></div>
              <div className="ct-dato"><span>Invertido</span><b>{redondo(p.stock * p.costo)}</b></div><div className="ct-dato"><span>Te alcanza</span><b>{p.meses} meses</b></div><button type="button" className="pv-claro" onClick={() => onAbrir(p.id)}>Ver</button></div>
          )}</Lista>
        </Seccion>
      )}
    </>
  );
}

function QueDeja({ d, onAbrir }) {
  const cats = [...d.categorias].filter((c) => c.invertido >= 100).sort((a, b) => b.rinde - a.rinde);
  const max = Math.max(1, ...cats.map((c) => c.rinde));
  return (
    <>
      <Seccion titulo={cats.length > 1 ? `${cats[0].nombre} es lo que más te deja` : 'Lo que deja cada categoría'} detalle="Por cada $100 que hoy tienes invertidos en cada categoría, esto ganaste en 3 meses.">
        <div className="ct-hor ct-cat3">{cats.map((c) => {
          const [t, k] = c.rinde >= 100 ? ['Compra más', GANA] : c.rinde >= 40 ? ['Va bien', '#54483d'] : ['Compra menos', '#a3241b'];
          return <div key={c.nombre} className="ct-hf" tabIndex={0} data-tip={`${c.nombre}: ganaste ${redondo(c.ganancia90)} con ${redondo(c.invertido)} invertidos`}><span>{c.nombre}</span><div><i style={{ width: `${Math.max((Math.max(0, c.rinde) / max) * 100, 0.6)}%`, background: '#a8402a' }} /></div><b>{redondo(c.rinde)}</b><strong style={{ color: k }}>{t}</strong></div>;
        })}</div>
      </Seccion>
      <Seccion titulo={d.precios.length ? 'Precios que te dejan muy poco' : 'Ningún precio te deja muy poco'} detalle={`${d.precios.length} ${d.precios.length === 1 ? 'artículo deja' : 'artículos dejan'} menos del 30%. Al lado, el precio para ganar 40%.`}>
        <Lista items={d.precios}>{(p) => (
          <div key={p.id} className="ct-af ct-sin"><button type="button" className="ct-tx" onClick={() => onAbrir(p.id)}><b>{p.nombre}</b><span>{piezas(p.stock)} · te costó {redondo(p.costo)}</span></button>
            <div className="ct-dato"><span>Hoy</span><b>{redondo(p.precio)}</b><small>{p.precio - p.costo >= 1 ? `ganas ${redondo(p.precio - p.costo)}` : p.precio - p.costo <= -1 ? `pierdes ${redondo(p.costo - p.precio)}` : 'no ganas nada'}</small></div>
            <div className="ct-dato"><span>Sugerido</span><b>{redondo(p.sugerido)}</b></div><button type="button" className="pv-claro" onClick={() => onAbrir(p.id, p.sugerido)}>Cambiar</button></div>
        )}</Lista>
      </Seccion>
    </>
  );
}

export default function Analisis({ version, onAbrir, avisar }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [secc, setSecc] = useState('voy');
  const [clave, setClave] = useState(null);
  const [tip, setTip] = useState(null);

  const cargar = useCallback(() => api('GET', null, '/analisis').then((r) => { setD(r); setError(''); }).catch((e) => setError(e.message)), []);
  useEffect(() => { cargar(); }, [cargar, version]);

  if (error && !d) return <section className="pv-vidrio ct-nada"><p className="ct-h2">{error}</p><div className="ct-opciones"><button type="button" className="pv-claro" onClick={cargar}>Intentar otra vez</button></div></section>;
  if (!d) return <section className="pv-vidrio ct-nada"><p>Sacando cuentas…</p></section>;

  // Los primeros días del mes casi no dicen nada: se abre en el mes pasado.
  const actual = d.hoy.slice(0, 7);
  const meses = d.meses.slice(-3);
  const inicial = Number(d.hoy.slice(8)) >= 10 ? meses.at(-1) : meses.filter((m) => m.clave !== actual).at(-1) || meses.at(-1);
  const mes = d.meses.find((m) => m.clave === clave) || inicial;
  if (!mes) return <section className="pv-vidrio ct-nada"><p>Todavía no hay ventas para sacar cuentas.</p></section>;
  const antes = d.meses[d.meses.indexOf(mes) - 1];
  const parado = d.parado.reduce((n, p) => n + p.costo * p.stock, 0);
  const secciones = [
    ['voy', 'Cómo voy', redondo(mes.venta), `vendidos en ${LARGO[mes.nombre].toLowerCase()}`],
    ['comprar', 'Qué comprar', d.comprar.length, 'se venden y ya casi no hay'],
    ['parado', 'Dinero parado', redondo(parado), 'sin vender en 3 meses'],
    ['deja', 'Qué deja más', d.precios.length, d.precios.length === 1 ? 'precio por revisar' : 'precios por revisar'],
  ];
  const conTip = (e) => {
    const t = e.target.closest?.('[data-tip]');
    if (!t) return setTip(null);
    const r = t.getBoundingClientRect();
    setTip({ texto: t.dataset.tip, x: Math.min(window.innerWidth - 130, Math.max(130, r.left + r.width / 2)), y: r.top });
  };
  return (
    <div className="ct-analisis" onPointerOver={conTip} onPointerLeave={() => setTip(null)} onFocus={conTip} onBlur={() => setTip(null)}>
      <nav className="ct-an-nav" aria-label="Secciones del análisis">
        {secciones.map(([k, t, n, s]) => <button key={k} type="button" className="pv-vidrio" aria-pressed={secc === k} onClick={() => setSecc(k)}><span>{t}</span><b>{n}</b><small>{s}</small></button>)}
      </nav>
      {(secc === 'voy' || secc === 'comprar') && meses.length > 1 && (
        <div className="ct-cats" role="group" aria-label="Mes">{meses.map((m) => <button key={m.clave} type="button" className="ct-cat" aria-pressed={m === mes} onClick={() => setClave(m.clave)}>{m.clave === actual ? `${LARGO[m.nombre]}, lo que va` : LARGO[m.nombre]}</button>)}</div>
      )}
      {secc === 'voy' && <ComoVoy d={d} mes={mes} antes={antes} irA={(k) => { setSecc(k); window.scrollTo({ top: 0 }); }} onGastos={async (g) => { const r = await api('PUT', g, '/analisis'); setD((x) => ({ ...x, gastos: r.gastos })); avisar('Gastos guardados.'); }} />}
      {secc === 'comprar' && <QueComprar d={d} mes={mes} onAbrir={onAbrir} avisar={avisar} />}
      {secc === 'parado' && <Parado d={d} onAbrir={onAbrir} />}
      {secc === 'deja' && <QueDeja d={d} onAbrir={onAbrir} />}
      {tip && <div className="ct-tip" style={{ left: tip.x, top: tip.y }}>{tip.texto}</div>}
    </div>
  );
}
