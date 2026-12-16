# Steam Finder
Busca de jogadores por nick aproximado e jogo usando dados públicos da Steam.

## Publicação online
No Cloudflare Workers, importe este repositório GitHub, use `npm install` e `npx wrangler deploy`. Configure STEAM_API_KEY como segredo do Worker, nunca como variável pública ou arquivo do GitHub. A interface e a API são servidas pelo mesmo Worker. GitHub Pages isoladamente não executa o backend.

A busca usa um endpoint comunitário não documentado, pode falhar e não cobre todos os perfis. Bibliotecas privadas não são verificáveis. Limite inicial de 18 candidatos por consulta. Antes de divulgar publicamente, configure limitação de requisições no Cloudflare para proteger a cota da API.
