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

O catálogo usa `spikergateway/auto` como padrão, em `https://spikergateway.borgesnatan09.workers.dev/v1`. As outras sete opções também ficam disponíveis no seletor:

- `kilo/nvidia/nemotron-3.5-super-vl:free`
- `kilo/recursive/flint-v1.1:free`
- `kilo/nvidia/nemotron-3-ultra-550b-a55b:free`
- `kilo/reflection/beam-contributor`
- `kilo/stealth/glyph-cluster`
- `openrouter/particle-ai/particle-1:free`
- `beatapi/glm-5.3-flash-free`

O gateway exige autenticação. Configure `GATEWAY_TOKEN` no ambiente do usuário e reabra o SpikerCode. Em PowerShell, para usar o token já disponível na sessão:

```powershell
[Environment]::SetEnvironmentVariable('GATEWAY_TOKEN', $env:GATEWAY_TOKEN, 'User')
```

Os arquivos versionados contêm somente `{env:GATEWAY_TOKEN}`. O token não é distribuído com o aplicativo. A integração preserva uma credencial já existente no perfil privado e o desktop a carrega no ambiente antes de iniciar a CLI. Sem um token válido, conversas retornam HTTP 401. A configuração é resolvida pelo próprio carregador da CLI.

Para aplicar a integração em um pacote desktop existente, com Node.js instalado:

```powershell
node core/configure-spiker-gateway.mjs --app-root 'C:\caminho\SpikerCode'
```

Copie antes `desktop-pkg/resources/spiker-gateway.json` para o mesmo caminho dentro do pacote de destino. Para também mudar o padrão de um perfil existente, acrescente `--profile-config 'C:\caminho\opencode.jsonc'`. O comando preserva outros provedores, opções e uma credencial já configurada para o gateway, salva os originais em `*.before-spikergateway.bak` e pode ser executado novamente. Arquivos com comentários JSONC são preservados e exigem edição manual. No build compilado atual, também instala o carregador de credencial privada no ponto de inicialização `installLocalInstructions`. O desktop deve carregar `spiker-model-catalog.json` via `OPENCODE_CONFIG`, como o pacote local atual; a CLI já faz isso pelo atalho.

Verificação local:

```powershell
node --test core/configure-spiker-gateway.test.mjs
```

Em 5 de dezembro de 2026, `/health` e `/v1/models` responderam HTTP 200. A CLI reconheceu as oito opções e `auto` como padrão. Os testes autenticados confirmaram resposta de texto, streaming de ferramentas e o ciclo completo de chamada/resultado de ferramenta com `auto`. As oito opções responderam com ferramentas: a rota Particle usou fallback para Nemotron Super VL; Glyph respondeu com `tool_choice: auto`, mas rejeitou a escolha forçada de ferramenta com HTTP 400. A execução completa pela CLI em modo `--standalone` excedeu 60 segundos antes de chegar ao gateway, então esse caminho não foi validado de ponta a ponta. Este commit atualiza a integração e a configuração; não inclui um novo instalador compilado.
