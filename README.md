# Finance Control

Central financeira pessoal completa: Dashboard, Entradas, Compras/Gastos, Lista de Desejos
(com previsão semanal integrada à Agenda), Investimentos (metas, fluxo semanal, simulador),
Agenda Financeira, Indicadores e Configurações — tudo orientado a dados reais que você
cadastra, sem nenhum valor fictício pré-carregado.

## Como rodar localmente

Pré-requisito: [Node.js](https://nodejs.org) 18 ou mais recente instalado.

```bash
npm install
npm run dev
```

Isso abre o app em `http://localhost:5173`.

## Como gerar a versão de produção

```bash
npm run build
npm run preview   # opcional, serve a build localmente para conferir
```

Os arquivos finais ficam em `dist/` — você pode hospedar essa pasta em qualquer serviço
estático (Vercel, Netlify, GitHub Pages, um servidor próprio, etc.).

## Persistência de dados

O app tenta salvar os dados em camadas, na seguinte ordem:

1. **API de artifacts do Claude.ai** (`window.storage`) — só existe se este código estiver
   rodando dentro de um artifact publicado no claude.ai. Fora de lá, essa camada é
   automaticamente ignorada.
2. **`localStorage` do navegador** — é o que vai valer ao rodar este projeto normalmente
   (`npm run dev` ou uma build hospedada). Os dados ficam salvos **neste navegador,
   neste dispositivo**. Limpar os dados do site, trocar de navegador ou de computador
   faz o app não encontrar mais os dados salvos.
3. **Memória (fallback final)** — se nem `localStorage` estiver disponível (ex: modo
   privado bloqueando), os dados existem só enquanto a aba estiver aberta.

Por isso, o próprio app mostra periodicamente um lembrete para exportar um backup em
JSON (Configurações → Dados e backup, ou o banner que aparece no topo das telas). Esse
backup pode ser reimportado a qualquer momento — inclusive já na tela de criação de conta,
se você estiver configurando o app pela primeira vez num navegador novo.

## Estrutura do projeto

```
finance-control/
├── index.html          — ponto de entrada HTML, carrega as fontes (Sora, Inter, JetBrains Mono)
├── package.json
├── vite.config.js
├── public/
│   └── favicon.svg      — ícone da aba do navegador (a mesma logo moeda + avião)
└── src/
    ├── main.jsx          — monta o React na página
    ├── index.css         — reset mínimo global
    └── App.jsx           — aplicação inteira (componentes, cálculos financeiros, estilos)
```

Todo o app vive em `src/App.jsx` num único arquivo — os estilos são CSS-in-JS via tags
`<style>` dentro dos próprios componentes, sem dependência de Tailwind ou de um build de
CSS separado.

## Segurança da senha local

A tela inicial pede a criação de uma senha de acesso. Ela é transformada em hash
(SHA-256 com salt aleatório, via `crypto.subtle`) antes de ser salva — o texto da senha
em si nunca é gravado. Não existe recuperação automática de senha: esquecer a senha
significa apagar os dados locais e, se houver, restaurar a partir de um backup JSON.

Isso é uma camada de privacidade local (evita que alguém com acesso casual ao dispositivo
veja seus dados), não uma autenticação de nível bancário — não há servidor validando
credenciais nem criptografia da base em repouso.
