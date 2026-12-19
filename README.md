# Steam Finder
Busca de jogadores por nick aproximado e jogo usando dados públicos da Steam.

## Publicação online
No Cloudflare Workers, importe este repositório GitHub, use `npm install` e `npx wrangler deploy`. Configure STEAM_API_KEY como segredo do Worker, nunca como variável pública ou arquivo do GitHub. A interface e a API são servidas pelo mesmo Worker. GitHub Pages isoladamente não executa o backend.

A busca usa um endpoint comunitário não documentado, pode falhar e não cobre todos os perfis. Bibliotecas privadas não são verificáveis. Limite inicial de 18 candidatos por consulta. Antes de divulgar publicamente, configure limitação de requisições no Cloudflare para proteger a cota da API.


## Steam Hub (v3.0)

O mesmo Worker agora publica uma central em /, o buscador de jogadores em
/finder.html e o organizador de conquistas em /achievements.html.
Mantenha o segredo STEAM_API_KEY que já está configurado e o binding D1 existente.
O nome do Worker e o arquivo wrangler.jsonc não mudam.

As conquistas vêm de GetSchemaForGame e GetGlobalAchievementPercentagesForApp.
A sincronização opcional usa SteamID64 e GetPlayerAchievements (dados públicos).
A interface nunca recebe a chave Steam. A raridade não é uma medida exata de dificuldade.

### Ollama no computador do usuário

A página de conquistas usa exclusivamente http://127.0.0.1:11434 para a IA;
nenhum prompt é encaminhado ao Cloudflare. Em Configurações, copie a origem
HTTPS do site e adicione à variável de usuário OLLAMA_ORIGINS do Windows
(preserve origens anteriores, separadas por vírgulas). Saia do Ollama pela
bandeja, reabra, clique em Detectar modelos e permita o acesso local solicitado
pelo navegador. Não configure OLLAMA_ORIGINS=* nem exponha a porta 11434.
Navegadores que bloqueiam acesso à rede local podem impedir esta conexão.
A IA não consulta guias automaticamente e as respostas são estimativas.

As análises e marcações manuais ficam no armazenamento do navegador.
A atualização da página depende do deploy Cloudflare associado ao repositório.

Teste local sem Steam real: `node smoke.mjs`.
