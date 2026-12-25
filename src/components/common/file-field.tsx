import { PaperclipIcon, XIcon } from 'lucide-react'
import { useRef } from 'react'
import { get, useController, useFormContext } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useFieldError } from '@/lib/use-form-errors'
import { useFileSize } from '@/lib/use-file-size'
import { FormField } from './form-field'

const FILE_TYPES = '.pdf,.docx,.png,.jpg,.jpeg'

/** Chooses one file. The form keeps the file, or null, and uploads it when it is saved. */
export function FileField({ name, label, optional = false }: { name: string; label: string; optional?: boolean }) {
  const { t } = useTranslation()
  const { control, formState } = useFormContext()
  const fieldError = useFieldError()
  const size = useFileSize()
  const { field } = useController({ name, control })
  const input = useRef<HTMLInputElement>(null)
  const file = field.value as File | null
  return (
    <FormField label={label} optional={optional} hint={t('files.hint')} error={fieldError(get(formState.errors, name))}>
      {(props) => (
        <div className="flex min-w-0 items-center gap-2">
          <input
            {...props}
            ref={(node) => {
              input.current = node
              field.ref(node)
            }}
            type="file"
            accept={FILE_TYPES}
            className={file ? 'sr-only' : 'w-full min-w-0 rounded-lg border border-input text-sm text-muted-foreground outline-none file:me-3 file:h-8 file:border-0 file:border-e file:border-input file:bg-secondary file:px-3 file:font-medium file:text-secondary-foreground focus-visible:ring-3 focus-visible:ring-ring/50'}
            onBlur={field.onBlur}
            onChange={(event) => {
              field.onChange(event.target.files?.[0] ?? null)
            }}
          />
          {file && (
            <p className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border px-2.5 py-1 text-sm">
              <PaperclipIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <bdi className="min-w-0 flex-1 truncate">{file.name}</bdi>
              <span className="shrink-0 text-muted-foreground">{size(file.size)}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('files.remove')}
                onClick={() => {
                  if (input.current) input.current.value = ''
                  field.onChange(null)
                }}
              >
                <XIcon />
              </Button>
            </p>
          )}
        </div>
      )}
    </FormField>
  )
}
