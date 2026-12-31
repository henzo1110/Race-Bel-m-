# Reta Clássica BR — Arrancada Noturna em Belém do Pará

Jogo de arrancada 2D no navegador ambientado na orla noturna de **Belém do Pará** (Baía do Guajará, Ver-o-Peso, Estação das Docas, Theatro da Paz, Basílica de Nazaré, Forte do Presépio e Farol do Mangal das Garças), com **5 carros clássicos** em ordem crescente de potência:

1. **VW Fusca 1967**
2. **Fiat Uno Mille Way Economy 2009**
3. **VW Gol GTI 1989**
4. **GM Opala SS 4100 1976**
5. **Chrysler 300 Convertible 1970**

## Modo Horizontal e Tela Cheia
- O jogo é otimizado para tela deitada (`landscape`) com suporte a **Tela Cheia** (`F` ou botão no topo).

## Como publicar na Vercel (evitando erro 404)
1. Suba esta pasta para um repositório no **GitHub** (o arquivo `package.json` e o `index.html` precisam estar na **raiz** do repositório).
2. Na Vercel, em **Settings → Build & Development Settings**, confira se está assim:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `./` (vazio / pasta onde está o `package.json`)
   - **Install Command:** `npm install`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Faça um **Redeploy** após atualizar os arquivos. O `vercel.json` já redireciona todas as rotas para `index.html` preservando os arquivos estáticos em `dist/`.

### Ou via terminal (Vercel CLI)
```bash
npm install
npx vercel --prod
```

## Rodando localmente
```bash
npm install
npm run dev
```
