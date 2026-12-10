import {
  Award,
  ClipboardCheck,
  Clock,
  TrendingUp,
  TriangleAlert,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { StatValue } from '../../components/ui/StatValue';
import { cx } from '../../lib/cx';
import styles from './Dashboard.module.css';
import { formatCount, formatRate } from './format';
import { EXPIRY_WARNING_DAYS, type DashboardFigures } from './types';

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
  caption: string;
  icon: LucideIcon;
  tone: Tone;
  value: (figures: DashboardFigures) => string | undefined;
}

const CARDS: readonly CardSpec[] = [
  {
    id: 'total-employees',
    label: 'Total Employees',
    caption: 'Active employees',
    icon: Users,
    tone: 'pink',
    value: (f) => formatCount(f.totalEmployees),
  },
  {
    id: 'active-certifications',
    label: 'Active Certifications',
    caption: 'Valid and verified',
    icon: Award,
    tone: 'blue',
    value: (f) => formatCount(f.certifications?.active),
  },
  {
    id: 'expiring-certifications',
    label: 'Expiring Certifications',
    caption: `Within ${EXPIRY_WARNING_DAYS} days`,
    icon: Clock,
    tone: 'amber',
    value: (f) => formatCount(f.certifications?.expiring),
  },
  {
    id: 'expired-certifications',
    label: 'Expired Certifications',
    caption: 'Requires renewal',
    icon: TriangleAlert,
    tone: 'red',
    value: (f) => formatCount(f.certifications?.expired),
  },
  {
    id: 'pending-verification',
    label: 'Pending Verification',
    caption: 'Awaiting review',
    icon: ClipboardCheck,
    tone: 'blue',
    value: (f) => formatCount(f.pendingVerifications),
  },
  {
    id: 'training-completion',
    label: 'Training Completion',
    caption: 'Required training completed',
    icon: TrendingUp,
    tone: 'pink',
    value: (f) => formatRate(f.trainingCompletionRate),
  },
];

export function SummaryCards({ figures }: { figures: DashboardFigures }) {
  return (
    <ul className={styles.summaryGrid} aria-label="Workforce summary">
      {CARDS.map((card) => {
        const Icon = card.icon;
        return (
          <li key={card.id} className={styles.card} data-testid={card.id}>
            <div className={cx(styles.cardIcon, TONE_CLASS[card.tone])}>
              <Icon aria-hidden="true" focusable="false" />
            </div>
            <p className={styles.cardLabel}>{card.label}</p>
            <p className={styles.cardValue}>
              <StatValue value={card.value(figures)} />
            </p>
            <p className={styles.cardCaption}>{card.caption}</p>
          </li>
        );
      })}
    </ul>
  );
}
