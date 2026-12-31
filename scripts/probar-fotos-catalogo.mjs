// Prueba la búsqueda de fotos sin tocar la base: guarda lo que encuentra en una
// carpeta para verlo. Uso:
//   node --env-file=.env.local scripts/probar-fotos-catalogo.mjs CARPETA CODIGO "NOMBRE" [portada.jpg]
import fs from 'node:fs'
import { buscarFotos } from '../lib/catalogo/fotos.js'

const [carpeta, codigo, nombre, portada] = process.argv.slice(2)
const t = Date.now()
const tiene = portada ? [fs.readFileSync(portada)] : []
const fotos = await buscarFotos({ codigo, nombre, tiene, faltan: 3 - tiene.length })
fotos.forEach((f, i) => fs.writeFileSync(`${carpeta}/${codigo}-${i + 1}.jpg`, f))
console.log(codigo, `${fotos.length} fotos en ${Math.round((Date.now() - t) / 1000)} s`)
