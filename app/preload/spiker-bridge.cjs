require('electron').contextBridge.exposeInMainWorld('spiker',{
 get:()=>require('electron').ipcRenderer.invoke('spiker:get'),
 save:value=>require('electron').ipcRenderer.invoke('spiker:save',value),
 improve:text=>require('electron').ipcRenderer.invoke('spiker:improve',text),
 warp:()=>require('electron').ipcRenderer.invoke('spiker:warp'),
 rotate:()=>require('electron').ipcRenderer.invoke('spiker:rotate'),
 update:()=>require('electron').ipcRenderer.invoke('larpcode:update-check-install')
});
