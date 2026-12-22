import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Endereço do app (frontend/). Em produção, defina NEXT_PUBLIC_APP_URL com o domínio real.
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
// O app abre direto no formulário de cadastro com ?modo=cadastro.
const SIGNUP_URL = `${APP_URL}/?modo=cadastro`

// O desenho da página fica em content/pagina.html e a animação em public/js/cena.js.
const html = readFileSync(join(process.cwd(), 'content/pagina.html'), 'utf8')
  .replaceAll('{{APP}}', APP_URL)
  .replaceAll('{{CADASTRO}}', SIGNUP_URL)

export default function Page() {
  return <div suppressHydrationWarning dangerouslySetInnerHTML={{ __html: html }} />
}
