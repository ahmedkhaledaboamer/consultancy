// Stands in for the file storage of the API. Uploaded files are too big for sessionStorage, so they go to
// IndexedDB under a name that belongs to this browser tab: they survive a reload and end with the tab.

const NAME = 'mock-files'
const STORE = 'files'
const SESSION_KEY = 'mock.files.session'
const DAY_MS = 86_400_000

/** All uploads of one session together. */
export const SESSION_LIMIT = 100 * 1024 * 1024

const memory = new Map<string, Blob>()
const hasDatabase = () => typeof indexedDB !== 'undefined'

/** Starts with the time it was made, so files of tabs that are long gone can be cleared. */
function sessionId(): string {
  let id = sessionStorage.getItem(SESSION_KEY)
  if (!id) {
    id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    sessionStorage.setItem(SESSION_KEY, id)
  }
  return id
}

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(NAME, 1)
    opening.addEventListener('upgradeneeded', () => opening.result.createObjectStore(STORE))
    opening.addEventListener('error', () => reject(opening.error))
    opening.addEventListener('success', () => {
      const database = opening.result
      const transaction = database.transaction(STORE, mode)
      const request = action(transaction.objectStore(STORE))
      const stop = (error: unknown) => {
        database.close()
        reject(error)
      }
      // A full disk is reported when the transaction ends, not when the file is handed over.
      transaction.addEventListener('complete', () => {
        database.close()
        resolve(request.result)
      })
      transaction.addEventListener('abort', () => stop(transaction.error))
      transaction.addEventListener('error', () => stop(transaction.error))
    })
  })
}

/** Rejects with a QuotaExceededError when the browser has no room left. */
export async function saveFile(key: string, file: Blob): Promise<void> {
  if (hasDatabase()) await run('readwrite', (store) => store.put(file, `${sessionId()}/${key}`))
  else memory.set(key, file)
}

export async function readFile(key: string): Promise<Blob | undefined> {
  return hasDatabase() ? run<Blob | undefined>('readonly', (store) => store.get(`${sessionId()}/${key}`)) : memory.get(key)
}

/** Clears what tabs left behind more than a day ago. */
export async function clearOldFiles(): Promise<void> {
  if (!hasDatabase()) return
  const keys = await run('readonly', (store) => store.getAllKeys())
  for (const key of keys) {
    if (Date.now() - Number(String(key).split('-')[0]) > DAY_MS) await run('readwrite', (store) => store.delete(key))
  }
}
