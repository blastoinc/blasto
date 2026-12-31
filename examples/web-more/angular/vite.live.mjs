import live from '../../frameworks/vite.live.mjs'

// The CLI normally adds the browser script to this page during a build.
// Use the same HTML and component with Angular's runtime compiler in dev.
export default live('angular/src', [{
  name: 'angular-live-entry',
  transformIndexHtml() {
    return [{
      tag: 'script',
      attrs: { type: 'module', src: '/web-more/angular/src/live.js' },
      injectTo: 'body',
    }]
  },
}], 'web-more')
