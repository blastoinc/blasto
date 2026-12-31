import { app, BrowserWindow, Menu, protocol, session } from 'electron'
import { resource } from './resources.mjs'

const origin = 'sheet://local'
protocol.registerSchemesAsPrivileged([{
  scheme: 'sheet', privileges: { standard: true, secure: true, supportFetchAPI: true },
}])

app.on('window-all-closed', () => app.quit())
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null)
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  session.defaultSession.webRequest.onBeforeRequest((request, respond) => {
    respond({ cancel: !request.url.startsWith(origin + '/') })
  })
  protocol.handle('sheet', async request => {
    if (request.method === 'GET' && request.url.startsWith(origin + '/')) {
      const file = await resource(request.url.slice(origin.length))
      if (file) return new Response(file.body, { headers: file.headers })
    }
    return new Response(null, { status: 404 })
  })

  const window = new BrowserWindow({
    width: 1060, height: 820, minWidth: 740, minHeight: 610, backgroundColor: '#f7f8f4',
    webPreferences: {
      contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true,
      webviewTag: false, disableDialogs: true,
    },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', event => event.preventDefault())
  window.webContents.on('will-attach-webview', event => event.preventDefault())
  await window.loadURL(origin + '/index.html')
}).catch(error => {
  console.error('Could not open the local worksheet.', error.message)
  app.exit(1)
})
