// Hora de Hermosillo en el formato que guarda la base (timestamp sin zona).
export const horaLocal = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Hermosillo', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
}).format(new Date()).replace(' ', 'T')
