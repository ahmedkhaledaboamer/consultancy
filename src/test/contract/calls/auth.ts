import { as, send } from '../harness'

export default async function auth() {
  await send('getCsrfCookie')
  const { challenge_token } = await send<{ challenge_token: string }>('login', { body: { email: 'partner@epixaura.example', password: 'password' } })
  await send('login', { body: { email: 'partner@epixaura.example', password: 'wrong' }, status: 422 })
  await send('verifyTwoFactor', { body: { challenge_token, code: '123456' } })
  await send('verifyTwoFactor', { body: { challenge_token, code: '000000' }, status: 422 })
  await send('forgotPassword', { body: { email: 'partner@epixaura.example' } })
  await send('me')
  await send('logout')
  for (const role of ['admin', 'consultant', 'accountant', 'hr', 'client'] as const) {
    as(role)
    await send('me')
  }
}
