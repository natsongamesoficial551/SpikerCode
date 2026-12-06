# SpikerCode

Código-fonte disponível do SpikerCode para Windows.

- `core/` contém o daemon local e a integração com ProtonVPN em TypeScript e PowerShell.
- `shortcuts/` contém os scripts de inicialização do desktop e da CLI.
- `installer/` contém o projeto do instalador Inno Setup, os atalhos de instalação, o guia e os termos.
- `desktop-pkg/` contém o manifesto do aplicativo e os ícones do pacote.

## Desktop e instalador

A pasta original do projeto continha o desktop apenas como build compilado. O código-fonte original da interface Electron e da CLI não estava disponível nessa pasta. Este repositório contém os arquivos-fonte encontrados e os recursos gráficos.

Para executar o desktop a partir de uma cópia local, os atalhos esperam o runtime em `electron/electron.exe` e o build em `desktop-pkg/out/`. A CLI procura um executável em `desktop-pkg/resources/`. O instalador em `installer/SpikerCode-Setup.iss` depende desses arquivos de build e das dependências locais do pacote desktop.

## SpikerGateway padrão

O catálogo usa `spikergateway/auto` como padrão, em `https://spikergateway.borgesnatan09.workers.dev/desktop/v1`. As outras sete opções também ficam disponíveis no seletor:

- `kilo/nvidia/nemotron-3.5-super-vl:free`
- `kilo/recursive/flint-v1.1:free`
- `kilo/nvidia/nemotron-3-ultra-550b-a55b:free`
- `kilo/reflection/beam-contributor`
- `kilo/stealth/glyph-cluster`
- `openrouter/particle-ai/particle-1:free`
- `beatapi/glm-5.3-flash-free`

Na versão 2.2.12, o instalador inclui o catálogo e usa a rota pública de desktop. Uma instalação nova funciona sem cadastrar chave ou variável de ambiente. `spikercode-desktop` é um identificador público do cliente, não uma credencial privada. A rota mantém os limites por IP e o limite compartilhado do gateway, e usa somente os provedores gratuitos do catálogo. O serviço Venice dos planos pagos fica separado.

As rotas originais de chat `/v1` e `/private/v1` continuam exigindo suas credenciais privadas. Nenhuma dessas credenciais é incluída no pacote do desktop.

Para aplicar a integração em um pacote desktop existente, com Node.js instalado:

```powershell
node core/configure-spiker-gateway.mjs --app-root 'C:\caminho\SpikerCode'
```

Copie antes `desktop-pkg/resources/spiker-gateway.json` para o mesmo caminho dentro do pacote de destino. Para também mudar o padrão de um perfil existente, acrescente `--profile-config 'C:\caminho\opencode.jsonc'`. O comando preserva outros provedores, opções e uma credencial já configurada para o gateway, salva os originais em `*.before-spikergateway.bak` e pode ser executado novamente. Arquivos com comentários JSONC são preservados e exigem edição manual. No build compilado atual, também instala o carregador de credencial privada no ponto de inicialização `installLocalInstructions`. O desktop deve carregar `spiker-model-catalog.json` via `OPENCODE_CONFIG`, como o pacote local atual; a CLI já faz isso pelo atalho.

Verificação local:

```powershell
node --test core/configure-spiker-gateway.test.mjs
```

Em 6 de dezembro de 2026, a rota pública respondeu a uma conversa real sem chave privada. O motor do SpikerCode, iniciado com perfil limpo, criou uma sessão e respondeu pelo provedor padrão `spikergateway/auto`. Os testes de migração preservaram outras configurações e os testes do gateway confirmaram que as rotas privadas e os limitadores continuam ativos. O cliente de linha de comando `run --server` não concluiu no teste automatizado; a validação de conversa foi feita pela API do motor usada pelo desktop.

## Publicar o auto-update

A distribuição usa um instalador `SpikerCode-VERSAO-Setup.exe`, um arquivo SHA-256 e o manifesto `update.json` assinado com Ed25519. O aplicativo verifica a assinatura do manifesto, o tamanho e o hash antes de instalar. A chave privada do atualizador permanece protegida por DPAPI no computador de publicação e não é versionada.

`installer/Build-UpdateRelease.ps1` monta um staging sem backups, logs, arquivos de segredo ou estado pessoal, e distribui somente o catálogo público. `installer/publish-release.mjs` recebe `--installer`, `--notes-file` e `--target-commit`; cria um rascunho, verifica os arquivos enviados e publica a release como mais recente.

Por padrão, o publicador também exige assinatura Authenticode válida. A opção explícita `--allow-unsigned-installer` é usada quando a publicação foi autorizada sem certificado público do Windows. Essa opção mantém obrigatórias a assinatura Ed25519 do manifesto, a correspondência da chave com o aplicativo e as verificações de versão, tamanho e SHA-256. O instalador 2.2.12 não possui certificado Authenticode público do Windows.
