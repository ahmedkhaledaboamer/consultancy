import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation } from 'react-router'
import { FormField } from '@/components/common/form-field'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { applyServerErrors } from '@/lib/form-errors'
import { AuthHeading } from '../components/auth-heading'
import { SubmitButton } from '../components/submit-button'
import { useVerifyTwoFactor } from '../hooks'
import { twoFactorSchema, type TwoFactorInput } from '../schemas'
import { useAuthErrors } from '../use-auth-error'

const SLOTS = [0, 1, 2, 3, 4, 5]

export function TwoFactorPage() {
  const { t } = useTranslation('auth')
  const errors = useAuthErrors()
  const location = useLocation()
  const verify = useVerifyTwoFactor()
  const [formError, setFormError] = useState<string>()
  const form = useForm<TwoFactorInput>({
    resolver: zodResolver(twoFactorSchema),
    defaultValues: { code: '' },
  })

  useEffect(() => form.setFocus('code'), [form])

  const challengeToken = (location.state as { challengeToken?: string } | null)?.challengeToken
  if (!challengeToken) return <Navigate to="/login" replace />

  // AuthLayout redirects as soon as the session exists.
  const submit = form.handleSubmit(async ({ code }) => {
    setFormError(undefined)
    try {
      await verify.mutateAsync({ challenge_token: challengeToken, code })
    } catch (error) {
      if (!applyServerErrors(form, error)) setFormError(errors.form(error, t('twoFactor.failed')))
    }
  })

  return (
    <>
      <AuthHeading title={t('twoFactor.title')} description={t('twoFactor.description')} />
      <form noValidate className="grid gap-4" onSubmit={(event) => void submit(event)}>
        {formError && (
          <Alert variant="destructive">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        <FormField label={t('twoFactor.code')} error={errors.field(form.formState.errors.code)}>
          {(control) => (
            <Controller
              control={form.control}
              name="code"
              render={({ field }) => (
                // Codes are read left to right in Arabic too.
                <div dir="ltr">
                  <InputOTP {...control} {...field} maxLength={6} autoComplete="one-time-code">
                    <InputOTPGroup className="grid w-full grid-cols-6 gap-2">
                      {SLOTS.map((slot) => (
                        <InputOTPSlot
                          key={slot}
                          index={slot}
                          aria-invalid={control['aria-invalid']}
                          className="h-13 w-full rounded-xl border text-xl font-medium first:rounded-xl last:rounded-xl"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
              )}
            />
          )}
        </FormField>
        <SubmitButton pending={form.formState.isSubmitting}>{t('twoFactor.submit')}</SubmitButton>
        <Button asChild variant="ghost" className="h-10 rounded-xl">
          <Link to="/login">{t('twoFactor.back')}</Link>
        </Button>
      </form>
    </>
  )
}
