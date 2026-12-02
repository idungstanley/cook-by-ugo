import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { LifeBuoy, LogOut, Receipt, Star, UserRound, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { CompactFooter } from '@/components/layout/CompactFooter'
import { Button } from '@/components/ui/Button'
import { buttonStyles } from '@/components/ui/button.styles'
import { Container } from '@/components/ui/Container'
import { TextField } from '@/components/ui/fields'
import { StatusMessage } from '@/components/ui/StatusMessage'
import { Tag } from '@/components/ui/Tag'
import { AddressFinder } from '@/features/address/AddressFinder'
import { PhoneField } from '@/features/checkout/components/PhoneField'
import { formatPhone, splitPhone } from '@/features/checkout/phone'
import { formatPrice } from '@/lib/format'
import { siteApi } from '@/services/site/site.api'
import {
  useAccount,
  useAccountOrders,
  useSignOut,
  useUpdateProfile,
} from '@/services/account/account.queries'
import { cn } from '@/lib/cn'
import { useRecentOrdersStore } from '@/stores/recentOrders.store'
import type { Account, AccountOrder, OrderStatus } from '@/types'
import { type AccountTab } from './accountTabs'
import { AuthPanel } from './AuthPanel'

const STATUS_LABELS: Record<OrderStatus, string> = {
  'pending-payment': 'Awaiting payment',
  received: 'Received',
  'awaiting-customer': 'Action needed',
  preparing: 'Being prepared',
  'out-for-delivery': 'On its way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const profileSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name'),
    phoneCountry: z.string(),
    phoneNumber: z.string().trim(),
    line1: z.string().trim(),
    city: z.string().trim(),
    postcode: z.string().trim().toUpperCase(),
  })
  .refine(
    ({ phoneNumber, phoneCountry }) => !phoneNumber || formatPhone(phoneCountry, phoneNumber),
    {
      path: ['phoneNumber'],
      message: 'Enter a valid phone number for that country',
    },
  )

type ProfileValues = z.infer<typeof profileSchema>

const ProfileForm = ({ account }: { account: Account }) => {
  const update = useUpdateProfile()
  const [postcodeError, setPostcodeError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isDirty },
    reset,
    setValue,
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: account.name,
      ...splitPhone(account.phone),
      line1: account.address?.line1 ?? '',
      city: account.address?.city ?? '',
      postcode: account.address?.postcode ?? '',
    },
  })
  const phoneCountry = useWatch({ control, name: 'phoneCountry' })

  /** A changed postcode is looked up, so the city always matches it. */
  const save = async ({
    name,
    phoneCountry: country,
    phoneNumber,
    line1,
    postcode,
  }: ProfileValues) => {
    setPostcodeError(null)
    let address: { line1: string; city: string; postcode: string } | undefined
    if (line1 && postcode) {
      try {
        const place = await siteApi.checkPostcode(postcode)
        address = { line1, city: place.city, postcode: place.postcode }
        setValue('city', place.city)
      } catch (error) {
        setPostcodeError(error instanceof Error ? error.message : 'We could not find that postcode')
        return
      }
    }
    update.mutate(
      {
        name,
        phone: phoneNumber ? (formatPhone(country, phoneNumber) ?? undefined) : undefined,
        address,
      },
      { onSuccess: () => reset(undefined, { keepValues: true }) },
    )
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit(save)}
      className="flex flex-col gap-4 rounded-card bg-paper p-5 shadow-sm md:p-7"
    >
      <h2 className="text-2xl">Your details</h2>
      <p className="-mt-3 text-sm text-muted">Saved here, they fill in checkout for you.</p>
      <TextField label="Full name" error={errors.name?.message} {...register('name')} />
      <PhoneField
        country={phoneCountry}
        error={errors.phoneNumber?.message}
        countryProps={register('phoneCountry')}
        numberProps={register('phoneNumber')}
      />
      <AddressFinder
        onPick={(address) => {
          const options = { shouldDirty: true, shouldValidate: true }
          setValue('line1', address.line1, options)
          setValue('city', address.city, options)
          setValue('postcode', address.postcode, options)
        }}
      />
      <TextField label="House number and street" {...register('line1')} />
      <div className="grid grid-cols-[1.6fr_1fr] gap-3">
        <TextField
          label="City"
          readOnly
          className="cursor-not-allowed text-muted"
          {...register('city')}
        />
        <TextField
          label="Postcode"
          className="uppercase"
          error={postcodeError ?? undefined}
          {...register('postcode')}
        />
      </div>
      <Button type="submit" disabled={!isDirty || update.isPending} className="self-start">
        {update.isSuccess && !isDirty ? 'Saved' : 'Save details'}
      </Button>
    </form>
  )
}

