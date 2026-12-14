const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
module.exports = function createSettings(profile) {
  const preferences = path.join(profile, 'spikercode-ui.json');
  const instructionsFile = path.join(profile, 'AGENTS.md');
  const hash = text => crypto.createHash('sha256').update(text).digest('hex');
  function read() {
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(preferences, 'utf8')); } catch {}
    let text = '';
    try { text = fs.readFileSync(instructionsFile, 'utf8'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    return {opacity:saved.opacity ?? .14,compact:!!saved.compact,instructionsEnabled:saved.instructionsEnabled !== false,instructions:text,instructionsRevision:hash(text),instructionsPath:instructionsFile};
  }
  function save(value) {
    if (!value || typeof value.instructions !== 'string' || value.instructions.length > 256000) throw new Error('Instruções inválidas (limite de 256 mil caracteres).');
    const current = read();
    const changed = current.instructions !== value.instructions;
    if (changed && value.instructionsRevision !== current.instructionsRevision) throw new Error('O AGENTS.md foi alterado fora do aplicativo. Reabra o editor antes de salvar.');
    fs.mkdirSync(profile, {recursive:true});
    if (changed) {
      fs.writeFileSync(instructionsFile+'.spiker-tmp', value.instructions, 'utf8');
      fs.renameSync(instructionsFile+'.spiker-tmp', instructionsFile);
    }
    const next = {opacity:Math.max(.04,Math.min(.35,Number(value.opacity)||.14)),compact:!!value.compact,instructionsEnabled:!!value.instructionsEnabled};
    fs.writeFileSync(preferences+'.tmp',JSON.stringify(next,null,2));
    fs.renameSync(preferences+'.tmp',preferences);
    return read();
  }
  return {read,save};
};
