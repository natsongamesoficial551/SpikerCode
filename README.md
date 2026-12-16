# SpikerCode 2.5.6

Aplicativo e CLI para Windows x64, baseados no OpenCode 2.5.1. O Desktop 2.5.6 usa o motor CLI 2.5.2. Esta versão substitui o pacote anterior, com tema dark violeta, banner, editor de instruções, melhoria de prompts e WarpRotate.

## Atualizar pelo aplicativo

Nas versões com o atualizador SpikerCode, use **Atualizar**. O aplicativo baixa o instalador pelo canal existente, valida a assinatura Ed25519, o tamanho e o SHA-256, fecha e reabre após instalar. Não é necessário baixar manualmente pelo navegador. Instalações para todos os usuários podem solicitar a autorização normal do Windows.

O identificador do instalador continua o mesmo das versões 2.3.x. O atualizador antigo reconhece `SpikerCode-2.5.6-Setup.exe` e `update.json` nesta release. A chave de atualização permanece a mesma; a chave privada não faz parte deste repositório.

## Conversas e arquivos

- O aplicativo continua usando `%APPDATA%\ai.spikercode.desktop` para dados e preferências do Desktop.
- O diretório `xdg\data\opencode` permanece no mesmo lugar. Quando existe `opencode-local.db`, ele continua sendo o banco escolhido; os arquivos WAL/SHM não são movidos ou apagados.
- As configurações ficam em `%USERPROFILE%\.config\opencode`. Arquivos existentes são preservados; configurações antigas do perfil são copiadas somente quando o destino ainda não existe.
- Projetos, arquivos criados pelos usuários e diretórios de dados não fazem parte do payload do instalador e não são apagados pela atualização.
- O serviço do SpikerCode usa `service-spikercode.json`, separado do serviço padrão do OpenCode. Isso não altera os provedores, credenciais ou permissões já configurados.
- O novo instalador não remove pastas antigas do aplicativo que possam conter arquivos do usuário. O código antigo foi substituído na árvore atual do repositório e continua recuperável pelo histórico Git.

## WarpRotate

O instalador baixa o cliente oficial Cloudflare WARP quando ele não existe no computador, valida a assinatura Authenticode da Cloudflare e inicia o MSI com a elevação normal do Windows. A dependência é instalada para o computador, inclusive quando o SpikerCode é instalado por usuário. Se o download ou a instalação falhar, a instalação do SpikerCode informa o erro.

No primeiro uso, abra o Cloudflare WARP, aceite os termos diretamente no cliente e conecte em modo WARP. O SpikerCode reutiliza a instalação e o registro existentes. **WarpRotate** desconecta e reconecta o túnel, aguarda a conexão e verifica o tráfego pelo endpoint de diagnóstico da Cloudflare. O resultado informa se o IP permaneceu igual; reconectar não garante um novo IP. A operação afeta a conexão do computador e pode interromper requisições em andamento.

As listas antigas de proxies são preservadas como arquivos pessoais, mas não são mais utilizadas. O endereço local do ProxyRotate é removido do ambiente do serviço na migração. Não há rotação por limites, créditos ou respostas dos provedores.

**Internet normal** desliga o WARP e usa a conexão normal do computador. **WarpRotate** volta a conectar pelo WARP. O estado é mostrado na barra do compositor.

## Provedor customizado