const OrderRow = ({ order }: { order: AccountOrder }) => (
  <li className="flex flex-col gap-2 border-b border-line py-4 last:border-b-0">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="font-display text-lg font-extrabold">{order.number}</p>
      <Tag
        tone={
          order.status === 'awaiting-customer'
            ? 'jollof'
            : order.status === 'delivered'
              ? 'ewedu'
              : order.status === 'cancelled'
                ? 'paper'
                : 'gold'
        }
      >
        {STATUS_LABELS[order.status]}
      </Tag>
    </div>
    <p className="text-sm text-muted">
      {dateFormat.format(order.createdAt)} ·{' '}
      {order.items.map(({ quantity, name }) => `${quantity} × ${name}`).join(', ')}
    </p>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="font-semibold">{formatPrice(order.total)}</p>
      <div className="flex gap-2">
        {order.status === 'awaiting-customer' && (
          <Link
            to="/track/$orderId"
            params={{ orderId: order.id }}
            search={{ key: order.trackingKey }}
            hash="update"
            className={buttonStyles({ size: 'sm' })}
          >
            Update order
          </Link>
        )}
        {order.status === 'delivered' && !order.reviewed && (
          <Link
            to="/track/$orderId"
            params={{ orderId: order.id }}
            search={{ key: order.trackingKey }}
            hash="review"
            className={buttonStyles({ size: 'sm' })}
          >
            <Star className="size-3.5" /> Rate order
          </Link>
        )}
        <Link
          to="/track/$orderId"
          params={{ orderId: order.id }}
          search={{ key: order.trackingKey }}
          className={buttonStyles({ variant: 'outline', size: 'sm' })}
        >
          {order.status === 'delivered' ? 'View' : 'Track'}
        </Link>
      </div>
    </div>
  </li>
)

