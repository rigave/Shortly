export type Plan = 'FREE' | 'PRO';
export type AccessStatus = 'TRIAL' | 'ACTIVE' | 'EXPIRED';
export type BlockReason = 'TRIAL_EXPIRED' | 'LINK_LIMIT_REACHED' | null;

export interface Entitlements {
  status: AccessStatus;
  plan: Plan;
  trialActive: boolean;
  proActive: boolean;
  hasAccess: boolean;
  canCreateLink: boolean;
  blockReason: BlockReason;
  trialEndsAt: string;
  accessUntil: string | null;
  daysLeft: number;
  trialDaysTotal: number;
  linksUsed: number;
  linkLimit: number | null;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  hasPassword: boolean;
  googleConnected: boolean;
  plan: Plan;
  trialEndsAt: string;
  accessUntil: string | null;
  createdAt: string;
  entitlements: Entitlements;
}

export interface PriceInfo {
  amount: number;
  display: string;
  currency: string;
  interval: 'month';
}

export interface AppConfig {
  shortBaseUrl: string;
  shortHost: string;
  googleAuthEnabled: boolean;
  paymentsMock: boolean;
  razorpayConfigured: boolean;
  price: PriceInfo;
  trialDays: number;
  trialLinkLimit: number;
}

export interface ShortLink {
  id: string;
  slug: string;
  shortUrl: string;
  longUrl: string;
  title: string | null;
  isActive: boolean;
  clicks: number;
  lastClickedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LinksResponse {
  links: ShortLink[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface DayPoint {
  date: string;
  clicks: number;
}

export interface DashboardSummary {
  totalLinks: number;
  activeLinks: number;
  totalClicks: number;
  clicksThisWeek: number;
  clicksByDay: DayPoint[];
  recentLinks: ShortLink[];
  entitlements: Entitlements;
}

export interface NameCount {
  name: string;
  clicks: number;
}

export interface RecentClick {
  id: string;
  clickedAt: string;
  referrer: string | null;
  country: string | null;
  device: string | null;
  browser: string | null;
  link: {
    id: string;
    slug: string;
    shortUrl: string;
    longUrl: string;
  };
}

export interface AnalyticsResponse {
  scope: 'all' | 'link';
  linkId: string | null;
  days: number;
  rangeClicks: number;
  allTimeClicks: number;
  clicksByDay: DayPoint[];
  topReferrers: NameCount[];
  devices: NameCount[];
  countries: NameCount[];
  recentClicks: RecentClick[];
  topLinks: Array<{
    id: string;
    slug: string;
    shortUrl: string;
    longUrl: string;
    clicks: number;
  }>;
}

export type SubscriptionStatus =
  | 'CREATED'
  | 'ACTIVE'
  | 'CANCELLING'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'HALTED'
  | 'EXPIRED'
  | 'PENDING';

export interface SubscriptionRecord {
  id: string;
  status: SubscriptionStatus;
  amount: number;
  currency: string;
  razorpayPaymentId: string | null;
  razorpaySubscriptionId: string | null;
  currentStart: string | null;
  currentEnd: string | null;
  createdAt: string;
}

export interface BillingResponse {
  entitlements: Entitlements;
  price: PriceInfo;
  paymentsMock: boolean;
  razorpayConfigured: boolean;
  subscriptions: SubscriptionRecord[];
}

export interface CheckoutResponse {
  mode: 'mock' | 'razorpay';
  keyId?: string;
  subscriptionId?: string;
  name?: string;
  description?: string;
  prefill?: { name: string; email: string };
  amount: number;
  currency: string;
}
