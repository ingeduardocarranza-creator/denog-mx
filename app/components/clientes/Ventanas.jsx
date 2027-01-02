'use client'
import { useState } from 'react'
import { CircleUserRound, Copy, KeyRound, MessageCircle, Package, RefreshCw, Send } from 'lucide-react'
import { pesos } from '@/app/components/caja/Piezas'
import { Caja } from '@/app/components/domicilios/Partes'
import { MENSAJE, chat, claveNueva } from '@/lib/clientes/acceso'
import { grupoDe, telefonoMal } from '@/lib/clientes/grupos'
import { dibujarQR } from '@/lib/estadosCuenta/qr'
import { plural } from '@/lib/estadosCuenta/lista'
import { a10Digitos } from '@/lib/whatsapp/telefono'
import { Qr, verTelefono } from './Ficha'

const limpio = t => t.trim().replace(/\s+/g, ' ')
const Campo = ({ et, ...resto }) => <label className="dm-campo">{et}<input className="dm-tx" autoComplete="off" {...resto} /></label>
const TEL = { type: 'tel', inputMode: 'tel', maxLength: 18, placeholder: '662 000 0000' }
const Chat = ({ tel, texto, children }) => <a className="pv-btn dm-g ve" href={chat(tel, texto)} target="_blank" rel="noreferrer"><Send size={21} aria-hidden />{children}</a>

// Dos personas de una casa pueden compartir teléfono: avisa, pero deja seguir.
const Repetido = ({ otro, onVer }) => otro && <div className="ec-avi am"><CircleUserRound size={20} aria-hidden /><span>Ese teléfono ya es de {otro.nombre}</span>{onVer && <button type="button" className="pv-claro" onClick={() => onVer(otro.id)}>Ver</button>}</div>
const conEseTel = (clientes, tel, id) => { const t = a10Digitos(tel); return t.length === 10 ? clientes.find(c => c.id !== id && c.rol === 'cliente' && a10Digitos(c.telefono) === t) : null }

export function Nuevo({ clientes, ocupado, error, onCrear, onVer, onCerrar }) {
  const [nombre, setNombre] = useState('')
  const [tel, setTel] = useState('')
  const t = a10Digitos(tel), otro = conEseTel(clientes, tel)
  const listo = limpio(nombre).length > 1 && t.length === 10
  return (
    <Caja titulo="Cliente nuevo" onCerrar={onCerrar}>
      <form className="dm-grupo" onSubmit={e => { e.preventDefault(); if (listo) onCrear({ nombre: limpio(nombre), telefono: t }) }}>
        <Campo et="Nombre y apellido" autoFocus value={nombre} onChange={e => setNombre(e.target.value)} />
        <Campo et="WhatsApp" {...TEL} value={tel} onChange={e => setTel(e.target.value)} />
        <Repetido otro={otro} onVer={onVer} />
        <p className="cj-su">Su usuario, su contraseña y su código se hacen solos.</p>
        {error && <p className="dm-msg mal" role="alert">{error}</p>}
        <button className="pv-btn dm-g" disabled={ocupado || !listo}>{ocupado ? 'Guardando…' : otro ? 'Guardar de todos modos' : 'Guardar cliente'}</button>
      </form>
    </Caja>
  )
}

const Renglon = ({ icono: Icono, et, children }) => <div className="cte-dat"><Icono size={21} aria-hidden /><span className="dm-q"><small>{et}</small><b>{children}</b></span></div>
// Después de darlo de alta o de cambiarle la contraseña. Solo el dueño la puede volver a ver.
export function Acceso({ c, clave, nuevo, seVe, onCerrar }) {
  const texto = (nuevo ? MENSAJE.bienvenida : MENSAJE.clave)(c, clave)
  return (
    <Caja titulo={nuevo ? 'Listo, ya es cliente' : 'Contraseña guardada'} onCerrar={onCerrar}>
      {nuevo && <div className="cte-cod"><div className="cte-qr"><Qr codigo={c.codigo_recoleccion} /></div><div><b className="nom">{c.nombre}</b><p className="cj-su">Código {c.codigo_recoleccion}</p></div></div>}
      <div><Renglon icono={CircleUserRound} et="Usuario">{c.usuario}</Renglon><Renglon icono={KeyRound} et="Contraseña">{clave}</Renglon></div>
      <p className="cj-su">{seVe ? 'La puedes volver a ver en Sus datos.' : 'Mándasela ahora: después ya no se puede ver.'}</p>
      {!telefonoMal(c) && <Chat tel={c.telefono} texto={texto}>{nuevo ? 'Mandarle su bienvenida' : 'Mandársela por WhatsApp'}</Chat>}
      <button type="button" className="pv-claro dm-g" onClick={onCerrar}>Listo</button>
    </Caja>
  )
}

