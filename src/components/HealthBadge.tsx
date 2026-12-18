import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert, XCircle } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { LinkHealth } from '@/types/linkshelf';
import { formatFullDate } from '@/lib/utils';

interface HealthBadgeProps {
  health: LinkHealth;
  compact?: boolean;
}

export function HealthBadge({ health, compact = false }: HealthBadgeProps) {
  if (health.status === 'unchecked' && compact) {
    return null;
  }

  const config = {
    healthy: {
      icon: CheckCircle2,
      label: health.statusCode ? `Live (${health.statusCode})` : 'Live',
      classes: 'border-forest-border bg-forest-soft text-forest',
      tip: health.checkedAt
        ? `Healthy (${health.statusCode ?? '2xx'}) · Checked ${formatFullDate(health.checkedAt)}`
        : 'Link is reachable',
    },
    broken: {
      icon: XCircle,
      label: health.statusCode ? `Broken (${health.statusCode})` : 'Broken',
      classes: 'border-danger/25 bg-danger-soft text-danger',
      tip: `${health.error || 'Unreachable link'}${health.checkedAt ? ` · Checked ${formatFullDate(health.checkedAt)}` : ''}`,
    },
    restricted: {
      icon: ShieldAlert,
      label: health.statusCode ? `Restricted (${health.statusCode})` : 'Restricted',
      classes: 'border-amber/25 bg-amber-soft text-amber',
      tip: `${health.error || 'Site blocks automated checks'} · Checked ${health.checkedAt ? formatFullDate(health.checkedAt) : ''}`,
    },
    skipped: {
      icon: AlertTriangle,
      label: 'Local/Skipped',
      classes: 'border-border bg-surface-muted text-ink-muted',
      tip: health.error || 'Non-HTTP URL skipped',
    },
    unchecked: {
      icon: HelpCircle,
      label: 'Unchecked',
      classes: 'border-border bg-surface text-ink-muted',
      tip: 'Not checked yet',
    },
  }[health.status];

  const Icon = config.icon;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${config.classes}`}
        >
          <Icon className="h-3 w-3 shrink-0" />
          {!compact && <span>{config.label}</span>}
          {compact && health.status !== 'healthy' && <span>{config.label}</span>}
        </span>
      </TooltipTrigger>
      <TooltipContent>{config.tip}</TooltipContent>
    </Tooltip>
  );
}
