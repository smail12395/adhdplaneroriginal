const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('adhd', {
  diag: { log: (level, message, data) => ipcRenderer.send('diag:log', { level, message: String(message), data: data ?? '' }) },
  auth: {
    googleLogin: () => ipcRenderer.invoke('auth:google-login'),
    login: (credentials) => ipcRenderer.invoke('auth:login', credentials),
    register: (credentials) => ipcRenderer.invoke('auth:register', credentials),
    restore: () => ipcRenderer.invoke('auth:restore'),
    logout: () => ipcRenderer.invoke('auth:logout'),
    current: () => ipcRenderer.invoke('auth:current'),
    retryImport: (force = false) => ipcRenderer.invoke('auth:retry-import', force),
    sync: () => ipcRenderer.invoke('auth:sync')
  },
  tasks: {
    getAll: (userId) => ipcRenderer.invoke('tasks:getAll', userId),
    create: (p) => ipcRenderer.invoke('tasks:create', p),
    update: (id, p) => ipcRenderer.invoke('tasks:update', id, p),
    delete: (id, userId) => ipcRenderer.invoke('tasks:delete', id, userId),
    search: (q, userId) => ipcRenderer.invoke('tasks:search', q, userId)
  },
  sync: {
    status: () => ipcRenderer.invoke('sync:status'),
    trigger: () => ipcRenderer.invoke('sync:trigger')
  },
  profile: {
    get: () => ipcRenderer.invoke('profile:get'),
    update: (p) => ipcRenderer.invoke('profile:update', p)
  }
});
