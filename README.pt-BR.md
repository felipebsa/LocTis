# Nidaris

[English](README.md)

<p align="center">
  <img src=".github/assets/banner-nidaris.png" alt="Nidaris: a casa dos seus aluguéis" width="100%">
</p>

**Status:** stack completa funcionando: backend (API, autenticação, multi-tenancy, migrations, testes, Docker), painel web e landing page.

SaaS multi-tenant pra proprietários e pequenos administradores de imóveis cuidarem de imóveis, clientes, contratos, serviços e notas por uma API REST, um painel web e uma landing page.

## Telas

Os dados são fictícios. A primeira tela mostra os aluguéis do mês e o que precisa ser resolvido.

![Página inicial com os aluguéis do mês](.github/assets/screenshots/home.png)

| Imóveis por prédio e tipo | Serviços em um quadro |
|---|---|
| ![Imóveis por prédio e tipo](.github/assets/screenshots/properties.png) | ![Serviços em um quadro](.github/assets/screenshots/services.png) |

| Relatórios financeiros | Landing page |
|---|---|
| ![Relatórios financeiros](.github/assets/screenshots/reports.png) | ![Landing page](.github/assets/screenshots/landing.png) |

## Visão geral

O Nidaris (antes chamado LocTis) é um projeto feito pra proprietários independentes e pequenos administradores cuidarem de imóveis, clientes e contratos em um lugar só.

Cada proprietário tem um espaço isolado: imóveis, clientes, contratos, serviços e notas nunca são compartilhados entre contas.

Toda consulta é filtrada pelo `landlord_id` do proprietário autenticado, e as operações que citam outros registros também conferem se eles são do mesmo proprietário.

O projeto foi desenvolvido **começando pelo backend**: a API e a arquitetura principal ficaram prontas antes de integrar o painel web.

## Como o projeto foi feito

### Backend

O **backend foi projetado e desenvolvido por mim**, incluindo a arquitetura da API, os modelos do banco, autenticação, multi-tenancy, regras de negócio, migrations, testes automatizados e o ambiente Docker.

Principais tecnologias:

**FastAPI, PostgreSQL, SQLAlchemy, Alembic, Pydantic, pytest e Docker.**

### Frontend

O painel e a landing page são duas aplicações Next.js separadas, e o painel lê todos os dados da API. A landing page e a tela de login usam uma rua de fachadas de casas brasileiras. O painel mantém as cores da marca em um layout neutro, montado em volta dos aluguéis do mês.

## Objetivos

O projeto foi feito pra estudar conceitos usados em sistemas backend de verdade:

* Arquitetura multi-tenant
* Autenticação JWT
* Migrations de banco de dados
* Testes automatizados
* Desenvolvimento com Docker
* Estrutura modular de projeto
* Conectar uma aplicação frontend a uma API real

## Funcionalidades

### Autenticação

* [x] Autenticação JWT
* [x] Hash de senha com bcrypt
* [x] Rotas protegidas
* [x] Cadastro de proprietário com validação do formato do email e do tamanho da senha (de 8 caracteres a 72 bytes)
* [x] Email sem diferença entre maiúsculas e minúsculas
* [x] Limite de tentativas de login, cadastro e recuperação, por conta e por endereço de rede
* [x] `GET /auth/me`
* [x] Recuperação de senha por email, com link de uso único (precisa de uma conta no Resend)
* [x] Troca de senha que encerra as sessões anteriores
* [x] Exclusão da conta, com todos os dados dela

### Gestão de imóveis

* [x] CRUD de imóveis
* [x] Imóveis residenciais e comerciais
* [x] Campos personalizados do imóvel com JSONB
* [x] Excluir um imóvel também manda os contratos e serviços dele pra lixeira

### Gestão de clientes

* [x] CRUD de clientes
* [x] Email e telefone opcionais
* [x] Validação de CPF duplicado por proprietário
* [x] Excluir um cliente também manda os contratos dele pra lixeira

### Gestão de contratos

* [x] CRUD de contratos
* [x] Contratos por imóvel
* [x] Relação Imóvel ↔ Cliente
* [x] Valores e datas do aluguel
* [x] Validação de que os registros são do mesmo proprietário
* [x] Restrições no banco pras datas e valores do contrato
* [x] Sem contratos ativos sobrepostos no mesmo imóvel

### Gestão de serviços

* [x] CRUD de serviços
* [x] Serviços por imóvel
* [x] Serviços por imóvel e status
* [x] Prioridade e prazo
* [x] Validação do dono ao trocar o imóvel

### Pagamento de aluguéis

