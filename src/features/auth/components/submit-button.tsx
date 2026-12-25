import { Spinner } from '@/components/common/spinner'
import { Button } from '@/components/ui/button'

/** Navy on the white card, gold on the dark one. */
export function SubmitButton({ pending, children }: { pending: boolean; children: string }) {
  return (
    <Button
      type="submit"
      disabled={pending}
      className="h-11 rounded-xl bg-linear-to-b from-[#28497b] to-[#1b3356] shadow-md shadow-[#1b3356]/25 hover:from-[#31568e] hover:to-[#21406b] dark:from-[#e6c384] dark:to-[#cd9c4e] dark:text-[#12233d] dark:shadow-black/30 dark:hover:from-[#efd09a] dark:hover:to-[#d8a95e]"
    >
      {pending && <Spinner />}
      {children}
    </Button>
  )
}
