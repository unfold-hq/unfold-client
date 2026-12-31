import { expect, it } from 'vitest'
import { checkTicket, projectOrigin } from './unfold-projects'

it('binds browser approval to the chosen HTTPS server and the exact device ticket', () => {
  const origin = projectOrigin('https://work.example/')
  expect(origin).toBe('https://work.example')
  for (const address of [
    'http://work.example',
    'https://other@work.example',
    'https://work.example/private'
  ]) {
    expect(() => projectOrigin(address)).toThrow()
  }
  const ticket = {
    code: 'abcdefghijkl',
    userCode: 'BCDF-GHJK',
    secret: 'x'.repeat(43),
    interval: 2,
    expiresIn: 600,
    url: 'https://work.example/api/auth/oidc?editor=abcdefghijkl'
  }
  expect(checkTicket(origin, ticket).userCode).toBe('BCDF-GHJK')
  expect(() =>
    checkTicket(origin, { ...ticket, url: ticket.url.replace('work.example', 'elsewhere.example') })
  ).toThrow()
  expect(() => checkTicket(origin, { ...ticket, code: 'mnopqrstuvwx' })).toThrow()
})
