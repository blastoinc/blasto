import test from 'node:test'
import { checkStarter } from '../starter.mjs'

test('create, build and edit a SolidJS starter', { timeout: 300000 }, t =>
  checkStarter(t, 'solid', 'App.tsx'))
