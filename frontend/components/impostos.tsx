'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { mesAtual, moverMes, nomeDoMes } from '@/components/alugueis'
import { Carregando, Erro, Selo, Titulo } from '@/components/marca'
import { FormModal, Pager, POR_PAGINA } from '@/components/resources'
import { api, type Contract, type MonthlyTax, type Tax } from '@/lib/api'
import { emVigor, type AppData } from '@/lib/dashboard'
import { brl, fmtDay } from '@/lib/format'
import { useGuardado } from '@/lib/guardado'
import { usePainel } from '@/lib/painel'

const RECEITA = 'https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda'
const LINKS = {
  carneLeao: `${RECEITA}/pagamento/carne-leao`,
  tabela: `${RECEITA}/tabelas/2026`,
  locacao: 'https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria-do-consumo/cartilhas/cartilha_receita_federal_locacao_imoveis.pdf/',
}
const Fonte = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1 font-semibold text-destaque underline underline-offset-4">{children}<ArrowUpRight className="size-4" /></a>
)

function Conta({ t }: { t: MonthlyTax }) {
  const todas: [string, number][] = [
    ['Aluguéis recebidos de pessoas', t.rent],
    ['Custos que você pagou (IPTU, condomínio, administração)', -t.owner_costs],
    ['Desconto padrão da Receita', -t.discount],
    ['Valor usado na conta', t.base],
    [`Imposto pela tabela (${(t.rate * 100).toLocaleString('pt-BR')}%)`, t.tax_before_reduction],
    ['Redução para quem recebe até R$ 7.350 no mês', -t.reduction],
  ]
  const linhas = todas.filter(([, valor]) => valor !== 0)
  return (
    <details className="group mt-4 border-t border-linha pt-1">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden">Ver a conta<ChevronDown className="size-4 transition group-open:rotate-180" /></summary>
      <dl className="pb-1">
        {linhas.map(([label, valor]) => (
          <div key={label} className="flex justify-between gap-6 border-t border-linha py-2.5"><dt className="text-cinza">{label}</dt><dd className="whitespace-nowrap tabular-nums">{valor < 0 ? `− ${brl(-valor)}` : brl(valor)}</dd></div>
        ))}
        <div className="flex justify-between gap-6 border-t border-linha py-2.5 font-semibold"><dt>Imposto do mês</dt><dd className="tabular-nums">{brl(t.tax)}</dd></div>
      </dl>
    </details>
  )
}

function ImpostoDeRenda({ tax }: { tax: Tax }) {
  const { abrir } = usePainel()
  const t = tax.monthly_tax
  const empresas = tax.payments.filter(p => p.payer === 'company')
  const pagar = !!t && t.tax >= t.minimum_payment
  return (
    <section className="painel p-5 sm:p-6">
      <h2 className="font-semibold">Imposto de renda do mês</h2>
      <p className="mt-0.5 text-cinza">Também chamado de carnê-leão. É o imposto sobre o aluguel que pessoas pagam a você.</p>
      {!t ? (
        <p className="mt-4">A estimativa começa em janeiro de 2026.</p>
      ) : (
        <>
          <p className="mt-4 text-[2.125rem] font-semibold leading-tight tracking-[-0.02em] tabular-nums">{brl(t.tax)}</p>
          <p className="mt-1">
            {pagar ? <>Estimativa. Pague até <b className="font-semibold">{fmtDay(t.deadline)}</b>.</>
              : t.tax > 0 ? 'Valores abaixo de R$ 10 não são pagos agora: somam no imposto do mês seguinte.'
              : t.rent > 0 ? 'Nada a pagar neste mês. Guarde os valores: eles entram na declaração anual.'
              : 'Nenhum aluguel de pessoa física marcado como recebido neste mês.'}
          </p>
          {t.rent > 0 && <Conta t={t} />}
          {pagar && (
            <div className="mt-2 border-t border-linha pt-4">
              <h3 className="font-semibold">Como pagar</h3>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5">
                <li>Entre no site da Receita com sua conta gov.br e abra o Carnê-Leão.</li>
                <li>Lance o valor de cada aluguel e os custos que você pagou.</li>
                <li>O site calcula o valor final e gera o boleto, chamado DARF (código 0190).</li>
              </ol>
            </div>
          )}
        </>
      )}
      <Fonte href={LINKS.carneLeao}>Abrir a página da Receita</Fonte>
      {empresas.length > 0 && (
        <div className="mt-3 border-t border-linha pt-4">
          <h3 className="font-semibold">Pagos por empresa: {brl(tax.company_rent)}</h3>
          <p className="mt-0.5 text-cinza">Ficam fora da conta acima. Quando o imposto é devido, a empresa desconta do aluguel e paga por você. Peça a ela o informe de rendimentos no começo do ano.</p>
          <ul className="mt-2">{empresas.map((p, i) => <li key={i} className="flex min-h-11 items-center justify-between gap-4 border-t border-linha"><button onClick={() => abrir('client', p.client_id)} className="min-w-0 truncate py-2.5 text-left font-semibold underline-offset-4 hover:underline">{p.client_name}</button><span className="tabular-nums">{brl(p.rent)}</span></li>)}</ul>
        </div>
      )}
    </section>
  )
}

