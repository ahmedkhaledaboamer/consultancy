import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '@/mocks/server'
import { renderApp } from '@/test/render-app'
import { dashboardApi } from './api'

const nav = () => screen.findByRole('navigation', { name: 'Main navigation' })

describe('roles', () => {
  it('gives a partner every widget', async () => {
    renderApp('/dashboard', 'partner')
    for (const name of ['Upcoming hearings', 'Legal deadlines', 'Billed and collected', 'Overdue invoices', 'Unbilled time by matter']) {
      expect(await screen.findByRole('heading', { name })).toBeInTheDocument()
    }
    expect(within(await nav()).queryByText('Settings')).not.toBeInTheDocument()
  })

  it('hides firm finances from a consultant', async () => {
    renderApp('/dashboard', 'consultant')
    expect(await screen.findByText(/Your matters only/)).toBeInTheDocument()
    expect(screen.queryByText('Overdue invoices')).not.toBeInTheDocument()
    expect(within(await nav()).queryByText('Billing')).not.toBeInTheDocument()
  })

  it('shows HR the figures of the staff', async () => {
    renderApp('/dashboard', 'hr')
    expect(await screen.findByRole('link', { name: 'Documents expiring soon' })).toBeInTheDocument()
  })

  it('keeps clients out of staff pages', async () => {
    const router = renderApp('/', 'client')
    expect(await screen.findByRole('heading', { name: 'Client portal' })).toBeInTheDocument()
    await router.navigate('/dashboard')
    expect(await screen.findByRole('heading', { name: 'You do not have access' })).toBeInTheDocument()
  })

  it('refuses a direct API call without permission', async () => {
    renderApp('/dashboard', 'consultant')
    await expect(dashboardApi.revenue()).rejects.toMatchObject({ status: 403 })
  })
})

describe('widget states', () => {
  it('recovers from an error when the user tries again', async () => {
    const user = userEvent.setup()
    server.use(http.get('*/api/v1/dashboard/hearings', () => HttpResponse.json({ message: 'x' }, { status: 500 })))
    renderApp('/dashboard', 'consultant')
    const widget = await screen.findByRole('region', { name: 'Upcoming hearings' })
    const retry = await within(widget).findByRole('button', { name: 'Try again' }, { timeout: 3000 })
    server.resetHandlers()
    await user.click(retry)
    expect((await within(widget).findAllByRole('listitem')).length).toBeGreaterThan(0)
  })

  it('has empty and no-permission states', async () => {
    server.use(
      http.get('*/api/v1/dashboard/hearings', () => HttpResponse.json({ data: [] })),
      http.get('*/api/v1/dashboard/deadlines', () => HttpResponse.json({ message: 'x' }, { status: 403 })),
    )
    renderApp('/dashboard', 'consultant')
    expect(await screen.findByText('No hearings are scheduled.')).toBeInTheDocument()
    expect(await screen.findByText('You do not have access')).toBeInTheDocument()
  })
})

it('agrees with itself across the summary and the lists', async () => {
  renderApp('/dashboard', 'partner')
  const [summary, overdue] = await Promise.all([dashboardApi.summary(), dashboardApi.overdueInvoices()])
  const fils = (money: string) => BigInt(money.replace('.', ''))
  // The list holds at most five rows, so it only adds up when there are five or fewer.
  const listed = overdue.reduce((total, row) => total + fils(row.balance), 0n)
  expect(listed <= fils(summary.overdue_invoices!.amount)).toBe(true)
  expect(overdue.length).toBe(Math.min(5, summary.overdue_invoices!.count))
})
