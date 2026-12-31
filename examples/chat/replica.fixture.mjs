// Let the parent exercise a second loopback chat process on a temporary port.
import { openRoom } from './server.mjs'

const room = await openRoom({ shared: process.argv[2] })
process.once('disconnect', () => room.close())
process.send(room.url)
