# Necrotério 13 — edição aprimorada

Jogo de terror em primeira pessoa feito com Three.js, com exploração, cinco fusíveis, lanterna, esconderijos, revólver e fuga. Esta versão preserva o jogo enviado e acrescenta detalhes 3D procedurais, animações de personagens, sustos ambientais, rádio com puzzle de memória, percurso opcional de parkour e salas cooperativas para até quatro sobreviventes.

## Requisitos

- Node.js 18 ou superior e npm.
- Navegador moderno com WebGL.
- A página carrega Three.js r128 pelo CDNJS; é necessária conexão à internet para obter essa biblioteca.

## Instalar, verificar e iniciar

Na pasta do projeto:

```bash
npm ci
npm run check
npm test
npm start
```

Abra `http://localhost:3001`. O servidor entrega a página e os arquivos estáticos, além do WebSocket cooperativo em `/ws`. A rota `http://localhost:3001/health` informa se o servidor está ativo.

## Jogar em cooperação

Escolha o mesmo código de sala em cada cliente e pressione **Cooperativo · 2–4**. Compartilhe o link pelo botão **Copiar código** ou envie o código da sala. O anfitrião autoritativo coordena a criatura; posições, fusíveis, portas, a solução do rádio e o resultado da missão são sincronizados. As salas aceitam até quatro jogadores e permitem reconexão da vaga por 30 segundos.

Para testar em mais de um dispositivo na mesma rede local, inicie o servidor em um computador e abra `http://IP_DO_COMPUTADOR:3001` nos demais; libere a porta 3001 no firewall, se necessário. Para partidas pela internet, hospede o projeto como um **Web Service Node.js**. O arquivo `render.yaml` já deixa a configuração principal pronta para o Render: `npm ci`, `npm start` e health check em `/health`. Não use Static Site para o backend WebSocket.

O servidor aceita `PORT` e `HOST` via ambiente (padrão `3001` e `0.0.0.0`). `ALLOWED_ORIGINS` pode definir uma lista separada por vírgulas de origens permitidas ao hospedar atrás de proxy ou em outra origem.

No Render, abra o jogo pela URL HTTPS do próprio Web Service. O cliente usa automaticamente `wss://.../ws`. Se o frontend ficar em outro domínio, defina antes dos scripts `window.N13_WS_URL = "wss://seu-backend.onrender.com/ws"` e configure `ALLOWED_ORIGINS` com a origem HTTPS do frontend. O estado das salas continua em memória: reinício, redeploy ou suspensão encerra as partidas ativas.

## Controles

- **WASD** mover, **Shift** correr, **mouse** olhar, **Espaço** saltar.
- **F** lanterna, **U** luz UV quando obtida, **E** interagir, **M** mapa, **J** diário, **R** recarregar.
- **Clique** atirar. Mire no rosto da criatura e use a lanterna para afugentá-la.
- Em celular, use o joystick e os botões na tela; o botão **Pular** participa do parkour.
- Perto do rádio, observe a sequência de quatro pulsos e repita pelas teclas **1–3** ou pelos botões coloridos. O parkour é opcional; saltos usam gravidade, plataformas móveis e checkpoints.

## Arquivos

- `public/index.html`: interface, estilos e controles.
- `public/game.js`: jogo original, renderização e simulação principal.
- `public/enhancements.js`: criatura e personagens detalhados, parkour, rádio, sustos e cliente de rede.
- `server/server.js`: servidor HTTP/WebSocket, protocolo `n13-room-v2` e regras autoritativas da sala.
- `test/server.test.js`: testes de saúde, salas, capacidade, poses, reconexão e ações.

Os testes executados nesta entrega são os comandos `npm run check` e `npm test`. Eles cobrem sintaxe e integração do servidor; não substituem uma sessão de teste visual em navegador nem uma partida pela internet.
