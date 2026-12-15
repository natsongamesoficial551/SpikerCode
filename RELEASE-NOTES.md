# SpikerCode 2.5.4

- AGENTS.md, agents e skills incluídos no instalador para todos os usuários.
- Nomes SKILL.md.txt e SKILL.md.md corrigidos para SKILL.md no pacote, sem alterar o conteúdo.
- Perfil preparado em .config/opencode durante a instalação, antes de abrir o aplicativo.
- Outros usuários de uma instalação compartilhada recebem o pacote no primeiro uso.
- Atualizações preservam arquivos personalizados e incluem os arquivos ausentes.
- O AGENTS.md padrão antigo é substituído pelo perfil distribuído; arquivos já personalizados são mantidos.

# SpikerCode 2.5.3

- Botão Internet normal ao lado do WarpRotate, com alternância entre conexão normal e WARP.
- Configurações → Provedores permite adicionar provedor customizado: nome, Base URL, API key e detector de modelos.
- Detecção via /models para APIs compatíveis com OpenAI, com revisão e edição manual dos IDs.
- Preserva configurações JSONC e provedores existentes; API keys ficam no perfil local.
- Motor CLI 2.5.2 preservado.

# SpikerCode 2.5.2

- Nova base OpenCode 2.5.1, Desktop e CLI personalizados.
- Tema dark violeta, banner e intensidade de fundo ajustável.
- WarpRotate substitui ProxyRotate: reconexão do cliente Cloudflare WARP e verificação do túnel, informando quando o IP permanece igual.
- Instalação da dependência oficial WARP com validação de assinatura; preserva registros e licenças existentes.
- Migração remove a configuração do proxy legado; listas pessoais permanecem preservadas.
- AGENTS.md como fonte única, com ativação/desativação sem apagar o arquivo.
- Melhorar prompt, organização local quando o modelo não está disponível, e Desfazer.
- Atualização pelo próprio aplicativo usando o mesmo canal assinado das versões anteriores.
- Preservação dos diretórios de conversas, banco existente e arquivos dos projetos.

Não inclui listas privadas de proxies, credenciais ou dados pessoais. Permissões e provedores existentes são preservados.
