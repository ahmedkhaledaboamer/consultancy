export function AuthHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-6 grid gap-1 text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-balance text-muted-foreground">{description}</p>
    </div>
  )
}
