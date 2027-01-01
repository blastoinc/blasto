import blastoReact from '@blasto/react/vite'

export default {
  plugins: [blastoReact({
    compiler: process.env.BLASTO,
    stripSymbols: true,
    modules: { 'src/tickets.blasto': ['total'] },
  })],
}
