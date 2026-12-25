import type { ContractModule } from '../types'

export const auth: ContractModule = {
  name: 'auth',
  title: 'Signing in',
  description: 'Sanctum session with a second factor. `GET /sanctum/csrf-cookie` lives outside `/api/v1` and is described in the general part.',
  sources: ['src/features/auth/types.ts', 'contract/wire/auth.ts'],
  operations: [
    {
      id: 'login', method: 'post', path: '/auth/login', service: ['authApi.login'], access: 'public',
      summary: 'Checks the email and the password and starts the second step.',
      body: 'LoginRequest',
      validation: {
        email: 'Required, an email address. A wrong email, a wrong password and a deactivated account all answer here with the same message.',
        password: 'Required.',
      },
      ok: { status: 200, one: 'LoginChallenge' },
      rules: ['There is no session yet after this step.', 'The challenge token is opaque to the client. It must be single-use, short-lived and bound to the user.'],
      audit: null,
    },
    {
      id: 'verifyTwoFactor', method: 'post', path: '/auth/two-factor', service: ['authApi.verifyTwoFactor'], access: 'public',
      summary: 'Checks the six-digit code and starts the session.',
      body: 'TwoFactorRequest',
      validation: { code: 'Required, six digits. A wrong or expired code, an unknown challenge or a deactivated account answers here.' },
      ok: { status: 200, one: 'User' },
      effects: ['Starts the session. Laravel must regenerate the session id here.', 'An invited account becomes `active`.'],
      rules: ['`permissions` decides what the interface shows. Send the full list for the role of the user, as it is set now.'],
      audit: null,
    },
    {
      id: 'forgotPassword', method: 'post', path: '/auth/forgot-password', service: ['authApi.forgotPassword'], access: 'public',
      summary: 'Asks for a link to choose a new password.',
      body: 'ForgotPasswordRequest',
      validation: { email: 'Required, an email address.' },
      ok: { status: 200, message: true },
      rules: ['The answer is the same whether or not the account exists. The interface shows `message` as it is.'],
      effects: ['The mock sends no email.'],
      audit: null,
    },
    {
      id: 'me', method: 'get', path: '/auth/me', service: ['authApi.me'], access: null,
      summary: 'The signed-in user with their permissions. The first request of every page load.',
      ok: { status: 200, one: 'User' },
      rules: ['401 is the normal answer for a visitor. The client then shows the login page.', 'A deactivated account also gets 401, here and from every other request, although its session has not ended.'],
    },
    {
      id: 'logout', method: 'post', path: '/auth/logout', service: ['authApi.logout'], access: 'public',
      summary: 'Ends the session.',
      ok: { status: 204 },
      rules: ['The mock answers 204 also when there is no session.'],
      audit: null,
    },
  ],
}
