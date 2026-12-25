import { PencilIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { DetailsList } from '@/components/common/details-list'
import { Ref } from '@/components/common/money'
import { Notice } from '@/components/common/notice'
import { QueryView } from '@/components/common/states'
import { StatusBadge } from '@/components/common/status-badge'
import { UrlTabs } from '@/components/common/url-tabs'
import { RowsSkeleton, Widget } from '@/components/common/widget'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/use-format'
import { EmployeeDocumentsPanel } from '../components/documents-panel'
import { LeaveBalances, LeaveDialog, LeaveHistory } from '../components/leave-parts'
import { SalaryTab } from '../components/salary-tab'
import { useEmployee, useEmployeeLeave } from '../hooks'
import type { Employee } from '../types'

export function EmployeePage() {
  const id = useParams().id!
  return <QueryView page query={useEmployee(id)} skeleton={<RowsSkeleton />}>{(employee) => <Profile employee={employee} />}</QueryView>
}

function Profile({ employee }: { employee: Employee }) {
  const { t } = useTranslation(['hr', 'common'])
  const format = useFormat()
  const { can } = employee
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground"><Link to="/hr" className="underline underline-offset-4">{t('title')}</Link> · <Ref>{employee.id}</Ref></p>
          <h1 className="text-2xl font-semibold text-balance">{format.text(employee.name)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-muted-foreground">
            {format.text(employee.title)}
            {employee.on_leave && <StatusBadge tone="warning">{t('employees.onLeave')}</StatusBadge>}
            {employee.status === 'left' && <StatusBadge tone="neutral">{t('employees.left')}</StatusBadge>}
          </p>
        </div>
        {can.edit && <Button asChild variant="outline"><Link to={`/hr/employees/${employee.id}/edit`}><PencilIcon />{t('common:actions.edit')}</Link></Button>}
      </header>
      {employee.account_warning && <Notice tone="warning" title={t('employee.accountWarning')} />}
      <UrlTabs
        label={t('tabs.label')}
        tabs={[
          { key: 'details', label: t('tabs.details'), content: <Details employee={employee} /> },
          { key: 'documents', label: t('tabs.papers'), content: <EmployeeDocumentsPanel employeeId={employee.id} /> },
          ...(can.see_leave ? [{ key: 'leave', label: t('tabs.leave'), content: <LeaveTab employee={employee} /> }] : []),
          ...(can.see_salary ? [{ key: 'salary', label: t('tabs.salary'), content: <SalaryTab employeeId={employee.id} canEdit={can.edit_salary} /> }] : []),
        ]}
      />
    </div>
  )
}

function Details({ employee }: { employee: Employee }) {
  const { t } = useTranslation('hr')
  const format = useFormat()
  return (
    <Widget title={t('employee.work')}>
      <DetailsList
        items={[
          { label: t('fields.department'), value: t(`department.${employee.department}`) },
          { label: t('fields.joined'), value: format.date(employee.joined_on) },
          ...(employee.left_on ? [{ label: t('fields.left'), value: format.date(employee.left_on) }] : []),
          { label: t('fields.email'), value: employee.email, ltr: true },
          { label: t('fields.phone'), value: employee.phone, ltr: true },
          { label: t('fields.nationality'), value: format.country(employee.nationality) },
          ...(employee.emergency_contact === null ? [] : [{ label: t('fields.emergency'), value: employee.emergency_contact ? <bdi>{employee.emergency_contact}</bdi> : t('employee.missing') }]),
          { label: t('fields.account'), value: t(employee.account ? (employee.account.active ? 'employee.accountActive' : 'employee.accountOff') : 'employee.noAccount') },
        ]}
      />
    </Widget>
  )
}

function LeaveTab({ employee }: { employee: Employee }) {
  const { t } = useTranslation('hr')
  const [adding, setAdding] = useState(false)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {employee.can.edit && employee.status === 'active' && <Button className="justify-self-end" onClick={() => setAdding(true)}><PlusIcon />{t('leave.new')}</Button>}
      <QueryView query={useEmployeeLeave(employee.id)} skeleton={<RowsSkeleton />}>
        {(leave) => <><LeaveBalances leave={leave} /><LeaveHistory requests={leave.requests} /></>}
      </QueryView>
      {adding && <LeaveDialog mode="hr" employeeId={employee.id} onClose={() => setAdding(false)} />}
    </div>
  )
}
