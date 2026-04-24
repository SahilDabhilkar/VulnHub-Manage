const statusToVariant = {
  new: 'blue',
  in_review: 'amber',
  in_progress: 'amber',
  pending_retest: 'blue',
  resolved: 'green',
  closed: 'gray',
  wont_fix: 'gray',
  duplicate: 'gray',
  false_positive: 'gray',
  scheduled: 'blue',
  overdue: 'red',
  completed: 'green',
  non_critical: 'gray',
  critical: 'red',
  high: 'amber',
  medium: 'blue',
  low: 'gray',
};

const pulseDotStatuses = ['new', 'in_progress', 'in_review', 'overdue'];

const severityIcons = {
  critical: '🔴',
  high: '🟠',
  medium: '🔵',
  low: '⚪',
};

export default function Badge({ children, variant, className = '', showDot = true, showIcon = false }) {
  const text = children?.toString() || '';
  const lower = text.toLowerCase();
  const v = variant || statusToVariant[lower] || 'gray';
  const hasDot = showDot && pulseDotStatuses.includes(lower);
  const icon = showIcon && severityIcons[lower];

  return (
    <span className={`badge-${v} inline-flex items-center font-mono text-[10px] px-2 py-0.5 rounded border font-medium whitespace-nowrap ${className}`}>
      {hasDot && (
        <span
          className="badge-dot badge-dot-pulse"
          style={{
            background: v === 'red' ? 'var(--danger)' : v === 'amber' ? 'var(--warn)' : v === 'blue' ? 'var(--accent2)' : 'var(--muted)',
          }}
        />
      )}
      {icon && <span className="mr-1 text-[8px]">{icon}</span>}
      {text.replace(/_/g, ' ')}
    </span>
  );
}
