const {initialize,resolvePaths}=require('./paths.cjs');
try {
  initialize(resolvePaths());
  console.log('Perfil SpikerCode preparado.');
} catch {
  console.error('Não foi possível preparar a configuração do SpikerCode para este usuário.');
  process.exitCode=1;
}
