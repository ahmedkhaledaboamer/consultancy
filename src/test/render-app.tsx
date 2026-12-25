import { render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { Providers } from '@/app/providers'
import { routes } from '@/app/router'
import type { Role } from '@/lib/permissions'
import { db, session } from '@/mocks/db'

/** Renders the real app against the mock API, optionally already signed in. */
export function renderApp(path: string, role?: Role) {
  if (role) session.start(db.users.find((user) => user.demo && user.role === role)!.id)
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <Providers>
      <RouterProvider router={router} />
    </Providers>,
  )
  return router
}
