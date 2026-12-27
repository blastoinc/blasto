// A pretend mail server for the example. It prints each email and sends nothing.
import { createServer } from 'node:net'

createServer(socket => {
  let text = ''
  let reading = false
  const say = reply => socket.write(reply + '\r\n')
  say('220 ready')
  socket.on('error', () => {})
  socket.on('data', data => {
    text += data
    for (;;) {
      const mark = reading ? '\r\n.\r\n' : '\r\n'
      const end = text.indexOf(mark)
      if (end === -1) return
      const part = text.slice(0, end)
      text = text.slice(end + mark.length)
      if (reading) {
        const [headers, body] = part.split('\r\n\r\n')
        console.log(`${headers}\n\n${Buffer.from(body, 'base64')}\n`)
      }
      if (part === 'DATA' && !reading) say('354 go')
      else say('250 ok')
      reading = part === 'DATA' && !reading
    }
  })
}).listen(2525, '127.0.0.1', () => console.log('Mailbox ready on 127.0.0.1:2525'))
