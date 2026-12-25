import { FileIcon, FileImageIcon, FileTextIcon, type LucideIcon } from 'lucide-react'
import type { FileKind } from './types'

export const FILE_ICONS: Record<FileKind, LucideIcon> = { pdf: FileTextIcon, image: FileImageIcon, other: FileIcon }
