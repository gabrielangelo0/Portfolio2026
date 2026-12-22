# Painel de métricas do portfólio

Data: 2026-12-22 · Tamanho: projeto

## Intenção

Saber de onde vêm as visitas, o que as pessoas clicam e onde passam tempo, para melhorar o portfólio com base em dados. O painel é próprio e deve ser fácil de evoluir.

## Objetivos

- Registrar origem, campanha, localização aproximada, aparelho, navegador, idioma, cliques, rolagem e tempo, nas duas experiências (`/` e `/drive`).
- Mostrar tudo em `/admin`, filtrável por período, página e aparelho.
- Permitir olhar uma visita específica, evento a evento.

## Fora do escopo

- Identificar a pessoa que visitou.
- Gravação de tela.
- Cookies para visitantes.
- Alertas, relatórios por e-mail e testes A/B.

## O que não pode acontecer

- A coleta deixar o site mais lento ou quebrar a página quando o banco falhar.
- Alguém sem senha ver os dados.
- Robôs e as visitas do dono distorcerem os números.

## Abordagens

1. **Painel próprio (escolhida).** Coleta, banco e painel no próprio projeto. Controle total; mais trabalho e sem gravação de tela.
2. **PostHog.** Pronto e com gravação de sessões, mas o painel é deles.
3. **PostHog + `/admin`.** Coleta pronta, limitada pelo formato e pelos limites da API.

Escolha do dono: a 1.

## Como funciona

Tudo abaixo é proposta de quem vai construir, sujeita à aprovação.

### Coleta

- Um módulo cliente (`lib/analytics.ts`) enfileira eventos e os envia em lotes para `POST /api/collect` com `sendBeacon`.
- O servidor acrescenta país, região e cidade (cabeçalhos da Vercel), interpreta o user-agent, descarta robôs e grava.
- O IP não é guardado. O visitante é um hash de sal diário + IP + user-agent, então quem volta em outro dia conta como novo.
- O sal diário vem de um segredo em variável de ambiente combinado com a data.
- A visita é identificada por um id em `sessionStorage`.
- O endpoint só aceita a própria origem, limita o tamanho do lote e valida cada campo.

### Eventos

| Onde | Eventos |
| --- | --- |
| Geral | página vista, origem (referrer e UTM), tempo ativo, saída, erro de JavaScript, desempenho de carregamento |
| `/` | cliques (posição e elemento), links externos, e-mail, profundidade de rolagem, tempo por seção, capturas abertas, troca de idioma |
| `/drive` | entrou no carro, zona visitada e tempo nela, atalho do menu usado, mapa aberto, link aberto no painel, segredo achado, posição do carro por amostragem |

Os elementos importantes recebem `data-track="nome"`, para o ranking não depender do texto nem do idioma.

### Banco

Postgres (Neon, pela integração da Vercel). Duas tabelas: `visits` (origem, local, aparelho) e `events` (tipo, página, nome, propriedades em JSON, horário). Os dados ficam guardados até o dono apagar.

### Painel `/admin`

- Acesso por senha (autenticação básica do navegador, `ADMIN_PASSWORD` em variável de ambiente). Sem a variável, o acesso fica fechado.
- **Visão geral:** visitantes, visitas, duração, rejeição, comparação com o período anterior e gráfico por dia.
- **Origem:** referrers, campanhas, países, cidades.
- **Aparelhos:** tipo, navegador, sistema, tamanho de tela, idioma.
- **Cliques:** ranking e mapa de calor desenhado sobre a própria página, separado entre celular e computador.
- **3D:** zonas mais visitadas, tempo em cada uma e mapa de calor visto de cima do percurso do carro.
- **Jornadas:** lista de visitas e a linha do tempo de cada uma.
- **Links:** gerador de link com UTM para LinkedIn, currículo, WhatsApp e afins, porque muitas dessas origens chegam sem referrer.
- **Desempenho e erros:** tempos de carregamento e erros de JavaScript, por página e aparelho.
- **Exportar:** CSV do período.

O painel não apaga dados; quem precisar apaga direto no console do Neon.

Abrir o `/admin` marca o navegador em `localStorage` e as visitas dele deixam de ser contadas.

### Privacidade

O rodapé continua dizendo que não há cookies e passa a mencionar que há métricas anônimas.

## Passos que dependem do dono

- Criar o banco Neon na Vercel e aceitar os termos.
- Definir `ADMIN_PASSWORD` e o segredo do hash nas variáveis de ambiente.
- Autorizar o deploy.

## A critério de quem constrói

Nomes de arquivos, layout do painel, biblioteca de gráficos (de preferência nenhuma, SVG simples) e detalhes das consultas.

## Como verificar

Banco local ou de teste, visitas geradas no navegador nas duas experiências, conferência dos números no painel, `next build` sem erros e site funcionando com o banco desligado.
