import { zodResolver } from '@hookform/resolvers/zod'
import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import { FormField } from '@/components/common/form-field'
import { Spinner } from '@/components/common/spinner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { applyServerErrors } from '@/lib/form-errors'
import { AuthHeading } from '../components/auth-heading'
import { DemoAccounts } from '../components/demo-accounts'
import { useLogin } from '../hooks'
import { loginSchema, type LoginInput } from '../schemas'
import type { ReturnPath } from '../types'
import { useAuthErrors } from '../use-auth-error'

export function LoginPage() {
  const { t } = useTranslation('auth')
  const errors = useAuthErrors()
  const navigate = useNavigate()
  const location = useLocation()
  const login = useLogin()
  const returnPath = location.state as ReturnPath | null
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState<string>()
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })
  const fieldErrors = form.formState.errors

  const submit = form.handleSubmit(async (values) => {
    setFormError(undefined)
    try {
      const { challenge_token } = await login.mutateAsync(values)
      void navigate('/two-factor', { state: { ...returnPath, challengeToken: challenge_token } })
    } catch (error) {
      if (!applyServerErrors(form, error)) setFormError(errors.form(error, t('login.failed')))
    }
  })

  return (
    <>
      <AuthHeading title={t('login.title')} description={t('login.description')} />
      <form noValidate className="grid gap-4" onSubmit={(event) => void submit(event)}>
        {returnPath?.userId && !formError && (
          <Alert role="status">
            <AlertDescription>{t('login.sessionEnded')}</AlertDescription>
          </Alert>
        )}
        {formError && (
          <Alert variant="destructive">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}
        <FormField label={t('login.email')} error={errors.field(fieldErrors.email)}>
          {(control) => (
            <Input
              {...control}
              {...form.register('email')}
              type="email"
              dir="ltr"
              autoComplete="username"
              className="h-10 rtl:text-right"
            />
          )}
        </FormField>
        <FormField
          label={t('login.password')}
          error={errors.field(fieldErrors.password)}
          action={
            <Link to="/forgot-password" className="text-sm text-primary underline-offset-4 hover:underline">
              {t('login.forgot')}
            </Link>
          }
        >
          {(control) => (
            <div className="relative">
              <Input
                {...control}
                {...form.register('password')}
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                className="h-10 pe-11"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute inset-y-0 end-1 my-auto"
                aria-label={t(showPassword ? 'login.hidePassword' : 'login.showPassword')}
                onClick={() => setShowPassword((shown) => !shown)}
              >
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </Button>
            </div>
          )}
        </FormField>
        <Button type="submit" className="h-10" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Spinner />}
          {t('login.submit')}
        </Button>
      </form>
      <DemoAccounts
        onSelect={(email, password) => {
          form.clearErrors()
          form.setValue('email', email)
          form.setValue('password', password)
        }}
      />
    </>
  )
}
