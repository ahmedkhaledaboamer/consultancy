import { delay, http, HttpResponse, type HttpResponseResolver } from 'msw'
import { fail, url } from '../http'

const EMPTY_PAGE = { data: [], meta: { current_page: 1, last_page: 1, per_page: 10, total: 0 } }

/**
 * Review aid: add ?scenario=error, empty, forbidden or slow to the address of a page to see that state.
 */
const scenario = (canBeEmpty: (path: string) => boolean): HttpResponseResolver => async ({ request }) => {
  const name = new URLSearchParams(window.location.search).get('scenario')
  if (name === 'error') return fail(500, 'Server Error')
  if (name === 'forbidden') return fail(403, 'This action is unauthorized.')
  if (name === 'empty' && canBeEmpty(new URL(request.url).pathname)) return HttpResponse.json(EMPTY_PAGE)
  if (name === 'slow') await delay(5000)
  // Returning nothing hands the request to the next matching handler.
  return undefined
}

// A record or a figure cannot be empty, only a list can.
const isList = (path: string) =>
  /\/(clients|matters|board|conflict-checks|activity|invoices)$/.test(path) ||
  /\/(documents|tasks|time-entries|quotations|expenses|credit-notes|balances|movements)$/.test(path) ||
  /\/(cases|judgments|hearings|deadlines|deadline-rules|advocates|agreements)$/.test(path) ||
  /\/(accounting\/(accounts|entries|expenses)|hr\/(employees|documents|leave|payroll)|me\/payslips|settings\/(users|activity|templates))$/.test(path) ||
  /\/portal\/(matters|documents|invoices)$/.test(path)

export const scenarioHandlers = [
  http.get(url('/dashboard/*'), scenario((path) => !path.endsWith('/summary'))),
  ...['/clients', '/clients/*', '/matters', '/matters/*', '/conflict-checks', '/conflict-checks/*', '/cases', '/cases/*', '/hearings', '/hearings/*', '/deadlines', '/deadlines/*', '/deadline-rules', '/advocates', '/advocates/*'].map((path) =>
    http.get(url(path), scenario(isList)),
  ),
  ...['/documents', '/documents/*', '/tasks', '/tasks/*', '/time-entries', '/time-entries/*', '/billing/*', '/client-funds/*', '/accounting/*', '/hr/*', '/me/*', '/settings/*', '/portal/*'].map((path) =>
    http.get(url(path), scenario(isList)),
  ),
]
