import {
  Award,
  ClipboardCheck,
  Clock,
  Gauge,
  TrendingUp,
  TriangleAlert,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router';
import type { DashboardReport } from '@mcft/shared';
import { StatValue } from '../../components/ui/StatValue';
import { cx } from '../../lib/cx';
import styles from './Dashboard.module.css';
import { formatCount, formatRate } from './format';

type Tone = 'pink' | 'blue' | 'amber' | 'red';

const TONE_CLASS: Record<Tone, string | undefined> = {
  pink: styles.tonePink,
  blue: styles.toneBlue,
  amber: styles.toneAmber,
  red: styles.toneRed,
};

interface CardSpec {
  id: string;
  label: string;
  caption: (report: DashboardReport) => string;
  icon: LucideIcon;
  tone: Tone;
  value: (report: DashboardReport) => string | undefined;
  /** Where the card leads, for staff. */
  to?: string;
}

function trainingCaption(report: DashboardReport): string {
  const { required, completed } = report.training;
  return required === 0 ? 'No required training' : `${completed} of ${required} required done`;
}

const validCertifications = (report: DashboardReport) =>
  report.certifications.active + report.certifications.no_expiry;

const STAFF_CARDS: readonly CardSpec[] = [
  {
    id: 'total-employees',
    label: 'Total Employees',
    caption: (r) =>
      r.scope === 'departments' ? 'Active, in your departments' : 'Active employees',
    icon: Users,
    tone: 'pink',
    value: (r) => formatCount(r.employees.active),
    to: '/employees',
  },
  {
    id: 'active-certifications',
    label: 'Valid Certifications',
    caption: () => 'Verified and in date',
    icon: Award,
    tone: 'blue',
    value: (r) => formatCount(validCertifications(r)),
    to: '/certifications?status=active',
  },
  {
    id: 'expiring-certifications',
    label: 'Expiring Certifications',
    caption: () => 'Inside the renewal window',
    icon: Clock,
    tone: 'amber',
    value: (r) => formatCount(r.certifications.expiring),
    to: '/certifications?status=expiring',
  },
  {
    id: 'expired-certifications',
    label: 'Expired Certifications',
    caption: () => 'Need renewal',
    icon: TriangleAlert,
    tone: 'red',
    value: (r) => formatCount(r.certifications.expired),
    to: '/certifications?status=expired',
  },
  {
    id: 'pending-verification',
    label: 'Pending Verification',
    caption: () => 'Submissions awaiting review',
    icon: ClipboardCheck,
    tone: 'blue',
    value: (r) => formatCount(r.pending_verifications),
    to: '/verifications',
  },
  {
    id: 'training-completion',
    label: 'Training Completion',
    caption: trainingCaption,
    icon: TrendingUp,
    tone: 'pink',
    value: (r) => formatRate(r.training.completion_rate),
    to: '/training',
  },
];

const SELF_CARDS: readonly CardSpec[] = [
  {
    id: 'profile-completeness',
    label: 'Profile Completeness',
    caption: () => 'Checks your profile passes',
    icon: Gauge,
    tone: 'pink',
    value: (r) => formatRate(r.completeness.average),
  },
  {
    id: 'active-certifications',
    label: 'Valid Certifications',
    caption: () => 'Verified and in date',
    icon: Award,
    tone: 'blue',
    value: (r) => formatCount(validCertifications(r)),
  },
  {
    id: 'expiring-certifications',
    label: 'Expiring Certifications',
    caption: () => 'Renew these soon',
    icon: Clock,
    tone: 'amber',
    value: (r) => formatCount(r.certifications.expiring),
  },
  {
    id: 'expired-certifications',
    label: 'Expired Certifications',
    caption: () => 'Need renewal',
    icon: TriangleAlert,
    tone: 'red',
    value: (r) => formatCount(r.certifications.expired),
  },
  {
    id: 'pending-verification',
    label: 'Awaiting Review',
    caption: () => 'Your submissions',
    icon: ClipboardCheck,
    tone: 'blue',
    value: (r) => formatCount(r.pending_verifications),
  },
  {
    id: 'training-completion',
    label: 'Required Training',
    caption: trainingCaption,
    icon: TrendingUp,
    tone: 'pink',
    value: (r) => formatRate(r.training.completion_rate),
  },
];

export function SummaryCards({ report }: { report: DashboardReport }) {
  const cards = report.scope === 'self' ? SELF_CARDS : STAFF_CARDS;
  return (
    <ul className={styles.summaryGrid} aria-label="Summary">
      {cards.map((card) => {
        const Icon = card.icon;
        const content = (
          <>
            <div className={cx(styles.cardIcon, TONE_CLASS[card.tone])}>
              <Icon aria-hidden="true" focusable="false" />
            </div>
            <p className={styles.cardLabel}>{card.label}</p>
            <p className={styles.cardValue}>
              <StatValue value={card.value(report)} />
            </p>
            <p className={styles.cardCaption}>{card.caption(report)}</p>
          </>
        );
        return (
          <li key={card.id} className={styles.card} data-testid={card.id}>
            {card.to ? (
              <Link to={card.to} className={styles.cardLink}>
                {content}
              </Link>
            ) : (
              content
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Placeholder cards with the same footprint while the figures load. */
export function SummaryCardsSkeleton() {
  return (
    <ul className={styles.summaryGrid} aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => (
        <li key={index} className={styles.card}>
          <span className={cx(styles.shimmer, styles.shimmerIcon)} />
          <span className={cx(styles.shimmer, styles.shimmerLine)} />
          <span className={cx(styles.shimmer, styles.shimmerValue)} />
          <span className={cx(styles.shimmer, styles.shimmerLine)} />
        </li>
      ))}
    </ul>
  );
}
