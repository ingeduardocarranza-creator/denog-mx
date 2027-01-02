'use client';
// Por recoger: los clientes que avisaron que vienen. Misma pantalla del punto
// de venta pero sin precios. Preparar nunca cobra: eso es en Encargos.
import './pickup.css';
import { useCallback, useEffect, useState } from 'react';
import { BellRing, Check, Clock, Landmark, PackageCheck, Plus, Search, Store, TriangleAlert, UserRound } from 'lucide-react';
import { CabezaEntrega } from './EncargosEntrega';
import { CabezaCobro, Ventana } from './VentanaCobro';
import Foto, { FotoGrande } from './ProductoFoto';
import FotoPedido from '../FotoPedido';
import { pedir } from '../../../lib/recogidas/useRecogidas';
import { aLas, horasDeHoy, horaTexto, proximaApertura } from '../../../lib/recogidas/horario';

const n = (x, uno, varios) => `${x} ${x === 1 ? uno : varios}`;
const primer = (nombre) => String(nombre || '').trim().split(/\s+/)[0];
// El cajero lee "Daniel Soto", no "DANIEL SOTO MENDOZA DE LEÓN".
const corto = (nombre) => String(nombre || '').trim().split(/\s+/).slice(0, 2).join(' ');

// Franja de arriba: alguien acaba de avisar que viene.
export function AvisoRecogida({ r, onPreparar }) {
  return (
    <div className="pk-av" role="alert">
      <BellRing size={34} aria-hidden />
      <div>
        <b>{corto(r.nombre)} {r.recoge_otro ? 'manda por su pedido' : 'viene por su pedido'}</b>
        <p>{r.llego_en ? 'Ya está en la tienda' : `Llega ${aLas(r.llega_en)}`}. {r.piezas === 1 ? 'Es 1 pieza' : `Son ${r.piezas} piezas`}.</p>
      </div>
      <button type="button" className="pv-btn" style={{ minHeight: 52, fontSize: 16, padding: '0 26px' }} onClick={onPreparar}>Preparar</button>
    </div>
  );
}

// En la cuenta del cliente, al leer su código.
export function YaPreparado({ r, clienteId, onVer }) {
  const [t, setT] = useState(null);
  useEffect(() => {
    let vivo = true;
    pedir(`/api/recogidas?transferencia=${clienteId}`).then((d) => { if (vivo) setT(d.ok ? d.transferencia : null); });
    return () => { vivo = false; };
  }, [clienteId]);
  const listo = r && r.estado === 'listo' && !r.falta;
  const trae = r && [r.bolsas > 0 && n(r.bolsas, 'bolsa', 'bolsas'), r.sueltas > 0 && n(r.sueltas, 'pieza suelta', 'piezas sueltas')].filter(Boolean).join(' y ');
  return (
    <>
      {listo && <div className="pk-ya" role="status"><i>Lugar<strong>{r.lugar}</strong></i><div style={{ flex: 1 }}><b>Ya está preparado</b><p>{trae} en el lugar {r.lugar} del mostrador.</p></div><PackageCheck size={40} aria-hidden /></div>}
      {r && !listo && <div className="pk-ya falta" role="status"><Clock size={34} aria-hidden /><div style={{ flex: 1 }}><b>Todavía no está preparado</b><p>{r.falta ? `Falta traer ${r.falta} de ${r.bultos}.` : 'Falta marcarlo como listo.'}</p></div><button type="button" className="pv-claro" onClick={onVer}>Ver qué falta</button></div>}
      {r?.buscando > 0 && <div className="pk-tr r" role="status"><Search size={28} aria-hidden /><div><b>{r.buscando === 1 ? 'No se encontró 1 pieza' : `No se encontraron ${r.buscando} piezas`}</b>{r.nombresNo.join(', ')}. Ya se quitó de la cuenta.</div></div>}
      {t && <div className="pk-tr" role="status"><Landmark size={28} aria-hidden /><div><b>Mandó {t.cuantas === 1 ? 'una transferencia' : `${t.cuantas} transferencias`}{t.monto > 0 ? ` de $${t.monto.toLocaleString('es-MX')}` : ''}</b>Falta que Lalo la confirme para que se descuente.</div></div>}
    </>
  );
}

