import { Link } from 'react-router'
import type { AttachedFile } from '../types'

/** The name of a file, with a link when it is kept in the documents module. */
export function AttachedFileName({ file }: { file: AttachedFile }) {
  if (!file.document_id) return <bdi>{file.name}</bdi>
  return (
    <Link to={`/documents/${file.document_id}`} className="text-primary underline underline-offset-4">
      <bdi>{file.name}</bdi>
    </Link>
  )
}
