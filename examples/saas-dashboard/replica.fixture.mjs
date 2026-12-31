// A real HTTP server in a child process. Only this test controls its clock.
import { openDashboard } from './server.mjs'

const app = await openDashboard(() => Number(process.argv[3]), process.argv[2])
process.once('disconnect', () => app.close())
process.send(app.url)
