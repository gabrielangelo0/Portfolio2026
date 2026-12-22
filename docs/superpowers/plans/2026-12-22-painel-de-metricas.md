# Painel de métricas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Coletar métricas anônimas de `/` e `/drive` e mostrá-las em um painel `/admin` próprio.

**Architecture:** Um cliente leve enfileira eventos e os envia com `sendBeacon` para `/api/collect`, que enriquece e grava em Postgres. `/admin` é renderizado no servidor, protegido por autenticação básica, com gráficos em SVG. O 3D é observado de fora (`useGameStore`, `carState`), sem tocar no canvas.

**Tech Stack:** Next.js 15 (App Router), TypeScript, `postgres` (postgres.js), `tsx` + `node --test`, PostgreSQL 16 local e Neon em produção.

**Spec:** `docs/superpowers/specs/2026-12-22-painel-de-metricas-design.md`

## Global Constraints

- Nenhum cookie para visitantes; o IP nunca é gravado.
- Variáveis: `DATABASE_URL`, `ADMIN_PASSWORD`, `ANALYTICS_SECRET`. Sem `ADMIN_PASSWORD`, `/admin` fica fechado.
- A coleta nunca quebra nem atrasa o site; sem banco, o site funciona igual.
- Sem biblioteca de gráficos; única dependência de produção nova: `postgres`.
- Textos do painel em português. Dias agrupados em `America/Sao_Paulo`.
- Não commitar sem o dono pedir. As alterações já pendentes em `app/Products.tsx`, `app/globals.css` e `lib/data.ts` são do dono: preservar e não incluir. Estilo do painel vai em `app/admin/admin.css`.

## Review Focus

- Banco fora do ar ou `DATABASE_URL` ausente: `/api/collect` responde 204 e o site segue normal (Task 2).
- `sessionStorage`/`localStorage` bloqueados: o rastreador não lança erro (Task 3).
- Período sem nenhum dado: o painel mostra zeros, sem `NaN` nem erro (Task 5).
- Payload gigante ou malformado: recusado sem gravar (Tasks 1 e 2).
- `utm_source` com `=HYPERLINK(...)` ou HTML: inofensivo no CSV e na tela (Task 7).

## Arquivos

| Arquivo | Responsabilidade |
| --- | --- |
| `lib/analytics/core.ts` | tipos, validação, user-agent, origem, hash (funções puras) |
| `lib/analytics/db.ts` | conexão, esquema, gravação |
| `lib/analytics/queries.ts` | consultas do painel |
| `lib/analytics/client.ts` | fila e envio no navegador |
| `app/api/collect/route.ts` | recebe os lotes |
| `components/analytics/PageTracker.tsx` | cliques, rolagem, tempo, erros, desempenho |
| `components/analytics/DriveTracker.tsx` | zonas, percurso, segredos |
| `middleware.ts` | senha do `/admin` |
| `app/admin/*` | painel |
| `tests/analytics/*.test.ts` | testes |

---

### Task 1: Núcleo puro

**Files:** Create `lib/analytics/core.ts`, `tests/analytics/core.test.ts`; Modify `package.json` (dev dep `tsx`; script `"test": "node --import tsx --test tests/analytics/*.test.ts"`).

**Interfaces (Produces):**
- `EVENT_TYPES = ["pageview","click","scroll","section","engagement","error","vital","shot","game_start","zone","teleport","secret","position"]`
- `type AnalyticsEvent = { type: EventType; path: string; name?: string; props?: Record<string, string|number|boolean>; at: number }`
- `type Batch = { visitId: string; context: VisitContext; events: AnalyticsEvent[] }`
- `type VisitContext = { referrer: string; utmSource: string; utmMedium: string; utmCampaign: string; screenW: number; screenH: number; lang: string }`
- `parseBatch(input: unknown): Batch | null` — no máximo 50 eventos; strings cortadas em 300 caracteres; `props` no máximo 12 chaves; `path` começa com `/` e não é `/admin`; `at` é substituído pelo horário do servidor se distar mais de 1 dia.
- `parseUserAgent(ua: string): { device: "mobile"|"tablet"|"desktop"; browser: string; os: string; bot: boolean }`
- `referrerHost(referrer: string, ownHost: string): string` — `""` para vazio, inválido ou o próprio site.
- `visitorHash(secret: string, date: Date, ip: string, ua: string): string` — SHA-256 hex, data em UTC.

- [ ] **Step 1:** Escrever os testes: `parseBatch` rejeita `null`, 51 eventos, tipo desconhecido e `path:"/admin"`; corta string de 1000 para 300; iPhone → `mobile/Safari/iOS`; Chrome no Mac → `desktop/Chrome/macOS`; `Googlebot` → `bot:true`; `referrerHost("https://www.linkedin.com/feed","gabriel.devfly.net") === "linkedin.com"` e próprio host → `""`; o hash muda no dia seguinte e não contém o IP.
- [ ] **Step 2:** `npm test` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar as funções.
- [ ] **Step 4:** `npm test` → PASS.

