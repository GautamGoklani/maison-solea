import { connect } from 'node:net'
/** True when something accepts connections on the port, or is too busy to refuse them. */
export const listening = (port) =>
  new Promise((resolve) => {
    const socket = connect({ port, host: '127.0.0.1' })
    const done = (open) => {
      socket.destroy()
      resolve(open)
    }
    socket.setTimeout(10000, () => done(true))
    socket.on('connect', () => done(true))
    socket.on('error', () => done(false))
  })
export async function until(check, seconds) {
  const end = Date.now() + seconds * 1000
  while (Date.now() < end) {
    if (await check()) return true
    await new Promise((r) => setTimeout(r, 500))
  }
  return false
}
