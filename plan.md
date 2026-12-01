# Plano — Necrotério 13 (aprimoramento)

## Escopo e identidade

Atualizar o jogo Three.js enviado sem substituir sua identidade, a perspectiva em primeira pessoa, o mapa e a missão dos cinco fusíveis e fuga. Preservar controles de teclado e toque, lanterna, esconderijos, diário, pistas, revólver, perseguição da criatura e cooperação. Entregar o projeto-fonte portátil, sem publicar nem configurar hospedagem remota.

## Direção visual e interação

Manter o terror industrial-clínico e a paleta verde-pálida, ferrugem e sombras do jogo existente. Usar geometria procedural leve para dar à criatura uma silhueta assimétrica e anatômica, ao cenário detalhes metálicos e aos sobreviventes equipamento legível. Animações ficam presas aos objetos-raiz lógicos, enquanto efeitos de câmera, sons direcionais e aparições curtas reforçam sustos sem alterar colisões. Respeitar `prefers-reduced-motion` ao reduzir os sustos de investida.

## Implementação

- Extrair o script inline para `public/game.js`, mantendo interface e estilos em `public/index.html`; carregar `public/enhancements.js` como camada de melhorias sem substituir a missão base.
- Acrescentar detalhes 3D à criatura, avatares remotos com membros animados, braços em primeira pessoa, elementos ambientais e animações de estado.
- Integrar gravidade, saltos, plataformas estáticas e móveis, queda, respawn e checkpoints num percurso opcional, mais uma relíquia de recompensa.
- Acrescentar rádio com sequência determinística de quatro sinais, pistas e prêmio; validar e sincronizar a solução cooperativa no servidor.
- Variar sustos ambientais (sombra, sussurro, apagão e investida), som estéreo, flash de tela e impacto de câmera com cooldowns.
- Manter movimento próprio do jogador no cliente e interpolar outros jogadores; o anfitrião coordena a IA da criatura. O servidor valida salas, assentos, estado de missão, ações próximas, autoridade, códigos, limites, heartbeat e reconexão; o protocolo é `n13-room-v2`.
- Servir os arquivos estáticos e `/health` pela mesma origem do WebSocket, com instruções de execução e limitações de hospedagem em `README.md`.
- Preparar `render.yaml` para um Web Service Node.js no Render e aceitar `window.N13_WS_URL` somente quando o frontend e o backend forem separados; no cenário padrão, o cliente continua usando a mesma origem.

## Estrutura

- `public/index.html`: interface, estilos, HUD, controles e painel do rádio.
- `public/game.js`: renderização Three.js, simulação base, puzzles, IA, áudio e suporte ao hook de parkour.
- `public/enhancements.js`: modelos procedurais, animações, sustos, rádio, física adicional e cliente WebSocket.
- `server/server.js`: HTTP, salas WebSocket, protocolo e validação autoritativa.
- `test/server.test.js`: testes de integração do serviço e das ações cooperativas.
- `package.json` / `package-lock.json`: scripts e dependências reproduzíveis.
- `README.md`: requisitos, controles, instalação, teste e execução local.