export function Datos({ c, clientes, ocupado, error, onGuardar, onAcceso, onCerrar }) {
  const [v, setV] = useState({ nombre: c.nombre || '', telefono: verTelefono(c.telefono), celular_contacto: verTelefono(c.celular_contacto), usuario: c.usuario || '' })
  const pon = k => e => { const x = e.target.value; setV(y => ({ ...y, [k]: x })) }
  const usuario = v.usuario.trim(), nombre = limpio(v.nombre)
  // Solo viaja lo que cambió: guardar un nombre no debe mover nada más.
  const cambios = {}
  if (nombre !== c.nombre) cambios.nombre = nombre
  if (v.telefono.trim() !== verTelefono(c.telefono)) cambios.telefono = a10Digitos(v.telefono)
  if (v.celular_contacto.trim() !== verTelefono(c.celular_contacto)) cambios.celular_contacto = a10Digitos(v.celular_contacto) || null
  if (usuario !== c.usuario) cambios.usuario = usuario.toLowerCase().replace(/\s+/g, '.')
  const falla = nombre.length < 2 ? 'Falta el nombre.' : !usuario ? 'Falta el usuario.'
    : 'telefono' in cambios && cambios.telefono.length !== 10 ? 'El WhatsApp lleva diez números.'
    : cambios.celular_contacto && cambios.celular_contacto.length !== 10 ? 'El otro celular lleva diez números.'
    : cambios.usuario && clientes.some(x => x.id !== c.id && x.usuario === cambios.usuario) ? 'Ese usuario ya lo tiene alguien más.' : ''
  const hay = Object.keys(cambios).length > 0
  return (
    <Caja titulo="Corregir datos" onCerrar={onCerrar}>
      <form className="dm-grupo" onSubmit={e => { e.preventDefault(); if (hay && !falla) onGuardar(cambios) }}>
        <Campo et="Nombre y apellido" value={v.nombre} onChange={pon('nombre')} />
        <div className="cte-d2"><Campo et="WhatsApp" {...TEL} value={v.telefono} onChange={pon('telefono')} /><Campo et="Otro celular" {...TEL} placeholder="Si tiene" value={v.celular_contacto} onChange={pon('celular_contacto')} /></div>
        {'telefono' in cambios && <Repetido otro={conEseTel(clientes, v.telefono, c.id)} />}
        <Campo et="Usuario para entrar" autoCapitalize="none" spellCheck={false} value={v.usuario} onChange={pon('usuario')} />
        {(error || (hay && falla)) && <p className="dm-msg mal" role="alert">{error || falla}</p>}
        <button className="pv-btn dm-g" disabled={ocupado || !hay || !!falla}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
      </form>
      <button type="button" className={`pv-claro dm-g ${c.activo ? 'dm-rojo' : ''}`} onClick={onAcceso}>{c.activo ? 'Quitarle el acceso' : 'Devolverle el acceso'}</button>
    </Caja>
  )
}

export function QuitarAcceso({ c, d, ocupado, error, onConfirmar, onCerrar }) {
  const tiene = d && (d.tienda.piezas > 0 || d.tienda.debe > 0)
  return (
    <Caja titulo={c.activo ? '¿Quitarle el acceso?' : '¿Devolverle el acceso?'} onCerrar={onCerrar}>
      <p>{c.activo ? <><b>{c.nombre}</b> ya no podrá iniciar sesión en denog.mx ni saldrá al tomar pedidos. Sus compras y pagos se quedan guardados.</> : <><b>{c.nombre}</b> podrá entrar otra vez y volverá a salir al tomar pedidos.</>}</p>
      {c.activo && tiene && <div className="ec-avi am"><Package size={20} aria-hidden /><span>{[d.tienda.piezas > 0 && `Tiene ${plural(d.tienda.piezas, 'pieza', 'piezas')} en la tienda`, d.tienda.debe > 0 && `debe ${pesos(d.tienda.debe)}`].filter(Boolean).join(' y ').replace(/^d/, 'D')}</span></div>}
      {error && <p className="dm-msg mal" role="alert">{error}</p>}
      <button type="button" className="pv-btn dm-g" disabled={ocupado} onClick={onConfirmar}>{ocupado ? 'Guardando…' : c.activo ? 'Quitar acceso' : 'Devolver acceso'}</button>
      <button type="button" className="pv-claro dm-g" onClick={onCerrar}>Dejarlo como está</button>
    </Caja>
  )
}

