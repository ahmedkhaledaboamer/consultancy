import type { Court, CourtOptions, NamedOption } from '@/features/cases/types'

// The lists behind every court form. The API owns them, so the UI holds no court names of its own.

const o = (id: string, en: string, ar: string): NamedOption => ({ id, name: { en, ar } })

const CIVIL = [
  o('civil_1', 'First Civil Circuit', 'الدائرة المدنية الأولى'),
  o('commercial_1', 'First Commercial Circuit', 'الدائرة التجارية الأولى'),
  o('commercial_2', 'Second Commercial Circuit', 'الدائرة التجارية الثانية'),
]

const courts: Court[] = [
  {
    ...o('dubai_first_instance', 'Dubai Court of First Instance', 'محكمة دبي الابتدائية'),
    type_id: 'civil_commercial',
    levels: ['first_instance', 'execution'],
    circuits: [...CIVIL, o('execution_1', 'First Execution Circuit', 'دائرة التنفيذ الأولى')],
  },
  { ...o('dubai_appeal', 'Dubai Court of Appeal', 'محكمة الاستئناف في دبي'), type_id: 'appeal', levels: ['appeal'], circuits: CIVIL },
  { ...o('dubai_cassation', 'Dubai Court of Cassation', 'محكمة التمييز في دبي'), type_id: 'cassation', levels: ['cassation'], circuits: CIVIL.slice(0, 2) },
  {
    ...o('dubai_labour', 'Dubai Labour Court', 'المحكمة العمالية في دبي'),
    type_id: 'labour',
    levels: ['first_instance', 'execution'],
    circuits: [o('labour_1', 'First Labour Circuit', 'الدائرة العمالية الأولى'), o('labour_2', 'Second Labour Circuit', 'الدائرة العمالية الثانية')],
  },
  {
    ...o('rental_disputes', 'Rental Disputes Centre', 'مركز فض المنازعات الإيجارية'),
    type_id: 'rental',
    levels: ['first_instance', 'appeal', 'execution'],
    circuits: [o('rental_1', 'First Rental Committee', 'اللجنة الإيجارية الأولى'), o('rental_2', 'Second Rental Committee', 'اللجنة الإيجارية الثانية')],
  },
  {
    ...o('difc_courts', 'DIFC Courts', 'محاكم مركز دبي المالي العالمي'),
    type_id: 'difc',
    levels: ['first_instance', 'appeal', 'execution'],
    circuits: [o('difc_civil', 'Civil and Commercial Division', 'الشعبة المدنية والتجارية')],
  },
  {
    ...o('diac', 'Dubai International Arbitration Centre', 'مركز دبي للتحكيم الدولي'),
    type_id: 'arbitration',
    levels: ['arbitration'],
    circuits: [],
  },
]

export const courtOptions: CourtOptions = {
  courts,
  case_types: [
    o('commercial', 'Commercial', 'تجارية'),
    o('civil', 'Civil', 'مدنية'),
    o('labour', 'Labour', 'عمالية'),
    o('rental', 'Rental', 'إيجارية'),
    o('real_estate', 'Real estate', 'عقارية'),
    o('intellectual_property', 'Intellectual property', 'ملكية فكرية'),
    o('arbitration', 'Arbitration', 'تحكيم'),
  ],
  hearing_types: [
    o('first', 'First hearing', 'الجلسة الأولى'),
    o('pleadings', 'Exchange of memoranda', 'تبادل المذكرات'),
    o('expert', 'Expert report review', 'مناقشة تقرير الخبير'),
    o('case_management', 'Case management conference', 'جلسة إدارة الدعوى'),
    o('witness', 'Witness hearing', 'سماع الشهود'),
    o('judgment', 'Judgment', 'النطق بالحكم'),
  ],
  trigger_events: [
    o('judgment_issued', 'Judgment issued', 'صدور الحكم'),
    o('claim_served', 'Claim served', 'إعلان الدعوى'),
    o('expert_report', 'Expert report filed', 'إيداع تقرير الخبير'),
    o('execution_notice', 'Execution notice served', 'إعلان السند التنفيذي'),
    o('tribunal_order', 'Tribunal order issued', 'صدور أمر هيئة التحكيم'),
  ],
  court_types: [
    o('any', 'Any court', 'أي محكمة'),
    o('civil_commercial', 'Civil and commercial', 'مدنية وتجارية'),
    o('labour', 'Labour', 'عمالية'),
    o('rental', 'Rental disputes', 'منازعات إيجارية'),
    o('difc', 'DIFC', 'مركز دبي المالي العالمي'),
    o('appeal', 'Appeal', 'استئناف'),
    o('cassation', 'Cassation', 'تمييز'),
    o('arbitration', 'Arbitration', 'تحكيم'),
  ],
  licence_authorities: [
    o('dubai', 'Dubai licensing authority', 'جهة ترخيص المحامين في دبي'),
    o('federal', 'Federal licensing authority', 'جهة ترخيص المحامين الاتحادية'),
  ],
}

type ListName = Exclude<keyof CourtOptions, 'courts'>

export const option = (list: ListName, id: string): NamedOption => courtOptions[list].find((row) => row.id === id)!
export const isOption = (list: ListName, id: unknown): id is string => courtOptions[list].some((row) => row.id === id)
export const findCourt = (id: unknown): Court | undefined => courts.find((row) => row.id === id)
export const courtName = (id: string): NamedOption => {
  const { name } = findCourt(id)!
  return { id, name }
}
export function circuitOf(courtId: string, circuitId: string | null): NamedOption | null {
  return findCourt(courtId)?.circuits.find((row) => row.id === circuitId) ?? null
}
