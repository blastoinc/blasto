import test from 'node:test'
import { checkStarter } from '../starter.mjs'

test('create, build and edit a React starter', { timeout: 300000 }, t =>
  checkStarter(t, 'react', 'App.tsx'))