* [x] Aluguéis do mês calculados a partir de cada contrato e do dia de vencimento
* [x] Pagamentos com valor e data, um por contrato e mês
* [x] Aluguéis atrasados de meses anteriores
* [x] Lembrete de pagamento pronto pra enviar no WhatsApp
* [x] O status do imóvel acompanha o contrato ativo dele
* [x] Lembrete do reajuste anual do aluguel
* [x] Recibo de aluguel pra imprimir ou enviar no WhatsApp

### Quadros, arquivo e lixeira

* [x] Quadros de imóveis, clientes, contratos e serviços, com colunas personalizadas e arrastar e soltar
* [x] Arquivo: tira o registro das listas e mantém os pagamentos dele nos relatórios
* [x] Lixeira: excluir só move o registro pra lá, e restaurar traz de volta o que saiu junto
* [x] Ações em vários registros de uma vez

### Notas

* [x] Notas ligadas a imóveis, clientes, contratos ou serviços
* [x] Validação do dono
* [x] Escondidas enquanto o registro ligado está arquivado ou na lixeira, e apagadas junto com ele

### Infraestrutura

* [x] PostgreSQL
* [x] Migrations com Alembic
* [x] Docker / Docker Compose
* [x] Testes automatizados com pytest
* [x] Paginação e filtros
* [x] Fila de requisições do tamanho das conexões do banco, pra acessos simultâneos não pararem a API
* [x] Limites de tamanho e tempo em toda requisição

### Frontend

* [x] Autenticação conectada à API
* [x] Páginas de CRUD dos recursos principais
* [x] Busca, filtros e paginação
* [x] Máscaras e validação dos campos
* [x] Painel com dados reais da API
* [x] Relatórios de finanças, imóveis, clientes, contratos e serviços, em gráficos, tabelas ou CSV
* [x] Página inicial e relatórios feitos de blocos que dá pra mover, redimensionar e esconder
* [x] Busca em imóveis, clientes e serviços
* [x] Exportação pra Excel (todos os recursos) e importação (clientes e imóveis)
* [x] Imóveis agrupados por categoria, com as unidades de cada condomínio juntas
* [x] IPTU e condomínio na cobrança do mês, conforme quem paga
* [x] Estimativa mensal do imposto de renda sobre os aluguéis, pela tabela da Receita Federal (`backend/app/core/tax.py`, pra revisar todo janeiro)
* [x] Modo claro e escuro, brilho, tamanho do texto e animações que dá pra desligar
* [x] Landing page responsiva

## Modelo de domínio

```text
Landlord
│
├── Properties
├── Clients
├── Contracts  (Property ↔ Client)
│   └── Payments  (one per month)
├── Services   (belong to a Property)
└── Notes      (point to any of the above)
```

Todo recurso pertence a exatamente um proprietário. Essa relação é a base do isolamento de dados multi-tenant do projeto.

## API

Todas as rotas, menos `/health`, `/auth/register`, `/auth/login`, `/auth/forgot` e `/auth/reset`, exigem:

```http
Authorization: Bearer <token>
```

Documentação interativa:

```text
http://localhost:8000/docs
```

| Recurso | Endpoints |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth     | `POST /auth/register`, `POST /auth/login`, `POST /auth/forgot`, `POST /auth/reset`, `GET /auth/me`                                                                                                                                                                                                                                                                 |
| Property | `POST /property/register`, `GET /property/get/all`, `GET /property/get/id/{id}`, `GET /property/get/status/{status}`, `PUT /property/update/put/{id}`, `PATCH /property/update/patch/{id}`, `DELETE /property/delete/{id}`                                                                                                |
| Client   | `POST /client/register`, `GET /client/get/all`, `GET /client/get/id/{id}`, `PUT /client/update/put/{id}`, `DELETE /client/delete/{id}`                                                                                                                                                                                    |
| Contract | `POST /contract/register`, `GET /contract/get/all`, `GET /contract/get/id/{id}`, `GET /contract/get/status/{status}`, `GET /contract/get/property/{property_id}`, `PUT /contract/update/put/{id}`, `PATCH /contract/update/patch/{id}`, `POST /contract/renew/{id}`, `DELETE /contract/delete/{id}`                                                    |
| Service  | `POST /service/register`, `GET /service/get/all`, `GET /service/get/id/{id}`, `GET /service/get/status/{status}`, `GET /service/get/property/{property_id}`, `GET /service/get/property/{property_id}/status/{status}`, `PUT /service/update/put/{id}`, `PATCH /service/update/patch/{id}`, `DELETE /service/delete/{id}` |
| Note     | `POST /note/register`, `GET /note/get/all`, `GET /note/get/id/{id}`, `GET /note/get/entity/{entity_type}/{entity_id}`, `PUT /note/update/put/{id}`, `DELETE /note/delete/{id}`                                                                                                                                            |
| Payment  | `POST /payment/register`, `GET /payment/get/all`, `DELETE /payment/delete/{id}`, `POST /payment/register/many`, `POST /payment/undo` |
| Dashboard | `GET /dashboard?month=2026-12-01`, `GET /dashboard/property/{property_id}/rents`, `GET /dashboard/client/{client_id}/rents`, `GET /dashboard/rents?start=2026-01-01&end=2026-12-01` |
| Board    | `GET\|POST /board/columns`, `GET /board/columns/all`, `PUT /board/columns/order`, `PUT\|DELETE /board/columns/{id}`, `POST /board/columns/{id}/sort`, `PATCH /board/{board}/cards`, `PATCH /board/{board}/cards/{id}` |
| Shelf    | `GET\|POST /shelf`, `POST /shelf/restore`, `POST /shelf/purge`, `DELETE /shelf/trash`. Every `DELETE /{entity}/delete/{id}` only moves the record to the trash |
| Account  | `PUT /auth/preferences`, `PUT /auth/password`, `POST /auth/delete` |
| Tax      | `GET /tax?month=2026-12-01` |
| Excel    | `GET /excel/export`, `GET /excel/template`, `POST /excel/import` |

