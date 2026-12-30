import blastoReact from '@blasto/react/vite'

export default {
  plugins: [blastoReact({
    compiler: process.env.BLASTO,
    modules: { 'src/tickets.blasto': ['total'] },
  })],
}
