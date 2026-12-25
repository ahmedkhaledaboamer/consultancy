import type { CheckTerm, MatchLevel } from '@/features/conflicts/types'
import type { LocalizedText } from '@/lib/types'
import type { Database, DbClient, DbMatch, DbMatter } from './db/types'
import { nameScore, sameIdentifier } from './text'

type Source = Pick<Database, 'clients' | 'matters' | 'parties'>

const POSSIBLE = 60
const STRONG = 80
const MAX_MATCHES = 20

export const levelOf = (score: number): MatchLevel => (score === 100 ? 'exact' : score >= STRONG ? 'strong' : 'possible')

export const clientIdentifiers = (client: DbClient): string[] =>
  [client.individual?.id_number, client.individual?.trn, client.company?.licence_number, client.company?.trn].filter((id) => id != null)

const nameSimilarity = (a: LocalizedText, b: LocalizedText) =>
  Math.max(...[a.en, a.ar].flatMap((x) => [nameScore(x, b.en), nameScore(x, b.ar)]))

type Subject = Omit<DbMatch, 'id' | 'term' | 'score' | 'matched_on'> & { identifiers: string[] }

/** Everyone the firm knows: clients, the people behind them, opponents and related parties. */
function subjects({ clients, matters, parties }: Source): Subject[] {
  const matterIds = (clientId: string) => matters.filter((m) => m.client_id === clientId).map((m) => m.id)
  return [
    ...clients.flatMap((client): Subject[] => {
      const matter_ids = matterIds(client.id)
      const behind = (name: LocalizedText, relation: string): Subject => ({
        role: 'related_party', relation, name, client_id: client.id, matter_ids, identifiers: [],
      })
      return [
        { role: 'client', relation: null, name: client.name, client_id: client.id, matter_ids, identifiers: clientIdentifiers(client) },
        ...(client.company
          ? [
              behind(client.company.signatory, 'authorized_signatory'),
              ...client.company.owners.map((owner) => behind(owner.name, 'beneficial_owner')),
            ]
          : []),
      ]
    }),
    ...parties
      .filter((party) => matters.some((m) => m.id === party.matter_id))
      .map((party): Subject => ({
        role: party.role, relation: party.relation, name: party.name, client_id: null,
        matter_ids: [party.matter_id], identifiers: [party.identifier],
      })),
  ]
}

/** The names a matter has to be checked for: the client, the people who own it, and every party. */
export function matterTerms(matter: DbMatter, { clients, parties }: Source): { terms: CheckTerm[]; own: number } {
  const client = clients.find((c) => c.id === matter.client_id)!
  const own: CheckTerm[] = [
    { name: client.name, identifier: clientIdentifiers(client)[0] ?? '' },
    ...(client.company?.owners ?? []).map((owner) => ({ name: owner.name, identifier: '' })),
  ]
  const others = parties
    .filter((p) => p.matter_id === matter.id)
    .map((p) => ({ name: p.name, identifier: p.identifier }))
  return { terms: [...own, ...others], own: own.length }
}

/** Finds and scores matches. A matter never matches its own parties, nor its client against itself. */
export function findMatches(source: Source, terms: CheckTerm[], matter?: { matter: DbMatter; own: number }): DbMatch[] {
  const people = subjects(source)
  return terms
    .flatMap((term, index) =>
      people.flatMap((subject): Omit<DbMatch, 'id'>[] => {
        if (matter) {
          const isOwnParty = subject.client_id === null && subject.matter_ids[0] === matter.matter.id
          const isOwnClient = index < matter.own && subject.client_id === matter.matter.client_id
          if (isOwnParty || isOwnClient) return []
        }
        const { identifiers, ...person } = subject
        const byIdentifier = identifiers.some((id) => sameIdentifier(id, term.identifier))
        const score = byIdentifier ? 100 : nameSimilarity(term.name, subject.name)
        return score >= POSSIBLE ? [{ ...person, term: index, score, matched_on: byIdentifier ? 'identifier' : 'name' }] : []
      }),
    )
    .toSorted((a, b) => b.score - a.score)
    .slice(0, MAX_MATCHES)
    .map((match, i) => ({ ...match, id: `M${i + 1}` }))
}