### Paginação

Todos os endpoints de lista têm paginação:

```text
?page=1&limit=24
```

`limit` aceita valores de 1 a 100.

Exemplo de resposta:

```json
{
  "items": [],
  "page_atual": 1,
  "page_max": 3,
  "total": 61
}
```

### Filtros

Os endpoints de lista têm filtros próprios de cada recurso, como status, imóvel, cliente, tipo e endereço.

Dá pra combinar os filtros com a paginação.

## Stack

### Backend

* Python 3
* FastAPI
* SQLAlchemy 2.0
* Pydantic
* PostgreSQL
* Alembic
* Pytest
* Uvicorn

### Frontend

* Next.js
* React
* TypeScript
* Tailwind CSS
* lucide-react

### Infraestrutura

* Docker
* Docker Compose

## Estrutura do projeto

```text
backend/
├── app/
│   ├── core/
│   │   ├── security.py       # senhas e JWT
│   │   ├── tenant.py         # isolamento entre proprietários
│   │   ├── rent.py           # aluguéis do mês
│   │   ├── tax.py            # estimativa do imposto de renda
│   │   ├── shelf.py          # arquivo e lixeira
│   │   ├── board.py          # colunas e cartões dos quadros
│   │   ├── login_limit.py    # limite de tentativas de login
│   │   ├── request_queue.py  # fila do tamanho das conexões do banco
│   │   └── ...
│   ├── models/
│   ├── routes/
│   ├── schemas/
│   ├── database.py
│   └── main.py
├── tests/
├── alembic/
├── demo.py               # dados de exemplo pra uma conta de demonstração
├── alembic.ini
├── Dockerfile
└── requirements.txt

frontend/
├── app/
├── components/
└── lib/

landing/
├── app/            # página, metadados e estilos
├── content/        # marcação da página e ilustrações em SVG
└── public/js/      # cenas movidas pela rolagem
```

## Desenvolvimento local

### Requisitos

* Python 3.12+
* Docker
* Docker Compose

```bash
git clone https://github.com/felipebsa/Nidaris.git
cd Nidaris
```

Copie `.env.example` pra `.env` e `backend/.env.example` pra `backend/.env`, preencha os valores e rode:

```bash
docker compose up --build -d
```

O container da API aplica as migrations pendentes quando inicia. O painel abre em `http://localhost:3000` e a landing page em `http://localhost:3001`.

Pra encher uma conta de demonstração com imóveis, contratos e aluguéis de exemplo (nunca em produção):

```bash
docker compose exec api python demo.py
```

API:

```text
http://localhost:8000/docs
```

### Frontend

O Docker já roda o painel. Pra mudar o código com recarga automática, pare esse container (`docker compose stop web`) e rode:

```bash
cd frontend
npm install
npm run dev
```

Painel:

```text
http://localhost:3000
```

### Landing Page

O Docker já roda a landing page. Pra mudar com recarga automática, pare esse container (`docker compose stop landing`) e rode:

```bash
cd landing
npm install
npm run dev -- -p 3001
```

Landing page:

```text
http://localhost:3001
```

Defina `NEXT_PUBLIC_APP_URL` em `landing/` com o endereço do painel, pros botões de entrar e criar conta abrirem ele.

## Publicação

A API, o painel e a landing page são publicados como três serviços separados. Publique nesta ordem, porque cada um precisa do endereço do anterior.

