import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheckIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FormField } from '@/components/common/form-field'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { env } from '@/lib/env'
import { applyServerErrors } from '@/lib/form-errors'
import { AuthHeading } from '../components/auth-heading'
import { EmailInput } from '../components/icon-input'
import { SubmitButton } from '../components/submit-button'
import { useForgotPassword } from '../hooks'
import { forgotPasswordSchema, type ForgotPasswordInput } from '../schemas'
import { useAuthErrors } from '../use-auth-error'

export function ForgotPasswordPage() {
  const { t } = useTranslation('auth')
  const errors = useAuthErrors()
  const forgot = useForgotPassword()
  const [formError, setFormError] = useState<string>()
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  })

  const submit = form.handleSubmit(async (values) => {
    setFormError(undefined)
    try {
      await forgot.mutateAsync(values)
    } catch (error) {
      if (!applyServerErrors(form, error)) setFormError(errors.form(error, t('forgot.failed')))
    }
  })

  return (
    <>
      <AuthHeading title={t('forgot.title')} description={t('forgot.description')} />
      {forgot.isSuccess ? (
        <Alert role="status">
          <MailCheckIcon />
          <AlertTitle>{t('forgot.sentTitle')}</AlertTitle>
          <AlertDescription>
            <p>{forgot.data}</p>
            {env.demoAccounts && <p>{t('demo.noEmail')}</p>}
          </AlertDescription>
        </Alert>
      ) : (
        <form noValidate className="grid gap-4" onSubmit={(event) => void submit(event)}>
          {formError && (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <FormField label={t('login.email')} error={errors.field(form.formState.errors.email)}>
            {(control) => <EmailInput {...control} {...form.register('email')} />}
          </FormField>
          <SubmitButton pending={form.formState.isSubmitting}>{t('forgot.submit')}</SubmitButton>
        </form>
      )}
      <Button asChild variant="ghost" className="mt-3 h-10 w-full rounded-xl">
        <Link to="/login">{t('forgot.back')}</Link>
      </Button>
    </>
  )
}
