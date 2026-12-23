# Nidaris: painel

Aplicação Next.js 16 com Tailwind CSS 4. Todos os dados vêm da API em `backend/`.

## Como rodar

Crie `frontend/.env.local` com o endereço da API:

```text
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Com a API no ar, rode:

```bash
cd frontend
npm install
npm run dev
```

O painel abre em `http://localhost:3000`. Uma conta nova começa vazia. Cadastre primeiro o imóvel e o cliente, porque o contrato depende dos dois.

## Organização

| Arquivo | O que faz |
|---|---|
| `lib/api.ts` | único ponto que chama a API: token, mensagens de erro em português e tipos |
| `lib/auth.tsx` | login, cadastro, saída e usuário atual |
| `lib/dashboard.ts` | carrega as listas e calcula prazos |
| `lib/csv.ts` | baixa os números de um gráfico em planilha |
| `lib/format.ts` | máscaras (CPF, CEP, telefone, R$) e datas |
| `components/marca.tsx` | emblema, fachadas das casas e avisos |
| `components/inicio.tsx` | página inicial: aluguéis do mês e o que resolver |
| `components/blocos.tsx` | páginas feitas de blocos que se arrastam, mudam de largura e se escondem |
| `components/relatorios.tsx` | relatórios por assunto |
| `components/graficos.tsx` | o gráfico usado em todos eles: colunas, linhas, barras ou tabela |
| `components/busca.tsx` | busca em imóveis, clientes e serviços (Ctrl+K) |
| `components/ficha-imovel.tsx` | tudo de um imóvel: contrato, aluguéis, serviços e notas |
| `components/alugueis.tsx` | situação do aluguel, recebimento, mensagem de cobrança e recibo |
| `components/modal.tsx` | janela usada em todo o painel |
| `components/quadro.tsx` | serviços e tarefas em colunas que a pessoa cria e ordena |
| `components/resources.tsx` | imóveis, clientes, contratos, serviços e notas, a partir de uma configuração por recurso |
| `components/management-pages.tsx` | escolhe a página do menu; Minha conta |
| `app/page.tsx` | navegação e janelas gerais |
| `public/desenhos.svg` | desenhos usados nas páginas |

Para adicionar um campo, crie a migração, o model e o schema no backend. Depois inclua o campo em `fields`, `toForm` e `toPayload` do recurso em `resources.tsx`.

## De onde saem os números

- A página inicial usa só a rota `/dashboard`, que já devolve os aluguéis do mês, os atrasos e as pendências.
- O aluguel de cada mês é calculado do contrato: valor, período e dia de vencimento. Sem dia preenchido, vale o dia em que o contrato começou. Só o pagamento é gravado.
- Meses anteriores ao cadastro do contrato no sistema não contam como atraso.
- Em Relatórios, a receita é o que foi marcado como recebido, e as despesas são os serviços lançados no mês, menos os cancelados.
- As listas são carregadas inteiras, em páginas de 100, quando uma tela precisa delas e depois de cada mudança. Busca, filtro e paginação acontecem no navegador.

## Publicação

O endereço da API entra no código durante o build, então gere um build novo sempre que mudar `NEXT_PUBLIC_API_URL`. A ordem de publicação e as variáveis estão no [README principal](../README.md#deployment).

O token de acesso fica no `localStorage`, que pode ser lido por um script malicioso na página. Um cookie `httpOnly` é mais seguro.