1. Crie um banco PostgreSQL 16 e copie a URL de conexão.
2. Publique a API a partir de `backend/`, usando o `Dockerfile` dela. Ela aplica as migrations ao iniciar e escuta em `PORT` (8000 se não estiver definida). Use `/health` como health check.
3. Publique o painel a partir de `frontend/` como projeto Next.js.
4. Publique a landing page a partir de `landing/` como projeto Next.js.
5. Defina `CORS_ORIGINS` na API com o endereço final do painel e reinicie.

| Serviço | Variável | Valor |
| --------- | --------------------- | --------------------------------------------------------------------------- |
| API       | `DATABASE_URL`        | URL de conexão do banco de produção |
| API       | `SECRET_KEY`          | Chave nova, com pelo menos 32 caracteres: `python -c "import secrets; print(secrets.token_hex(32))"` |
| API       | `ALGORITHM`           | `HS256`                                                                     |
| API       | `TOKEN_EXPIRED`       | Duração da sessão em minutos |
| API       | `CORS_ORIGINS`        | Endereço do painel, como `https://app.example.com`, sem barra no final |
| API       | `RESEND_API_KEY`, `MAIL_FROM`, `APP_URL` | Opcional, pra recuperação de senha: chave do Resend, remetente em um domínio verificado e endereço do painel |
| API       | `CLIENT_IP_HEADER`    | Só fora do Railway: cabeçalho em que o proxy da hospedagem escreve o endereço do visitante, como `x-real-ip`. O proxy precisa descartar o valor enviado pelo visitante |
| API       | `ENVIRONMENT`         | Só fora do Railway: `production`, que desliga o `/docs` |
| Dashboard | `NEXT_PUBLIC_API_URL` | Endereço da API |
| Dashboard | `NEXT_PUBLIC_SITE_URL` | Endereço da landing page, aberto pelo logo |
| Dashboard | `NEXT_PUBLIC_COOKIE_DOMAIN` | Domínio compartilhado com a landing page, como `example.com`, pra ela reconhecer quem já entrou |
| Landing   | `NEXT_PUBLIC_APP_URL` | Endereço do painel |
| Landing   | `NEXT_PUBLIC_SITE_URL` | Endereço da landing page |

O Next.js lê as variáveis `NEXT_PUBLIC_` durante o build, então gere um build novo depois de mudar qualquer uma.

## Rodar os testes

Os testes precisam de um banco PostgreSQL só deles, porque apagam e recriam todas as tabelas. Crie um vazio e coloque o endereço em `backend/.env.test`:

```text
DATABASE_URL_TEST=postgresql://user:password@localhost:5433/nidaris_test
```

As outras variáveis vêm de `backend/.env`.

```bash
cd backend
pip install -r requirements-dev.txt
pytest
```

O projeto tem hoje **247 testes**, que cobrem autenticação, validação do cadastro, operações de CRUD, isolamento multi-tenant, regras de negócio, pagamento de aluguéis, impostos, quadros, arquivo e lixeira, importação de Excel, paginação e limites de requisição.

Os cenários de segurança incluem:

* isolamento de leitura entre proprietários;
* validação do dono nas operações de escrita;
* validação das datas do contrato;
* validação do dono dos registros relacionados.

## Roadmap

* [x] Arquitetura base do projeto
* [x] Modelos do banco
* [x] Autenticação
* [x] Multi-tenancy
* [x] Endpoints de CRUD
* [x] Testes automatizados
* [x] Ambiente Docker
* [x] Paginação e filtros
* [x] Notas
* [x] Documentação
* [x] Integração com o frontend
* [x] Landing page
* [x] Pagamentos e relatórios do que foi recebido
* [x] Preparação pra produção
* [x] Recuperação de senha
* [x] Arquivo, lixeira e quadros
* [ ] Confirmação de email

## Situação atual

A primeira versão completa do Nidaris está funcionando, com:

* Autenticação JWT
* Isolamento de dados multi-tenant
* Cinco recursos principais e notas
* API REST
* PostgreSQL
* Migrations de banco de dados
* Docker
* Testes automatizados
* Painel web
* Landing page

### Limitações atuais

Algumas coisas ainda não fazem parte da versão atual:

* Os pagamentos são registrados à mão; não tem integração com banco nem Pix.
* Os relatórios são calculados no navegador, a partir das listas completas.
* Ainda não dá pra editar o perfil.
* O cadastro confere o formato do email, mas não envia mensagem de confirmação.
* A contagem de tentativas de login fica na memória, então zera quando a API reinicia e não é compartilhada entre instâncias.
* O status do contrato não muda sozinho quando a data final passa.

### Próximos passos

* Histórico de eventos e mudanças
* Edição de perfil
* Confirmação de email
