'use client'

import { createContext, useContext } from 'react'
import { Building2, CalendarCheck, ChartColumn, FileText, Landmark, StickyNote, Users, Wrench, type LucideIcon } from 'lucide-react'
import type { ResourcePageKey } from '@/components/resources'
import type { NoteEntityType } from '@/lib/api'
import type { AppData } from '@/lib/dashboard'

export type Pagina = 'Início' | 'Imóveis' | 'Clientes' | 'Contratos' | 'Serviços' | 'Notas' | 'Impostos' | 'Relatórios' | 'Configurações' | 'Minha conta'
export type Ficha = { tipo: NoteEntityType; id: number }

// Ordem original do menu; cada pessoa pode mudar a dela em Configurações. No celular, os três primeiros ficam na barra de baixo.
export const NAV: { id: string; label: Pagina; icon: LucideIcon }[] = [
  { id: 'inicio', label: 'Início', icon: CalendarCheck },
  { id: 'imoveis', label: 'Imóveis', icon: Building2 },
  { id: 'contratos', label: 'Contratos', icon: FileText },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'servicos', label: 'Serviços', icon: Wrench },
  { id: 'notas', label: 'Notas', icon: StickyNote },
  { id: 'impostos', label: 'Impostos', icon: Landmark },
  { id: 'relatorios', label: 'Relatórios', icon: ChartColumn },
]

// O que qualquer tela do painel pode fazer, sem receber cada função por propriedade.
type Painel = {
  data: AppData | null
  rev: number // muda a cada gravação; quem busca algo por conta própria refaz a busca
  mudou: () => void
  abrir: (tipo: NoteEntityType, id: number) => void // abre a ficha por cima da tela atual
  ir: (pagina: Pagina, filtros?: Record<string, unknown>, sub?: string) => void // troca de tela, já filtrada
  criar: (pagina: ResourcePageKey, preset?: Record<string, string>) => void // formulário novo, já ligado ao que está aberto
}

const PainelContext = createContext<Painel | null>(null)
export const PainelProvider = PainelContext.Provider

export function usePainel() {
  const painel = useContext(PainelContext)
  if (!painel) throw new Error('usePainel precisa estar dentro do painel')
  return painel
}
