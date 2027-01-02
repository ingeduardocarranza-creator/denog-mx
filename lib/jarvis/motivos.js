// Por qué no se hizo una tarea: lo que elige el colaborador al cerrar turno.
// `consejo` es lo que se le sugiere al admin cuando el motivo se repite.
export const MOTIVOS = [
  { v: 'gente', t: 'Hubo mucha gente', consejo: 'Si se repite, baja la cantidad en los días de más venta.' },
  { v: 'tiempo', t: 'No me dio tiempo', consejo: 'Quizá es mucho para un turno: baja la cantidad.' },
  { v: 'falto', t: 'Me faltó algo', consejo: 'Pregúntale qué le faltó y consíguelo una vez.' },
  { v: 'como', t: 'No supe cómo', consejo: 'Enséñale una vez, en vez de recordárselo diario.' },
  { v: 'olvido', t: 'Se me olvidó', consejo: 'Platícalo con la persona: pídele empezar por esa tarea.' },
]
export const motivoDe = (v) => MOTIVOS.find(m => m.v === v) || null
