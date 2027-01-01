'use client'
import MenuLateral from '../../components/MenuLateral'
import { FIJOS_COLABORADOR, GRUPOS_COLABORADOR } from '../../../lib/menuColaborador'

export default function CatalogoColaboradorLayout({ children }) {
  return <MenuLateral fijos={FIJOS_COLABORADOR} grupos={GRUPOS_COLABORADOR}>{children}</MenuLateral>
}
