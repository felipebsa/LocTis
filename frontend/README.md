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
| `lib/dashboard.ts` | carrega os dados e calcula o resumo, a atividade e o financeiro |
| `lib/format.ts` | máscaras (CPF, CEP, telefone, R$) e datas |
| `components/marca.tsx` | emblema, fachadas das casas e avisos |
| `components/rua.tsx` | rua de casas da página inicial |
| `components/quadro.tsx` | serviços em colunas por situação |
| `components/linha-do-tempo.tsx` | contratos na linha do tempo |
| `components/resources.tsx` | imóveis, clientes, contratos, serviços e notas, a partir de uma configuração por recurso |
| `components/management-pages.tsx` | relatórios e configurações |
| `app/page.tsx` | navegação e página inicial |
| `public/desenhos.svg` | desenhos usados nas páginas |

Para adicionar um campo, crie a migração, o model e o schema no backend. Depois inclua o campo em `fields`, `toForm` e `toPayload` do recurso em `resources.tsx`.

## De onde saem os números

A API guarda a data de criação e o valor dos registros, sem histórico de eventos nem de pagamentos.

- Atividade recente e notificações usam as datas de criação. O navegador guarda quando o sino foi aberto pela última vez.
- A receita do mês é a soma dos contratos que cobrem aquele mês, e as despesas são os serviços lançados nele, menos os cancelados. Receita recebida ainda não existe.
- `lib/dashboard.ts` busca todos os registros, em páginas de 100, a cada troca de tela. Para milhares de registros, o ideal é criar rotas de resumo na API.

## Publicação

O endereço da API entra no código durante o build, então gere um build novo sempre que mudar `NEXT_PUBLIC_API_URL`. A ordem de publicação e as variáveis estão no [README principal](../README.md#deployment).

O token de acesso fica no `localStorage`, que pode ser lido por um script malicioso na página. Um cookie `httpOnly` é mais seguro.