### Task 2: Banco e endpoint

**Files:** Create `lib/analytics/db.ts`, `app/api/collect/route.ts`, `tests/analytics/collect.test.ts`, `.env.example`; Modify `package.json` (`postgres`).

**Interfaces:**
- Consumes: Task 1.
- Produces: `getSql(): Sql | null` (null sem `DATABASE_URL`; `prepare:false`, `connect_timeout: 5`); `ensureSchema(sql): Promise<void>` (uma vez por processo); `saveBatch(sql, batch, visit: ServerVisit): Promise<void>`; `POST(request: Request): Promise<Response>`.
- `visits(id text pk, visitor text, started_at timestamptz, last_seen_at timestamptz, entry_path text, referrer text, utm_source text, utm_medium text, utm_campaign text, country text, region text, city text, device text, browser text, os text, screen_w int, screen_h int, lang text)`
- `events(id bigserial pk, visit_id text references visits on delete cascade, at timestamptz, type text, path text, name text, props jsonb)`; índices em `events(at)`, `events(visit_id)`, `visits(started_at)`.

Geo vem de `x-vercel-ip-country`, `-country-region`, `-city` (decodificar com `decodeURIComponent` protegido). IP de `x-forwarded-for`. Sem `ANALYTICS_SECRET`, não grava.

- [ ] **Step 1:** Subir um Postgres 16 descartável no scratchpad (`initdb`, `pg_ctl -o "-p 54329"`).
- [ ] **Step 2:** Testes: lote válido grava 1 visita e N eventos; reenvio do mesmo `visitId` não duplica a visita e atualiza `last_seen_at`; `Origin` de outro host → 403; corpo acima de 64 KB → 413; JSON inválido → 400; bot → 204 sem gravar; sem `DATABASE_URL` → 204; banco inacessível → 204.
- [ ] **Step 3:** `npm test` → FAIL.
- [ ] **Step 4:** Implementar. Falha de banco é registrada com `console.error` e responde 204.
- [ ] **Step 5:** `npm test` → PASS.

### Task 3: Coleta na página

**Files:** Create `lib/analytics/client.ts`, `components/analytics/PageTracker.tsx`, `tests/analytics/client.test.ts`; Modify `app/layout.tsx`, `app/HomeContent.tsx`, `app/Products.tsx`, `components/ui/LanguageToggle.tsx`, `components/ui/Overlay.tsx`, `components/ui/Minimap.tsx`.

**Interfaces:**
- Produces: `track(type: EventType, data?: { name?: string; props?: AnalyticsEvent["props"] }): void`; `flush(): void`; `isExcluded(): boolean`.
- Exclusão: `localStorage["portfolio:owner"]` presente, `?__heatmap=1`, caminho `/admin` ou `navigator.webdriver`.
- Visita: id em `sessionStorage["portfolio:visit"]`, com o contexto da primeira página (referrer e UTM).
- Envio: a cada 5 s, ao juntar 20 eventos e em `pagehide`/`visibilitychange`.

Eventos: `pageview`; `click` com `name` = `data-track` mais próximo (senão tag + texto de até 60 caracteres) e `props {x, y, href?, outbound?}`, onde `x`,`y` são frações de 0 a 1 do conteúdo rolável de `.reader` (senão do documento); `scroll` com `props.depth` máximo (0–100) da `.reader`; `section` com `props.ms` por `<section>`; `engagement` com `props.ms` só com a aba visível; `error` (máximo 5 por página); `vital` LCP, CLS e TTFB via `PerformanceObserver`; `shot` ao abrir capturas.

`data-track`: `email`, `link:<rótulo>`, `project:<id>`, `product:<id>:<kind>`, `shots:<id>`, `lang:<pt|en>`, `drive-pill`, `get-in-car`, `map-open`, `compass:<id>`, `panel-link:<id>`.

- [ ] **Step 1:** Testes com `window`/storage falsos: storage que lança não propaga erro; `portfolio:owner` impede o envio; 20 eventos disparam um envio; o `visitId` se mantém entre chamadas.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar cliente, rastreador e atributos; no rodapé, acrescentar em PT "Sem cookies; apenas métricas anônimas." (equivalente em EN).
- [ ] **Step 4:** `npm test` → PASS; `npx tsc --noEmit` sem erros.

### Task 4: Coleta no 3D

**Files:** Create `components/analytics/DriveTracker.tsx`, `tests/analytics/drive.test.ts`; Modify `app/drive/page.tsx`.

**Interfaces:** Consumes `track`; `useGameStore.subscribe`; `carState`. Produces `driveEvents(prev: Snapshot, next: Snapshot, now: number)` retornando os eventos, com `Snapshot = { started, activeZone, teleportNonce, teleportId, foundSecrets }`.