export function Codigo({ c, ocupado, avisar, onCambiar, onCerrar }) {
  const copiar = async () => {
    try {
      const x = document.createElement('canvas')
      x.width = x.height = 720
      const ctx = x.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, 720, 720)
      dibujarQR(ctx, c.codigo_recoleccion, 110, 60, 500)
      ctx.fillStyle = '#2a2118'
      ctx.textAlign = 'center'
      ctx.font = '800 62px "Plus Jakarta Sans", system-ui, sans-serif'
      ctx.fillText(c.codigo_recoleccion, 360, 650)
      // Safari pide la promesa, no la imagen ya hecha.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise(r => x.toBlob(r)) })])
      avisar('Imagen copiada, pégala en su chat')
    } catch { avisar('Este navegador no dejó copiar la imagen.', true) }
  }
  return (
    <Caja titulo="Su código para recoger" onCerrar={onCerrar}>
      {c.codigo_recoleccion ? <div className="cte-cod gr"><div className="cte-qr"><Qr key={c.codigo_recoleccion} codigo={c.codigo_recoleccion} /></div><div><b>{c.codigo_recoleccion}</b><p className="cj-su">{c.nombre}</p></div></div> : <p>Todavía no tiene código.</p>}
      {c.codigo_recoleccion && !telefonoMal(c) && <Chat tel={c.telefono} texto={MENSAJE.codigo(c)}>Mandárselo por WhatsApp</Chat>}
      {c.codigo_recoleccion && <button type="button" className="pv-claro dm-g" onClick={copiar}><Copy size={19} aria-hidden />Copiar la imagen</button>}
      <button type="button" className="pv-claro dm-g" disabled={ocupado} onClick={onCambiar}><RefreshCw size={19} aria-hidden />{ocupado ? 'Cambiando…' : c.codigo_recoleccion ? 'Cambiarlo por otro' : 'Hacerle uno'}</button>
    </Caja>
  )
}

export function Clave({ c, ocupado, error, onGuardar, onCerrar }) {
  const [k, setK] = useState(claveNueva)
  const v = k.trim()
  return (
    <Caja titulo="Nueva contraseña" onCerrar={onCerrar}>
      <form className="dm-grupo" onSubmit={e => { e.preventDefault(); if (v.length > 5) onGuardar(v) }}>
        <p className="cj-su">Para {c.nombre}. La de antes deja de servir cuando guardes.</p>
        <Campo et="Contraseña" autoCapitalize="none" spellCheck={false} value={k} onChange={e => setK(e.target.value)} />
        {v.length < 6 && <p className="cj-su">Al menos seis letras o números.</p>}
        {error && <p className="dm-msg mal" role="alert">{error}</p>}
        <button className="pv-btn dm-g" disabled={ocupado || v.length < 6}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
      </form>
    </Caja>
  )
}

export function Escribir({ c, onCerrar }) {
  const [t, setT] = useState(() => MENSAJE[grupoDe(c)]?.(c) || '')
  return (
    <Caja titulo={`Escribirle a ${c.nombre}`} onCerrar={onCerrar}>
      <label className="dm-campo">Cámbialo como quieras, o bórralo<textarea className="dm-tx cte-msj" value={t} onChange={e => setT(e.target.value)} /></label>
      <a className="pv-btn dm-g ve" href={chat(c.telefono, t.trim())} target="_blank" rel="noreferrer" onClick={onCerrar}><MessageCircle size={21} aria-hidden />Abrir su chat</a>
      <p className="cj-su">No se manda solo: lo mandas tú desde WhatsApp.</p>
    </Caja>
  )
}
