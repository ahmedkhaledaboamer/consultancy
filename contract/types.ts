import type { Permission } from '@/lib/permissions'

/** One permission, or several joined by "or" and "and". */
export type Access = Permission | { any: Access[] } | { all: Access[] }

/** What a request answers when it works. The names are exported types of the module's `sources`. */
export type Success =
  | { status: 200 | 201; one: string; nullable?: true }
  | { status: 200 | 201; list: string; meta?: string }
  | { status: 200; page: string; sort: string[]; defaultSort: string; meta?: string }
  | { status: 200; message: true }
  | { status: 200; file: true }
  | { status: 204 }

export interface Operation {
  id: string
  method: 'get' | 'post' | 'put' | 'patch' | 'delete'
  /** As in OpenAPI: `/clients/{id}`. */
  path: string
  summary: string
  /** The functions of the API services that send this request, such as `clientsApi.list`. */
  service: string[]
  /** `public` needs no session, `null` any signed-in user. */
  access: Access | 'public' | null
  /** Who may reach the record, beyond the permission. */
  matter?: string
  params?: Record<string, string>
  query?: Record<string, string>
  /** An exported type of the module's `sources`, or `binary` for the bytes of a file. */
  body?: string
  /** What the server checks, by field. Every message goes under that key in `errors`. */
  validation?: Record<string, string>
  /** Answers without an error for a record that does not exist. */
  neverMissing?: true
  /** Takes an Idempotency-Key. */
  financial?: true
  ok: Success
  /** Errors besides 401, 403, 404 and 422 that follow from the other fields. 403 and 422 may explain more here. */
  errors?: Partial<Record<403 | 404 | 409 | 410 | 422 | 507, string>>
  rules?: string[]
  effects?: string[]
  /** The entry in the activity history that the mock writes. Null: it writes none, so the backend has to add it. */
  audit?: string | null
}

export interface ContractModule {
  /** The name in VITE_REAL_MODULES and the tag in openapi.yaml. */
  name: string
  title: string
  description: string
  /** Files with the exported types that the operations name. */
  sources: string[]
  /** Type names that would clash with another module, and their names in the contract. */
  rename?: Record<string, string>
  operations: Operation[]
}