function Agregar({ clientes, onCerrar, onListo }) {
  const [q, setQ] = useState('');
  const [quien, setQuien] = useState(null);
  const [horas] = useState(() => horasDeHoy());
  const [hora, setHora] = useState(horas[0]?.valor || null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const t = q.trim().toLowerCase();
  const hay = t.length > 1 ? clientes.filter((c) => c.nombre?.toLowerCase().includes(t) || c.telefono?.includes(t)).slice(0, 8) : [];
  const guardar = async () => {
    setGuardando(true); setError('');
    const d = await pedir('/api/recogidas', { cliente_id: quien.id, llega_en: hora }, 'POST');
    setGuardando(false);
    if (d.ok) onListo(d.id); else setError(d.mensaje);
  };
  return (
    <Ventana etiqueta="Anotar a un cliente" ancho={500} onCerrar={onCerrar}>
      <CabezaCobro sobre="Avisó por WhatsApp o por teléfono" nombre={quien ? corto(quien.nombre) : '¿Quién viene?'} detalle={quien?.telefono || ''} onCerrar={onCerrar} />
      {!horas.length ? <p className="pv-suave">La tienda ya cerró. Se puede anotar {proximaApertura()}.</p> : !quien ? <>
        <label className="pv-campo"><Search size={20} aria-hidden /><input type="text" autoFocus aria-label="Buscar cliente" placeholder="Nombre o teléfono" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        {hay.length > 0 && <div className="pk-res">{hay.map((c) => <button key={c.id} type="button" className="pv-linea" onClick={() => setQuien(c)}><span>{c.nombre}</span><span className="pv-suave tabular-nums">{c.telefono}</span></button>)}</div>}
        {t.length > 1 && !hay.length && <p className="pv-suave">No hay ningún cliente con “{q.trim()}”.</p>}
      </> : <>
        <div style={{ fontWeight: 800 }}>¿A qué hora llega?</div>
        <div className="pk-horas">{horas.map((h) => <button key={h.valor} type="button" className="pv-claro" aria-pressed={hora === h.valor} onClick={() => setHora(h.valor)}>{h.texto}</button>)}</div>
        {error && <div role="alert" style={{ fontWeight: 700, color: '#a3241b' }}>{error}</div>}
        <button type="button" className="pv-btn pv-cobrar" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Anotar para preparar'}</button>
      </>}
      <div style={{ height: 10 }} />
    </Ventana>
  );
}

export default function PorRecoger({ lista, cargar, clientes, elegida, onElegir }) {
  const [det, setDet] = useState(null);
  const [foto, setFoto] = useState(null);
  const [error, setError] = useState('');
  const [anotar, setAnotar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const hoy = lista.filter((r) => !r.vencida);
  const viejas = lista.filter((r) => r.vencida);
  const r = lista.find((x) => x.id === elegida) || hoy.find((x) => x.estado !== 'listo') || hoy[0] || viejas[0] || null;
  const id = r?.id;
  const visto = r?.visto_en;
  // La lista se refresca sola; el detalle con fotos solo si cambió algo del pedido.
  const huella = r && `${id}-${r.version}-${r.piezas}-${r.bultos}`;

  const traer = useCallback(async (cual) => {
    const d = await pedir(`/api/recogidas?id=${cual}`);
    if (d.ok) setDet(d.recogida); else setError(d.mensaje);
  }, []);
  useEffect(() => {
    if (!id) return;
    const t = setTimeout(() => traer(id), 0);
    return () => clearTimeout(t);
  }, [id, huella, traer]);
  useEffect(() => { if (id && !visto) pedir('/api/recogidas', { id, accion: 'visto' }).then(cargar); }, [id, visto, cargar]);

  const hacer = async (accion, mas = {}) => {
    setGuardando(true); setError('');
    const d = await pedir('/api/recogidas', { id, accion, ...mas });
    if (!d.ok) setError(d.mensaje);
    await Promise.all([cargar(), accion === 'quitar' && d.ok ? null : traer(id)]);
    setGuardando(false);
  };

  const ventanaAnotar = anotar && <Agregar clientes={clientes} onCerrar={() => setAnotar(false)} onListo={(nuevo) => { setAnotar(false); cargar().then(() => onElegir(nuevo)); }} />;
  const botonAnotar = <button type="button" className="pv-claro" onClick={() => setAnotar(true)}><Plus size={18} aria-hidden /> Anotar a un cliente</button>;
  if (!r) {
    return <><section className="pv-vidrio pk-vac"><PackageCheck size={48} strokeWidth={1.5} aria-hidden /><b>Nadie viene en camino</b>Cuando un cliente avise, aparece aquí y suena.{botonAnotar}</section>{ventanaAnotar}</>;
  }

  const d = det?.id === id ? det : null;
  const fin = r.estado === 'listo' && !r.falta;
  const ocupados = new Set(lista.filter((x) => x.id !== id && x.lugar).map((x) => x.lugar));
  const botones = (b, texto) => (
    <div className="pk-acc">
      {b.marca !== 'ok' && !fin && <button type="button" className="pv-claro pk-no" disabled={guardando} aria-pressed={b.marca === 'no'} onClick={() => hacer('marcar', { bulto: b.id, valor: b.marca === 'no' ? null : 'no' })}>{b.marca === 'no' ? 'No se encontró' : 'No lo encuentro'}</button>}
      <button type="button" className={`pv-claro ${b.marca === 'ok' ? 'pk-si' : ''}`} disabled={guardando || fin} aria-pressed={b.marca === 'ok'} onClick={() => hacer('marcar', { bulto: b.id, valor: b.marca === 'ok' ? null : 'ok' })}>{b.marca === 'ok' && <Check size={18} strokeWidth={3} aria-hidden />}{b.marca === 'ok' ? 'Ya está aquí' : texto}</button>
    </div>
  );
  const imagen = (i, catalogo) => (
    <span className="pk-f">
      {catalogo ? <Foto imagenUrl={i.foto} nombre={i.nombre} size={84} onAmpliar={setFoto} />
        : <FotoPedido url={i.foto} descripcion={i.nombre} tam="100%" style={{ borderRadius: 18, aspectRatio: 1, height: 'auto' }} onAmpliar={i.foto ? () => setFoto({ url: i.foto, descripcion: i.nombre }) : null} />}
      {i.cantidad > 1 && <em>×{i.cantidad}</em>}
    </span>
  );
  const suelto = (b) => b.items.map((i, x) => <div className="pk-r" key={b.id + x}>{imagen(i, b.tipo === 'tienda')}<b>{i.nombre}</b>{x === 0 && botones(b, 'Traer')}</div>);

  return (
    <div className="pv-dos">
      <div className="pv-col">
        <div className="pk-tit"><span>{hoy.length ? `${n(hoy.length, 'cliente viene', 'clientes vienen')} hoy` : 'Nadie viene hoy'}</span>{botonAnotar}</div>
        {hoy.length > 0 && <div className="pk-cola">
          {hoy.map((x) => (
            <button key={x.id} type="button" className="pv-vidrio" aria-pressed={x.id === id} onClick={() => { setError(''); onElegir(x.id); }}>
              <span>{horaTexto(x.llega_en)}<em style={{ fontStyle: 'normal' }}>{n(x.piezas, 'pieza', 'piezas')}</em></span>
              <b>{corto(x.nombre)}</b>
              <small className={x.estado === 'listo' && !x.falta ? 'li' : ''}>{x.llego_en ? 'Ya está en la tienda. ' : ''}{x.estado === 'listo' && !x.falta ? `Listo, lugar ${x.lugar}` : x.falta ? `Falta traer ${x.falta} de ${x.bultos}` : 'Falta avisarle'}</small>
            </button>
          ))}
        </div>}
        {viejas.length > 0 && <>
          <div className="pk-tit">Ya no vienen: regresa su pedido a su sitio</div>
          <div className="pk-cola">{viejas.map((x) => <button key={x.id} type="button" className="pv-vidrio" aria-pressed={x.id === id} onClick={() => onElegir(x.id)}><b>{corto(x.nombre)}</b><small>{x.lugar ? `En el lugar ${x.lugar}` : 'Sin lugar'}</small></button>)}</div>
        </>}
        {!d && <section className="pv-vidrio pk-vac">Cargando su pedido…</section>}
        {d?.grupos.map((g) => g.tipo === 'tienda' ? (
          <section key={g.k} className="pv-vidrio" style={{ overflow: 'hidden' }}>
            <header className="pv-entrega" data-estado="tienda"><div className="pv-dia" aria-hidden><Store size={30} /></div><div><h3 style={{ fontSize: 20, fontWeight: 800, letterSpacing: -0.4 }}>De la tienda</h3><div className="pv-suave" style={{ fontSize: 14, marginTop: 3 }}>{n(g.piezas, 'pieza', 'piezas')}, en el estante o en apartados</div></div></header>
            <div style={{ paddingTop: 12 }}>{g.bultos.map(suelto)}</div>
          </section>
        ) : (
          <section key={g.k} className="pv-vidrio" style={{ overflow: 'hidden' }}>
            <CabezaEntrega entrega={{ fecha_entrega: g.fecha }} estado="lista" piezas={g.piezas} llevan={g.piezas} fragiles={g.fragiles} tipos={g.empaque ? [g.empaque] : []} />
            {g.bultos.filter((b) => b.tipo === 'bolsa').map((b) => (
              <div key={b.id}>
                <div className="pk-sub">{g.empaque ? 'En la bolsa' : 'Sus piezas'}{botones(b, g.empaque ? 'Traer la bolsa' : 'Traer todo')}</div>
                <div className="pk-fos">{b.items.map((i, x) => <figure key={x}>{imagen(i)}<figcaption>{i.nombre}</figcaption></figure>)}</div>
              </div>
            ))}
            {g.fragiles > 0 && <div className="pk-fr"><div className="pk-sub" style={{ justifyContent: 'flex-start', paddingBottom: 10 }}><TriangleAlert size={20} aria-hidden />Frágil, va fuera de la bolsa</div>{g.bultos.filter((b) => b.tipo === 'fragil').map(suelto)}</div>}
          </section>
        ))}
      </div>

      <div className="pv-col pv-lado">
        <section className="pv-vidrio pv-caja">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16, fontWeight: 700 }}><Clock size={20} aria-hidden /> {r.vencida ? `${primer(r.nombre)} ya no viene` : r.llego_en ? `${primer(r.nombre)} ya está en la tienda` : `${primer(r.nombre)} llega ${aLas(r.llega_en)}`}</div>
          {r.recoge_otro && <div className="pk-tr" style={{ padding: '10px 14px' }}><UserRound size={22} aria-hidden />Recoge otra persona con su permiso.</div>}
          <div style={{ borderTop: '1px solid var(--w10)', paddingTop: 12 }}><div className="pv-suave" style={{ fontSize: 14.5, fontWeight: 700 }}>Ya en el mostrador</div><div className="pv-total">{r.aqui} de {r.bultos}</div>{r.buscando > 0 && <div style={{ fontWeight: 700, color: '#8f2415', fontSize: 14.5 }}>{n(r.buscando, 'pieza no se encontró', 'piezas no se encontraron')}</div>}</div>
          {r.vencida ? <button type="button" className="pv-btn pv-cobrar" disabled={guardando} onClick={() => hacer('quitar')}>Ya lo regresé a su sitio</button> : <>
            <div><div style={{ fontSize: 15, fontWeight: 800 }}>{fin ? 'Está en el lugar' : '¿En qué lugar lo pusiste?'}</div><div className="pk-lug">{[1, 2, 3, 4, 5, 6].map((x) => <button key={x} type="button" className="pv-claro" disabled={guardando || ocupados.has(x)} aria-label={`Lugar ${x}${ocupados.has(x) ? ', ocupado' : ''}`} aria-pressed={r.lugar === x} onClick={() => hacer('lugar', { lugar: x })}>{x}</button>)}</div></div>
            {error && <div role="alert" style={{ fontWeight: 700, color: '#a3241b', fontSize: 14.5 }}>{error}</div>}
            {fin ? <>
              <div className="pk-tr" style={{ background: '#dcefe5', color: '#0a5a41' }}><Check size={26} strokeWidth={3} aria-hidden /><div><b>Está listo</b>{primer(r.nombre)} ya lo ve en su celular. Cuando llegue, escanea su código.</div></div>
              <button type="button" className="pv-claro" disabled={guardando} onClick={() => hacer('reabrir')}>Cambiar algo</button>
            </> : <button type="button" className="pv-btn pv-cobrar" disabled={guardando || r.falta > 0 || !r.lugar || !r.aqui} onClick={() => hacer('listo')}>{r.falta ? `Falta traer ${r.falta}` : !r.aqui ? 'No hay nada que entregar' : r.lugar ? 'Está listo, avisarle' : 'Elige el lugar'}</button>}
            {!fin && <button type="button" className="pv-claro" disabled={guardando} onClick={() => hacer('quitar')}>Ya no va a venir</button>}
          </>}
        </section>
      </div>
      {foto && <FotoGrande foto={foto} onCerrar={() => setFoto(null)} />}
      {ventanaAnotar}
    </div>
  );
}
