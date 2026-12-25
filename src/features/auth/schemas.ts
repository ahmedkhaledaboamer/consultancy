import { z } from 'zod'

// Messages are translation keys in the "auth" namespace; see translateError.
const email = z
  .string()
  .trim()
  .min(1, 'validation.emailRequired')
  .pipe(z.email('validation.emailInvalid'))

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'validation.passwordRequired'),
})
export type LoginInput = z.infer<typeof loginSchema>

export const forgotPasswordSchema = z.object({ email })
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>

export const twoFactorSchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'validation.codeInvalid'),
})
export type TwoFactorInput = z.infer<typeof twoFactorSchema>
