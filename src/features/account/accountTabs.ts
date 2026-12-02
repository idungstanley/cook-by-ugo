export const ACCOUNT_TABS = ['orders', 'details'] as const
export type AccountTab = (typeof ACCOUNT_TABS)[number]
