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
    markCompleted: (id, userId, completed = true) => ipcRenderer.invoke('tasks:update', id, { userId, data: { status: completed ? 'completed' : 'todo' } }),
    delete: (id, userId) => ipcRenderer.invoke('tasks:delete', id, userId),
    search: (q, userId) => ipcRenderer.invoke('tasks:search', q, userId)
  },
  sync: {
    status: () => ipcRenderer.invoke('sync:status'),
    trigger: () => ipcRenderer.invoke('sync:trigger')
  },
  entities: {
    list: type => ipcRenderer.invoke('entities:list', type),
    save: (type, item) => ipcRenderer.invoke('entities:save', type, item),
    delete: (type, id) => ipcRenderer.invoke('entities:delete', type, id),
    convert: (id, data) => ipcRenderer.invoke('entities:convert', id, data)
  },
  profile: {
    get: () => ipcRenderer.invoke('profile:get'),
    detectTimeZone: zone => ipcRenderer.invoke('profile:detect-timezone', zone),
    update: (p) => ipcRenderer.invoke('profile:update', p)
  }
});
