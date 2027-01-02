// Cuentas a las que el cliente puede transferir. Solo las entrega el servidor a
// quien ya entró a su cuenta; no van en el código que baja el navegador.
// { banco: 'BBVA', titular: 'Nombre completo', clabe: '18 dígitos' }
export const CUENTAS_BANCO = []

// El último dígito de la CLABE se calcula con los otros 17: una cuenta mal
// escrita no se enseña, porque el dinero se iría a otro lado.
const PESOS = [3, 7, 1]
export function clabeBuena(clabe) {
  if (!/^\d{18}$/.test(clabe || '')) return false
  const s = [...clabe.slice(0, 17)].reduce((n, d, i) => n + ((Number(d) * PESOS[i % 3]) % 10), 0)
  return (10 - (s % 10)) % 10 === Number(clabe[17])
}

export const cuentasParaTransferir = () => CUENTAS_BANCO.filter((c) => clabeBuena(c.clabe))