/** Orders placed on this device, for guests who closed or refreshed the page. */
const DeviceOrders = () => {
  const orders = useRecentOrdersStore((state) => state.orders)
  if (orders.length === 0) return null
  return (
    <section className="mx-auto mt-8 max-w-md rounded-card bg-paper p-5 shadow-sm">
      <h2 className="text-xl">Orders on this device</h2>
      <ul className="mt-2">
        {orders.map((order) => (
          <li
            key={order.id}
            className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-b-0"
          >
            <div>
              <p className="font-display font-extrabold">{order.number}</p>
              <p className="text-xs text-muted">{dateFormat.format(order.placedAt)}</p>
            </div>
            <Link
              to="/track/$orderId"
              params={{ orderId: order.id }}
              search={{ key: order.trackingKey }}
              className={buttonStyles({ variant: 'outline', size: 'sm' })}
            >
              Track
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const TAB_ITEMS: { id: AccountTab; label: string; icon: LucideIcon }[] = [
  { id: 'orders', label: 'Orders', icon: Receipt },
  { id: 'details', label: 'Your details', icon: UserRound },
]

const ITEM =
  'flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition hover:bg-cocoa/5'

/** Help and sign out: in the sidebar on wide screens, under the page on phones. */
const AccountLinks = ({ onSignOut, className }: { onSignOut: () => void; className?: string }) => (
  <div className={className}>
    <Link to="/contact" className={cn(ITEM, 'text-cocoa')}>
      <LifeBuoy className="size-4" />
      Help
    </Link>
    <button type="button" onClick={onSignOut} className={cn(ITEM, 'text-muted hover:text-jollof')}>
      <LogOut className="size-4" />
      Sign out
    </button>
  </div>
)

/** A sidebar menu on wide screens, two equal tabs across the top on phones. */
const AccountNav = ({
  tab,
  ordersNeedingAction,
  onSignOut,
}: {
  tab: AccountTab
  ordersNeedingAction: number
  onSignOut: () => void
}) => (
  <nav aria-label="Account" className="lg:sticky lg:top-24 lg:self-start">
    <div className="grid grid-cols-2 gap-1 rounded-full bg-cocoa/5 p-1 lg:flex lg:flex-col lg:rounded-none lg:bg-transparent lg:p-0">
      {TAB_ITEMS.map(({ id, label, icon: Icon }) => {
        const active = id === tab
        return (
          <Link
            key={id}
            to="/account"
            search={{ tab: id === 'orders' ? undefined : id }}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center justify-center gap-2 rounded-full px-3 py-2.5 text-sm font-semibold transition lg:justify-start lg:gap-2.5 lg:rounded-xl lg:px-4',
              active ? 'bg-cocoa text-paper' : 'text-cocoa hover:bg-cocoa/5',
            )}
          >
            <Icon className="size-4" />
            {label}
            {id === 'orders' && ordersNeedingAction > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-jollof text-[11px] text-white lg:ml-auto">
                {ordersNeedingAction}
              </span>
            )}
          </Link>
        )
      })}
    </div>
    <AccountLinks
      onSignOut={onSignOut}
      className="mt-4 hidden flex-col border-t border-line pt-4 lg:flex"
    />
  </nav>
)

const OrdersPanel = ({ orders, isPending }: { orders?: AccountOrder[]; isPending: boolean }) => (
  <section className="rounded-card bg-paper p-5 shadow-sm md:p-7">
    <h2 className="text-2xl">Your orders</h2>
    <p className="text-sm text-muted">Track an order, update it, or rate it once it arrives.</p>
    {isPending ? (
      <p className="py-6 text-sm text-muted">Loading your orders...</p>
    ) : orders?.length ? (
      <ul className="mt-2">
        {orders.map((order) => (
          <OrderRow key={order.id} order={order} />
        ))}
      </ul>
    ) : (
      <StatusMessage
        title="No orders yet"
        body="Your orders show here, including earlier ones placed with the same email and phone number."
        action={
          <Link to="/menu" className={buttonStyles()}>
            See the menu
          </Link>
        }
      />
    )}
  </section>
)

const SignedIn = ({ account, tab }: { account: Account; tab: AccountTab }) => {
  const signOut = useSignOut()
  const { data: orders, isPending } = useAccountOrders(true)
  const needingAction = orders?.filter(({ status }) => status === 'awaiting-customer').length ?? 0

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-jollof">Your account</p>
        <h1 className="text-4xl">Hi {account.name.split(' ')[0]}</h1>
        <p className="text-sm text-muted">{account.email}</p>
      </header>
      <div className="grid gap-6 lg:grid-cols-[220px_1fr] lg:gap-10">
        <AccountNav
          tab={tab}
          ordersNeedingAction={needingAction}
          onSignOut={() => signOut.mutate()}
        />
        <div className="min-w-0 max-w-3xl">
          {tab === 'orders' ? (
            <OrdersPanel orders={orders} isPending={isPending} />
          ) : (
            <ProfileForm account={account} />
          )}
          <AccountLinks
            onSignOut={() => signOut.mutate()}
            className="mt-4 flex justify-center gap-2 lg:hidden"
          />
        </div>
      </div>
    </div>
  )
}

export const AccountPage = ({ tab = 'orders' }: { tab?: AccountTab }) => {
  const { data: account, isPending } = useAccount()

  return (
    <>
      <Container className="py-10 md:py-14">
        {isPending ? (
          <StatusMessage title="Loading..." />
        ) : account ? (
          <SignedIn account={account} tab={tab} />
        ) : (
          <>
            <AuthPanel />
            <DeviceOrders />
          </>
        )}
      </Container>
      <CompactFooter />
    </>
  )
}