`zone` é emitido ao sair (ou em `pagehide`) com `name` = id e `props.ms`. `position` a cada 2 s, só com o carro em movimento, `props {x, z}` com uma casa decimal, máximo 300 por visita.

- [ ] **Step 1:** Testes: largada gera `game_start`; entrar e sair gera um `zone` com a duração certa; novo nonce gera `teleport`; segredo novo gera `secret`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` → PASS.

### Task 5: Senha e consultas

**Files:** Create `middleware.ts`, `lib/analytics/queries.ts`, `tests/analytics/admin.test.ts`.

**Interfaces:**
- `middleware` com matcher `/admin/:path*`: 503 sem `ADMIN_PASSWORD`; 401 com `WWW-Authenticate: Basic` sem senha correta (usuário ignorado).
- `type Filters = { days: 1|7|30|90|365; path?: "/"|"/drive"; device?: "mobile"|"tablet"|"desktop" }`; `parseFilters(params): Filters` (padrão 30).
- `overview(sql,f)` → `{ visitors, visits, avgDurationMs, bounceRate, previous: {...}, daily: {day, visits, visitors}[] }`
- `breakdown(sql,f,dim)` → `{ label, count }[]`, `dim` em `referrer|utm_source|utm_campaign|country|city|device|browser|os|screen|lang`
- `clickRanking`, `clickPoints(sql,f)` → `{x,y}[]`; `zoneStats` → `{id, visits, totalMs}[]`; `positions` → `{x,z}[]`; `journeys(sql,f,page)`; `journey(sql,visitId)`; `health(sql,f)` → vitals (mediana e p75) e erros agrupados; `exportRows(sql,f)`.

Rejeição = 1 pageview, nenhum clique e menos de 10 s ativos. Consultas sempre parametrizadas.

- [ ] **Step 1:** Testes: os três casos de senha; banco vazio devolve zeros finitos; com dados semeados conferir visitantes, rejeição, ranking e zonas; filtro por aparelho.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` → PASS.

### Task 6: Painel

**Files:** Create `app/admin/layout.tsx`, `app/admin/page.tsx`, `app/admin/admin.css`, `app/admin/ui.tsx`, `app/admin/OwnerFlag.tsx`.

**Interfaces:** Consumes Task 5. Produces `StatTile`, `BarList`, `DailyChart`, `Nav` em `ui.tsx`.

`dynamic = "force-dynamic"`, `robots: noindex`. Filtros por query string. Seções: visão geral, origem, aparelhos, cliques, 3D (zonas), desempenho e erros. Sem banco, mostrar o que configurar. `OwnerFlag` grava `portfolio:owner`. O seletor de idioma fica oculto no painel. Ler a skill `dataviz` antes dos gráficos.

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** `npm run build` sem erros; conferir no navegador com dados locais, em largura de celular e computador.

### Task 7: Mapas de calor, jornadas, links e CSV

**Files:** Create `app/admin/heatmap/page.tsx`, `app/admin/heatmap/Heatmap.tsx`, `app/admin/world/page.tsx`, `app/admin/journeys/page.tsx`, `app/admin/journeys/[id]/page.tsx`, `app/admin/links/page.tsx`, `app/admin/links/LinkBuilder.tsx`, `app/admin/export/route.ts`, `lib/analytics/csv.ts`, `tests/analytics/csv.test.ts`.

**Interfaces:** Consumes Task 5. Produces `toCsv(rows: Record<string, unknown>[]): string`.

- Mapa de calor: iframe de `/?__heatmap=1` (375 ou 1280 de largura, escalado) com um canvas que acompanha o `scrollTop` de `.reader`; o aparelho escolhido filtra os pontos.
- Mapa 3D: SVG visto de cima usando `ARENA`, `projects`, `RAMPS`, `HOUSES` e a pista, com densidade das posições.
- Links: `https://gabriel.devfly.net/?utm_source=…&utm_medium=…&utm_campaign=…`, com predefinições LinkedIn, currículo, WhatsApp, GitHub e e-mail.
- CSV: `/admin/export` (coberto pela senha).

- [ ] **Step 1:** Testes de `toCsv`: aspas e vírgulas escapadas; células que começam com `= + - @` recebem `'`; lista vazia → `""`.
- [ ] **Step 2:** `npm test` → FAIL; implementar; `npm test` → PASS.
- [ ] **Step 3:** Implementar as páginas.
- [ ] **Step 4:** Ponta a ponta no navegador: visitar `/?utm_source=teste`, clicar, rolar, dirigir em `/drive`, conferir os números em `/admin`; desligar o banco e confirmar que o site funciona; `npm run build`.

### Depois (dono)

Criar o Neon na Vercel, definir as três variáveis e autorizar commit e deploy.