Em **Configurações → Provedores → Adicionar provedor customizado**, informe nome, Base URL (por exemplo, https://api.exemplo.com/v1) e API key. **Detectar modelos** consulta /models com a chave informada. Revise ou edite os IDs, um por linha, e salve. APIs sem descoberta podem ser cadastradas informando os modelos manualmente.

O provedor usa a API compatível com OpenAI. A configuração JSONC é preservada; a chave fica em um arquivo separado dentro do perfil local e não é distribuída. Após salvar, o serviço recarrega os provedores e os modelos aparecem no seletor.

As URLs pagas conhecidas do SpikerGateway (`/v1`) e a API oficial Venice (`/api/v1`) usam o adaptador nativo Venice. Ele preserva as assinaturas e o raciocínio do provedor ao continuar chamadas de ferramentas. A adaptação de configurações existentes troca somente o adaptador, conserva IDs, modelos, URL e chave e guarda uma cópia exata em `migration-backups/venice-provider` no perfil. Outros provedores e rotas continuam com sua configuração original. Não há troca automática de modelo, redução de cota ou reenvio de mensagens nessa adaptação.

## Instruções e prompt

**Instruções** lê e salva diretamente o `AGENTS.md` da pasta de configuração. Desligar preserva o arquivo e deixa de aplicar seu conteúdo às novas chamadas, inclusive na mesma conversa. Instruções dos projetos são independentes. O texto não é duplicado nas preferências de aparência.

**Melhorar** usa o modelo conectado ou organiza o pedido localmente quando ele estiver indisponível, informando o modo usado. **Desfazer** restaura o texto anterior. Melhorar não envia o prompt como tarefa de execução.

## Código e build

- `app/` contém as personalizações do Desktop e a integração do canal assinado.
- `runtime/` contém migração de perfil, inicializadores, integração WARP e controle do AGENTS.
- `upstream/spikercode.patch` contém as alterações do CLI contra o commit `d98c6c183c72d0f9aa66108721b2a27c04936df2` de `anomalyco/opencode` (`v2.5.1`).
- `installer/` contém o instalador Inno Setup, com o AppId legado preservado.

Use Node 26 e Bun 1.4.4 para reproduzir o build. Faça checkout do upstream fixado, aplique o patch e instale as dependências do workspace. Compile o CLI com:

```powershell
$env:OPENCODE_VERSION='2.5.2'
$env:OPENCODE_CHANNEL='spikercode'
$env:OPENCODE_TARGET='windows-x64-baseline'
$env:SPIKERCODE_CLI_NAME='SpikerCode'
bun run packages/cli/script/build.ts --skip-install --skip-web-ui --skip-ripgrep --outdir=C:/build/spikercode-cli
```

O Desktop carrega sua própria interface e desativa a interface web embutida do CLI. Ripgrep permanece disponível pelo mecanismo normal de dependências do motor.

Obtenha o Desktop oficial `opencode-desktop-win-x64.exe` de `anomalyco/opencode` v2.5.1, extraia seu `resources/app.asar`, `app.asar.unpacked` e o runtime Electron. Com as dependências deste repositório instaladas, monte o payload:

```powershell
npm ci
node scripts/build-release.mjs --desktop-asar C:/upstream/resources/app.asar --engine-root C:/upstream --cli C:/build/spikercode-cli/cli-windows-x64-baseline/bin/opencode.exe
```

Compile `installer/SpikerCode-Setup.iss` com Inno Setup 6. Para publicar, use o script com a chave Ed25519 local protegida por DPAPI e uma credencial GitHub autorizada. A publicação é feita primeiro como rascunho; cada asset é verificado antes de marcar a release como mais recente.

## Testes

`npm test` executa testes de preservação de perfis, instruções, compositor e reconexão WARP. O build também deve ser verificado com um perfil temporário contendo conversas e arquivos antes de publicar.

`node scripts/smoke-venice-provider.cjs` testa o adaptador Venice com o CLI distribuído, em perfil e servidor simulados locais: executa a leitura de um arquivo de teste e confere o histórico da ferramenta e os metadados de raciocínio no envio seguinte. Não usa chaves de clientes ou a API paga.

O SpikerCode preserva os direitos e a licença MIT do OpenCode e distribui os avisos de licença dos runtimes incluídos.

## Perfil incluído no instalador

O instalador inclui o pacote de AGENTS.md, agents e skills em runtime/profile-defaults. Ao instalar, prepara a configuração do usuário original em %USERPROFILE%\.config\opencode, mesmo sem abrir o Desktop. Em instalações compartilhadas, cada outro usuário recebe os arquivos no seu primeiro uso.

Arquivos personalizados existentes são preservados. Apenas arquivos ausentes e o AGENTS.md padrão antigo são preenchidos pelo pacote. O perfil pessoal não faz parte da rotina de exclusão do instalador.

## Limites de uso e espera

Ao receber HTTP 429, cota esgotada ou provider.free-limit, o SpikerCode encerra as tentativas automáticas. Retry-After em segundos ou data HTTP é respeitado sem reduzir prazos longos. O período de espera é mantido no perfil e continua valendo após reabrir o aplicativo. Sem prazo informado, aplica uma espera mínima de 60 segundos e informa que não há previsão de liberação da cota.

O aviso permite escolher explicitamente outra conversa/modelo de um provedor configurado e disponível. Trocar de modelo não reenvia o pedido; uma nova mensagem depende do usuário. A passagem do prazo também não inicia chamadas automaticamente.
