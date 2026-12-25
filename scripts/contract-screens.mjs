// Finds the addresses of the application that use each function of the API services, by following imports.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve('src')
const files = new Map(
  readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.|^(mocks|test)[\\/]/.test(file))
    .map((file) => [path.join(root, file), readFileSync(path.join(root, file), 'utf8')]),
)

function resolve(from, target) {
  const base = target.startsWith('@/') ? path.join(root, target.slice(2)) : target.startsWith('.') ? path.resolve(path.dirname(from), target) : null
  return base && ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => path.normalize(base + end)).find((file) => files.has(file))
}

/** For each file, the names it imports from each other file. `*` stands for a lazy import. */
const imports = new Map([...files].map(([file, text]) => {
  const found = []
  for (const [, names, target] of text.matchAll(/(?:import|export)\s+(?!type\s)(?:[\w$]+\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s+'([^']+)'/g)) {
    const from = resolve(file, target)
    if (from) found.push({ from, names: (names ?? '').split(',').map((name) => name.trim().split(/\s+as\s+/)[0]).filter((name) => name && !name.startsWith('type ')) })
  }
  for (const [, target] of text.matchAll(/import\('([^']+)'\)/g)) {
    const from = resolve(file, target)
    if (from) found.push({ from, names: ['*'] })
  }
  return [file, found]
}))

/** The top-level declarations of a file, so a hook is followed on its own and not with its whole file. */
function declarations(text) {
  const starts = [...text.matchAll(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:const|function|class)\s+(\w+)/gm)]
  return starts.map((match, i) => ({ name: match[1], body: text.slice(match.index, starts[i + 1]?.index ?? text.length) }))
}
const parsed = new Map([...files].map(([file, text]) => [file, declarations(text)]))
const mentions = (body, name) => new RegExp(`(?<![\\w.'/-])${name}\\b`).test(body)

const router = path.join(root, 'app', 'router.tsx')
const routerText = files.get(router)
const pages = [...routerText.matchAll(/const (\w+) = lazy\(\s*\(\) =>\s*import\('([^']+)'\)\.then\(\(module\) => \(\{ default: module\.(\w+)/g)]
const routes = new Map()
/** The address of the route around a place in the router, for routes that are written without a slash. */
const around = (index) => [...routerText.slice(0, index).matchAll(/path: '(\/[^']+)'/g)].at(-1)?.[1] ?? ''
for (const [, name, target, exported] of pages) {
  const found = [
    ...[...routerText.matchAll(new RegExp(`guardedRoute\\('([^']+)', '[^']+',(?:(?!guardedRoute|\\n).)*<${name} `, 'g'))].map((match) => match[1]),
    ...[...routerText.matchAll(new RegExp(`(?:index: true|path: '([^']+)'), element: <${name} `, 'g'))]
      .map(({ 1: own, index }) => (own?.startsWith('/') ? own : [around(index), own].filter(Boolean).join('/'))),
  ]
  routes.set(`${resolve(router, target)}#${exported}`, found.length > 0 ? found : ['every page'])
}

/** Who uses a declaration: others in its file, and the declarations of every file that imports it. */
function usersOf(file, name) {
  const users = parsed.get(file).filter((other) => other.name !== name && mentions(other.body, name)).map((other) => [file, other.name])
  for (const [other, found] of imports) {
    if (other === router) continue
    if (!found.some((entry) => entry.from === file && (entry.names.includes(name) || (entry.names.includes('*') && mentions(files.get(other), name))))) continue
    const inside = parsed.get(other).filter((declaration) => mentions(declaration.body, name))
    users.push(...inside.map((declaration) => [other, declaration.name]))
  }
  return users
}

const API = `${path.sep}api.ts`

/** The functions of the API services that call something, such as the upload helper. */
function callersIn(file, name) {
  const text = files.get(file)
  const service = /export const (\w+Api) =/.exec(text)?.[1]
  const methods = [...text.matchAll(/^ {2}(\w+):/gm)]
  return methods
    .map((match, i) => ({ call: `${service}.${match[1]}`, body: text.slice(match.index, methods[i + 1]?.index ?? text.length) }))
    .filter(({ body }) => mentions(body, name)).map(({ call }) => call)
}

export function screensOf(call) {
  const start = [...files].filter(([file]) => !file.endsWith(API))
    .flatMap(([file]) => parsed.get(file).filter((declaration) => mentions(declaration.body, call.replace('.', '\\.'))).map((declaration) => [file, declaration.name]))
  const seen = new Set()
  const found = new Set()
  const queue = start
  while (queue.length > 0) {
    const [file, name] = queue.pop()
    const key = `${file}#${name}`
    if (seen.has(key)) continue
    seen.add(key)
    for (const route of routes.get(key) ?? []) found.add(route)
    // The providers and guards around the router.
    if (file.startsWith(path.join(root, 'app') + path.sep)) found.add('every page')
    for (const [user, declaration] of usersOf(file, name)) {
      if (!user.endsWith(API)) queue.push([user, declaration])
      else for (const caller of new Set(callersIn(user, name))) screensOf(caller).forEach((route) => found.add(route))
    }
  }
  return found.has('every page') ? ['every page'] : [...found].toSorted()
}
