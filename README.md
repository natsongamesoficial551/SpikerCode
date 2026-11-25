# SpikerCode

Código-fonte disponível do SpikerCode para Windows.

- `core/` contém o daemon local e a integração com ProtonVPN em TypeScript e PowerShell.
- `shortcuts/` contém os scripts de inicialização do desktop e da CLI.
- `installer/` contém o projeto do instalador Inno Setup, os atalhos de instalação, o guia e os termos.
- `desktop-pkg/` contém o manifesto do aplicativo e os ícones do pacote.

## Desktop e instalador

A pasta original do projeto continha o desktop apenas como build compilado. O código-fonte original da interface Electron e da CLI não estava disponível nessa pasta. Este repositório contém os arquivos-fonte encontrados e os recursos gráficos.

Para executar o desktop a partir de uma cópia local, os atalhos esperam o runtime em `electron/electron.exe` e o build em `desktop-pkg/out/`. A CLI procura um executável em `desktop-pkg/resources/`. O instalador em `installer/SpikerCode-Setup.iss` depende desses arquivos de build e das dependências locais do pacote desktop.
