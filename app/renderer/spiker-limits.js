(() => {
  const api=window.spiker;if(!api?.limits)return;
  let records=[],scheduled=false;
  function describe(item){
    if(!item.active)return item.providerID+': período de espera cumprido. Uma nova tentativa depende de você; o provedor pode continuar limitado.';
    if(item.retryAt)return item.providerID+': tentativas automáticas pausadas. Aguarde até '+new Date(item.retryAt).toLocaleString('pt-BR')+' ('+Math.max(1,Math.ceil((item.until-Date.now())/1000))+' s).';
    return item.providerID+': limite atingido sem previsão de liberação. Tentativas automáticas pausadas; nova tentativa manual após a espera mínima de 60 s.';
  }
  async function choose(item){
    if(document.querySelector('.spiker-limit-dialog'))return;
    const dialog=document.createElement('dialog');dialog.className='spiker-modal spiker-limit-dialog';
    dialog.innerHTML='<form><h2>Escolher outro provedor</h2><p>Selecione a conversa e um modelo disponível. O SpikerCode não reenvia mensagens automaticamente.</p><label>Conversa<select name="session" required></select></label><label>Filtrar modelos<input type="search" name="search" placeholder="Nome do modelo ou provedor"></label><label>Modelo<select name="model" required></select></label><p role="status" aria-live="polite">Carregando modelos configurados…</p><footer><button type="button" class="cancel">Cancelar</button><button type="submit" class="spiker-primary save" disabled>Usar modelo</button></footer></form>';
    const form=dialog.querySelector('form'),feedback=dialog.querySelector('[role=status]');
    const session=form.elements.namedItem('session'),model=form.elements.namedItem('model'),search=form.elements.namedItem('search');
    const save=dialog.querySelector('.save'),cancel=dialog.querySelector('.cancel');let options,busy=false;
    const close=()=>{if(busy)return;dialog.close();dialog.remove();};
    cancel.onclick=close;dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
    function placeholder(select,text){select.replaceChildren();const option=document.createElement('option');option.value='';option.textContent=text;select.append(option);}
    function renderModels(){
      placeholder(model,'Selecione um modelo');const query=search.value.trim().toLowerCase();
      options.models.forEach((entry,index)=>{
        if(query&&!(entry.providerID+' '+entry.name+' '+entry.id).toLowerCase().includes(query))return;
        const option=document.createElement('option');option.value=String(index);option.textContent=entry.providerID+' · '+entry.name;model.append(option);
      });
    }
    form.onsubmit=async event=>{
      event.preventDefault();if(busy||!options||!form.reportValidity())return;
      const chosen=options.models[Number(model.value)];if(!chosen||!model.value)return;
      busy=true;save.disabled=true;cancel.disabled=true;
      try{
        const result=await api.switchLimitModel({sessionID:session.value,providerID:chosen.providerID,modelID:chosen.id});
        feedback.textContent=result.message;form.querySelectorAll('input,select').forEach(input=>{input.disabled=true;});save.hidden=true;cancel.textContent='Fechar';
      }catch(error){feedback.textContent=error.message;save.disabled=false;}
      finally{busy=false;cancel.disabled=false;}
    };
    document.body.append(dialog);dialog.showModal();
    try{
      options=await api.limitOptions(item.sessionID);if(!dialog.isConnected)return;
      placeholder(session,'Selecione uma conversa');
      for(const entry of options.sessions){const option=document.createElement('option');option.value=entry.id;option.textContent=entry.title;session.append(option);}
      if(options.sessions.some(entry=>entry.id===item.sessionID))session.value=item.sessionID;
      renderModels();search.oninput=renderModels;
      feedback.textContent=options.models.length?'Escolha o modelo e confirme. Provedores em espera não aparecem nesta lista.':'Nenhum modelo disponível. Configure outro provedor em Configurações → Provedores.';
      save.disabled=!options.models.length||!options.sessions.length;
    }catch(error){if(dialog.isConnected)feedback.textContent=error.message;}
  }
  function mount(){
    const item=records.slice().sort((a,b)=>Number(b.active)-Number(a.active)||b.observedAt-a.observedAt)[0];
    for(const composer of document.querySelectorAll('[data-component="composer"]')){
      let note=composer.querySelector('.spiker-limit-note');
      if(!item){note?.remove();continue;}
      if(!note){
        note=document.createElement('div');note.className='spiker-limit-note';note.setAttribute('role','status');
        note.innerHTML='<span></span><button type="button">Escolher outro provedor</button>';
        const bar=composer.querySelector('.spiker-tools');if(bar)bar.after(note);else composer.prepend(note);
      }
      const message=describe(item);if(note.querySelector('span').textContent!==message)note.querySelector('span').textContent=message;
      note.querySelector('button').onclick=()=>choose(item);
    }
  }
  async function update(){try{records=await api.limits();mount();}catch{/* Keep the last known deadline if the local status check fails. */}}
  new MutationObserver(()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;mount();});}).observe(document.getElementById('root'),{childList:true,subtree:true});
  update();setInterval(update,3000);
})();