function ImpostoNovo({ c }: { c: Tax['consumption_tax'] }) {
  const linhas = [
    { label: 'Imóveis alugados', valor: String(c.rented_properties), limite: `Limite: ${c.properties_limit}`, passou: c.rented_properties > c.properties_limit },
    { label: 'Aluguéis em 12 meses', valor: brl(c.yearly_rent), limite: `Limite: cerca de ${brl(c.yearly_rent_limit)}`, passou: c.yearly_rent > c.yearly_rent_limit },
  ]
  return (
    <section className="painel p-5 sm:p-6">
      <h2 className="font-semibold">Impostos novos: IBS e CBS</h2>
      <p className="mt-0.5 text-cinza">Começam em 2027. Uma pessoa física só paga se passar dos dois limites.</p>
      <dl className="mt-4">
        {linhas.map(l => (
          <div key={l.label} className="flex items-center justify-between gap-x-4 border-t border-linha py-2.5">
            <dt>{l.label}<span className="block text-[.875rem] text-cinza">{l.limite}</span></dt>
            <dd className="text-right"><span className="block font-semibold tabular-nums">{l.valor}</span><Selo tom={l.passou ? 'aviso' : 'ok'}>{l.passou ? 'Passou' : 'Não passou'}</Selo></dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 font-semibold">{c.applies ? 'Você pode ter que pagar. Fale com um contador antes de 2027.' : 'Pelos seus contratos ativos, você não entra nesses impostos.'}</p>
      <Fonte href={LINKS.locacao}>Ler a cartilha da Receita</Fonte>
    </section>
  )
}

const QUEM: Record<string, string> = { junto: 'Inquilino, com o aluguel', inquilino: 'Inquilino, direto', dono: 'Você' }

// IPTU e condomínio de cada contrato ativo; tocar na linha abre o contrato para preencher.
function PorImovel({ data, onAbrir }: { data: AppData; onAbrir: (c: Contract) => void }) {
  const [pagina, setPagina] = useState(1)
  const falta = (c: Contract) => !QUEM[String(c.extra_data?.iptu_quem)]
  const nome = (c: Contract) => data.properties.find(p => p.id === c.property_id)?.name ?? ''
  const contratos = data.contracts
    .filter(emVigor)
    .sort((a, b) => Number(falta(b)) - Number(falta(a)) || nome(a).localeCompare(nome(b), 'pt-BR', { numeric: true }))
  const faltam = contratos.filter(falta).length
  const paginas = Math.max(1, Math.ceil(contratos.length / POR_PAGINA))
  const atual = Math.min(pagina, paginas)
  const encargo = (c: Contract, chave: 'iptu' | 'condominio') => {
    const quem = QUEM[String(c.extra_data?.[`${chave}_quem`])]
    const valor = Number(c.extra_data?.[chave]) || 0
    if (!quem && !valor) return <span className="text-cinza">Não informado</span>
    return <><span className="tabular-nums">{valor ? brl(valor) : 'Sem valor'}</span><span className={`block text-[.875rem] ${quem ? 'text-cinza' : 'font-semibold text-aviso'}`}>{quem ?? 'Falta dizer quem paga'}</span></>
  }
  return (
    <section className="painel mt-5 overflow-hidden">
      <div className="px-5 py-4 sm:px-6">
        <h2 className="font-semibold">IPTU e condomínio de cada imóvel</h2>
        <p className="mt-0.5 text-cinza">O IPTU é o imposto da prefeitura. O contrato diz quem paga. Quando é você, o valor diminui seu imposto de renda.</p>
        {faltam > 0 && <p className="mt-2"><Selo tom="aviso">{faltam === 1 ? 'Falta informar o IPTU de 1 contrato' : `Falta informar o IPTU de ${faltam} contratos`}</Selo></p>}
      </div>
      {contratos.length === 0 && <p className="border-t border-linha px-6 py-6 text-cinza">Nenhum contrato ativo.</p>}
      <ul>
        {contratos.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA).map(c => (
          <li key={c.id} className="linha group relative grid gap-x-5 gap-y-2 px-5 py-3 max-md:grid-cols-2 sm:px-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <button onClick={() => onAbrir(c)} className="min-w-0 text-left after:absolute after:inset-0 max-md:col-span-2">
              <span className="block truncate font-semibold">{nome(c)}</span>
              <span className="block truncate text-[.875rem] text-cinza">{data.clients.find(x => x.id === c.client_id)?.name}, <span className="font-semibold text-destaque">editar valores</span></span>
            </button>
            <div><span className="block text-[.875rem] text-cinza">IPTU por mês</span>{encargo(c, 'iptu')}</div>
            <div><span className="block text-[.875rem] text-cinza">Condomínio</span>{encargo(c, 'condominio')}</div>
          </li>
        ))}
      </ul>
      {paginas > 1 && <div className="border-t border-linha px-5 py-1"><Pager total={contratos.length} pagina={atual} paginas={paginas} onPage={setPagina} /></div>}
    </section>
  )
}

export function ImpostosPage() {
  const { data, mudou } = usePainel()
  const [month, setMonth] = useGuardado('impostos.mes', mesAtual())
  const [tax, setTax] = useState<Tax | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [contrato, setContrato] = useState<Contract | null>(null)

  // data muda depois de cada edição, e a conta precisa acompanhar
  useEffect(() => {
    let off = false
    api<Tax>('/tax', { query: { month } })
      .then(t => { if (!off) { setTax(t); setError(null) } })
      .catch(e => !off && setError(e instanceof Error ? e.message : 'Erro inesperado'))
    return () => { off = true }
  }, [month, data])

  const ano = Number(month.slice(0, 4))
  const t = tax?.monthly_tax
  return (
    <>
      <Titulo sub="Uma estimativa para quem aluga como pessoa física, feita com os aluguéis que você marcou como recebidos.">Impostos</Titulo>
      <div className="mb-4 flex items-center gap-1">
        <h2 className="mr-1 text-[1.125rem] font-semibold">Recebido em {nomeDoMes(month).toLowerCase()}</h2>
        <button onClick={() => setMonth(moverMes(month, -1))} className="icone" aria-label="Mês anterior"><ChevronLeft className="size-5" /></button>
        <button onClick={() => setMonth(moverMes(month, 1))} disabled={month >= mesAtual()} className="icone" aria-label="Próximo mês"><ChevronRight className="size-5" /></button>
      </div>
      {error && <Erro>{error}</Erro>}
      {!tax || !data ? (
        !error && <Carregando />
      ) : (
        <div className={tax.month === month ? '' : 'opacity-60'}>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <ImpostoDeRenda tax={tax} />
            <ImpostoNovo c={tax.consumption_tax} />
          </div>
          <PorImovel data={data} onAbrir={setContrato} />
          <section className="mt-5 max-w-3xl px-1 text-[.9375rem] text-cinza">
            <h2 className="font-semibold text-tinta">Antes de pagar, confira</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>Se você também recebe salário ou aposentadoria, a declaração anual soma tudo e pode haver mais imposto.</li>
              <li>Se o imóvel tem mais de um dono, cada um calcula só a sua parte.</li>
              <li>A conta não inclui dependentes, INSS nem outras rendas. O valor final é o que o site da Receita mostrar.</li>
              <li>Imobiliárias e quem aluga por uma empresa pagam impostos com outras regras.</li>
              {t && t.table_year < ano && <li className="font-semibold text-aviso">Esta conta usa a tabela de {t.table_year}. Confira se a Receita mudou os valores em {ano}.</li>}
            </ul>
            <Fonte href={LINKS.tabela}>Ver a tabela da Receita</Fonte>
          </section>
        </div>
      )}
      {contrato && data && <FormModal page="Contratos" row={contrato} detalhes lookups={data} onClose={() => setContrato(null)} onSaved={() => { setContrato(null); mudou() }} />}
    </>
  )
}
