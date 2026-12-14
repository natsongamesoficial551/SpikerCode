(() => {
  const api=window.spiker;
  if(!api) return;
  let settings, original, toastTimer, rotating=false;
  function toast(message){
    document.getElementById('spiker-toast')?.remove();
    const el=document.createElement('div');el.id='spiker-toast';el.className='spiker-toast';el.role='status';el.textContent=message;document.body.append(el);
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.remove(),6000);
  }
  function apply(value){
    settings=value;
    document.documentElement.style.setProperty('--spiker-wallpaper-opacity',String(value.opacity));
    document.documentElement.dataset.spikerCompact=String(value.compact);
    document.querySelectorAll('.spiker-instructions').forEach(b=>{b.textContent=value.instructionsEnabled?'Instruções · ON':'Instruções · OFF';});
  }
  async function editSettings(instructions){
    const value=await api.get();
    const dialog=document.createElement('dialog');dialog.className='spiker-modal';
    dialog.innerHTML='<h2>SpikerCode</h2><p>Preto profundo, violeta e sua identidade.</p><label>Intensidade do fundo <output></output></label><input class="opacity" type="range" min="0.04" max="0.35" step="0.01"><label><input class="compact" type="checkbox">Compositor compacto</label><p>WarpRotate reconecta o Cloudflare WARP do Windows. A reconexão afeta a conexão do computador e pode manter o mesmo IP. No primeiro uso, abra o WARP e conclua a configuração.</p><label><input class="enabled" type="checkbox">Usar instruções do AGENTS.md</label><p class="spiker-instructions-path"></p><textarea spellcheck="false" aria-label="Conteúdo do AGENTS.md"></textarea><p>Este editor lê e salva o AGENTS.md. Desligar ignora esse arquivo nas próximas chamadas, preservando todo o conteúdo. Instruções dos projetos continuam independentes.</p><footer><button class="cancel" type="button">Cancelar</button><button class="save spiker-primary" type="button">Salvar</button></footer>';
    dialog.querySelector('.spiker-instructions-path').textContent=value.instructionsPath || 'AGENTS.md';
    const range=dialog.querySelector('.opacity'),output=dialog.querySelector('output'),text=dialog.querySelector('textarea');
    range.value=value.opacity;output.textContent=Math.round(value.opacity*100)+'%';text.value=value.instructions;
    dialog.querySelector('.compact').checked=value.compact;dialog.querySelector('.enabled').checked=value.instructionsEnabled;
    range.oninput=()=>{output.textContent=Math.round(range.value*100)+'%';document.documentElement.style.setProperty('--spiker-wallpaper-opacity',range.value);};
    const close=()=>{apply(settings);dialog.close();dialog.remove();};
    dialog.querySelector('.cancel').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.querySelector('.save').onclick=async e=>{
      e.currentTarget.disabled=true;
      try{const next=await api.save({opacity:Number(range.value),compact:dialog.querySelector('.compact').checked,instructionsEnabled:dialog.querySelector('.enabled').checked,instructions:text.value,instructionsRevision:value.instructionsRevision});apply(next);dialog.close();dialog.remove();toast(next.reloadPending?'Salvo. Recarregue o serviço para concluir a atualização.':'AGENTS.md salvo. Preferências aplicadas.');}
      catch(error){toast(error.message);e.target.disabled=false;}
    };
    document.body.append(dialog);dialog.showModal();if(instructions)text.focus();
  }
  function editorFor(toolbar){return toolbar.closest('[data-component="composer"]')?.querySelector('[data-component="composer-editor"][contenteditable=true]');}
  function replace(editor,text){
    editor.focus();const selection=window.getSelection();const range=document.createRange();range.selectNodeContents(editor);selection.removeAllRanges();selection.addRange(range);
    if(!document.execCommand('insertText',false,text)) throw new Error('Não foi possível atualizar o editor. Seu texto foi preservado.');
    editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:text}));
  }
  async function improve(toolbar,button){
    const editor=editorFor(toolbar);if(!editor)return toast('Abra uma conversa para editar o prompt.');
    if(editor.querySelector('[data-mention]'))return toast('Melhore o texto antes de adicionar menções. Seus anexos foram preservados.');
    const before=editor.innerText.trim();if(!before)return toast('Escreva seu pedido antes de melhorar.');
    button.disabled=true;button.textContent='Melhorando…';
    try{const result=await api.improve(before);if(!editor.isConnected||editor.innerText.trim()!==before)return toast('O prompt mudou durante a melhoria. Seu texto atual foi preservado.');original={editor,text:before};replace(editor,result.text);toolbar.querySelector('.spiker-undo').hidden=false;toast(result.mode==='local'?'Prompt organizado localmente. A reescrita por IA requer um modelo disponível.':'Prompt melhorado por IA. Revise antes de enviar.');}
    catch(error){toast(error.message);}
    finally{button.disabled=false;button.textContent='✦ Melhorar';}
  }
  async function rotateWarp(){
    if(rotating)return;
    rotating=true;
    document.querySelectorAll('.spiker-system,.spiker-rotate').forEach(button=>{button.disabled=true;});document.querySelectorAll('.spiker-rotate').forEach(button=>{button.textContent='Rotacionando…';});
    try{const state=await api.rotate();toast(state.Message+(state.Address?' · '+state.Address:''));await warpStatus();}
    catch(error){toast(error.message);}
    finally{rotating=false;document.querySelectorAll('.spiker-system,.spiker-rotate').forEach(button=>{button.disabled=false;});document.querySelectorAll('.spiker-rotate').forEach(button=>{button.textContent='WarpRotate';});}
  }
  async function useSystem(){
    if(rotating)return;
    rotating=true;
    document.querySelectorAll('.spiker-system,.spiker-rotate').forEach(button=>{button.disabled=true;});
    try{const state=await api.useSystem();toast(state.Message);await warpStatus();}
    catch(error){toast(error.message);}
    finally{rotating=false;document.querySelectorAll('.spiker-system,.spiker-rotate').forEach(button=>{button.disabled=false;});}
  }
  function mount(){
    for(const composer of document.querySelectorAll('[data-component="composer"]')){
      if(composer.querySelector('.spiker-tools'))continue;
      const bar=document.createElement('div');bar.className='spiker-tools';
      bar.innerHTML='<span class="spiker-mark">SPIKERCODE</span><span class="spiker-proxy" title="Estado do Cloudflare WARP">AUTO</span><button type="button" class="spiker-rotate" title="Reconectar o túnel Cloudflare WARP">WarpRotate</button><button type="button" class="spiker-system" title="Desligar o WARP e usar a conexão normal do computador">Internet normal</button><button type="button" class="spiker-improve" title="Melhoria por IA; organização local quando o modelo estiver indisponível">✦ Melhorar</button><button type="button" class="spiker-undo" hidden>Desfazer</button><button type="button" class="spiker-instructions">Instruções</button><button type="button" class="spiker-update" title="Buscar e instalar atualização assinada">Atualizar</button><button type="button" class="spiker-appearance" title="Aparência e fundo">◈ Tema</button>';
      bar.querySelector('.spiker-system').onclick=useSystem;bar.querySelector('.spiker-rotate').onclick=rotateWarp;bar.querySelector('.spiker-update').onclick=async e=>{const button=e.currentTarget;button.disabled=true;button.textContent='Verificando…';try{const result=await api.update();toast(result.message||(result.upToDate?'Você já está na versão atual.':'Atualização iniciada. O aplicativo será reaberto.'));}catch(error){toast(error.message);}finally{button.disabled=false;button.textContent='Atualizar';}};
      bar.querySelector('.spiker-improve').onclick=e=>improve(bar,e.currentTarget);
      bar.querySelector('.spiker-undo').onclick=()=>{const editor=editorFor(bar);if(original&&original.editor===editor){replace(editor,original.text);original=undefined;bar.querySelector('.spiker-undo').hidden=true;}};
      bar.querySelector('.spiker-instructions').onclick=()=>editSettings(true);
      bar.querySelector('.spiker-appearance').onclick=()=>editSettings(false);
      composer.prepend(bar);if(settings)apply(settings);
    }
  }
  async function warpStatus(){
    try{const state=await api.warp();document.querySelectorAll('.spiker-proxy').forEach(el=>{el.textContent=state.Busy?'WARP · reconectando':state.Connected?'WARP ON':state.Mode==='system'?'INTERNET NORMAL':'WARP OFF';el.title=state.Message;el.style.color=state.Connected?'#8ddbb8':'#f0bc84';});document.querySelectorAll('.spiker-system').forEach(button=>button.setAttribute('aria-pressed',String(state.Mode==='system')));}
    catch{document.querySelectorAll('.spiker-proxy').forEach(el=>el.textContent='WARP OFF');}
  }
  const wallpaper=document.createElement('div');wallpaper.id='spiker-wallpaper';document.body.append(wallpaper);
  let scheduled=false;
  new MutationObserver(()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;mount();});}).observe(document.getElementById('root'),{childList:true,subtree:true});
  api.get().then(apply).catch(error=>toast(error.message));mount();warpStatus();setInterval(warpStatus,10000);
})();
