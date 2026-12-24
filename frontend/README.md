# Nidaris: dashboard

[Português](README.pt-BR.md)

Next.js 16 application with Tailwind CSS 4. All of its data comes from the API in `backend/`.

## How to run

Create `frontend/.env.local` with the API address:

```text
NEXT_PUBLIC_API_URL=http://localhost:8000
```

The logo opens the landing page at `http://localhost:3001`. For another address, set `NEXT_PUBLIC_SITE_URL`.

With the API running:

```bash
cd frontend
npm install
npm run dev
```

The dashboard opens at `http://localhost:3000`. A new account starts empty. Register the property and the client first, because the contract depends on both.

## Organization

| File | What it does |
|---|---|
| `lib/api.ts` | the only place that calls the API: token, error messages in Portuguese and types |
| `lib/auth.tsx` | login, sign-up, logout and current user |
| `lib/dashboard.ts` | loads the lists and calculates deadlines |
| `lib/aparencia.ts` | light and dark mode, brightness, text size, spacing and animations, saved on the device |
| `lib/painel.tsx` | what any screen can do: open a record, go to another screen already filtered, create a record |
| `lib/guardar.ts` | archive, move to the Trash and restore, with a notice of what goes along |
| `lib/animar.ts` | short animations for archiving, deleting and restoring; they respect Settings and the device |
| `lib/guardado.ts` | filters and search of each screen, to come back to the same place |
| `lib/csv.ts` | downloads the numbers of a chart as a spreadsheet |
| `lib/format.ts` | masks (CPF, CEP, phone, R$) and dates |
| `components/marca.tsx` | emblem, house facades and notices |
| `components/inicio.tsx` | home page: rents of the month and what needs attention |
| `components/blocos.tsx` | pages made of blocks that can be dragged, resized and hidden |
| `components/relatorios.tsx` | reports by subject |
| `components/graficos.tsx` | the chart used in all of them: columns, lines, bars or table |
| `components/busca.tsx` | search across properties, clients, contracts and services (Ctrl+K) |
| `components/fichas.tsx` | everything about a property, client, contract or service, linked to each other |
| `components/lista.tsx` | list or board of an area: search, sorting and actions on several records at once |
| `components/imoveis.tsx` | properties by condominium and by type |
| `components/aviso.tsx` | notice of what just happened, with Undo |
| `components/alugueis.tsx` | rent status, payment, reminder message and receipt |
| `components/modal.tsx` | window used across the dashboard |
| `components/confirmar.tsx` | asks before leaving, deleting or discarding |
| `components/entrada.tsx` | checks the account of someone arriving from the landing page already signed in |
| `components/configuracoes.tsx` | Settings: appearance, menu, Archived and Trash |
| `components/aparencia.tsx` | mode, brightness and sizes |
| `components/guardados.tsx` | list of the Trash and of archived records |
| `components/quadro.tsx` | properties, clients, contracts or services in columns the user creates and sorts |
| `components/resources.tsx` | properties, clients, contracts, services and notes, from one configuration per resource |
| `components/management-pages.tsx` | picks the menu page; My account |
| `app/page.tsx` | navigation, history of open records and general windows |
| `public/desenhos.svg` | drawings used on the pages |

To add a field, create the migration, the model and the schema in the backend. Then add the field to `fields`, `toForm` and `toPayload` of the resource in `resources.tsx`.

Every record name shown on a screen must open that record, with `abrir(tipo, id)` from `usePainel()`.

Colors are variables in `app/globals.css`. Always use the names (`bg-cartao`, `text-cinza`, `text-destaque`), never a fixed value, so the screen works in light and dark mode.

## Deleting and archiving

- Deleting only moves the record to the Trash. It leaves the lists and the calculations until it is restored. Only the Trash really erases it.
- Archiving takes it out of the lists and stops generating rent, but what was already received stays in the reports and taxes.
- A property takes its contracts and services along; a client takes their contracts. Restoring brings everything back.

## Where the numbers come from

- The home page uses only the `/dashboard` route, which already returns the rents of the month, the late ones and the pending items.
- Each month's rent is calculated from the contract: amount, period and due day. With no day filled in, the day the contract started is used. Only the payment is stored.
- Months before the contract was registered in the system do not count as late.
- In Reports, revenue is what was marked as received, and expenses are the services recorded in the month, except the canceled ones.
- Lists are loaded in full, in pages of 100, when a screen needs them and after each change. Search, filters and pagination happen in the browser.

## Deployment

The API address goes into the code during the build, so make a new build whenever you change `NEXT_PUBLIC_API_URL`. The deployment order and the variables are in the [main README](../README.md#deployment).

The access token is kept in `localStorage`, which a malicious script on the page can read. An `httpOnly` cookie is safer.
