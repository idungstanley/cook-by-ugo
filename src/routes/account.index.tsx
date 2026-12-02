import { createFileRoute } from '@tanstack/react-router'
import { AccountPage } from '@/features/account/AccountPage'
import { ACCOUNT_TABS, type AccountTab } from '@/features/account/accountTabs'

const AccountRoute = () => <AccountPage tab={Route.useSearch().tab} />

export const Route = createFileRoute('/account/')({
  validateSearch: (search: Record<string, unknown>): { tab?: AccountTab } => ({
    tab: ACCOUNT_TABS.includes(search.tab as AccountTab) ? (search.tab as AccountTab) : undefined,
  }),
  head: () => ({ meta: [{ title: 'Your account · Cooked by Ugo' }] }),
  component: AccountRoute,
})
