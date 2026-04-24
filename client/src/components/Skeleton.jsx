export function SkeletonText({ width = '100%', height = '14px', className = '' }) {
  return <div className={`skeleton ${className}`} style={{ width, height, borderRadius: '6px' }} />;
}

export function SkeletonCard({ className = '' }) {
  return (
    <div className={`stat-card ${className}`}>
      <div className="skeleton" style={{ width: '48px', height: '36px', margin: '0 auto 12px', borderRadius: '8px' }} />
      <div className="skeleton" style={{ width: '80px', height: '10px', margin: '0 auto', borderRadius: '4px' }} />
    </div>
  );
}

export function SkeletonTableRow({ cols = 5 }) {
  return (
    <tr>
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="skeleton" style={{ width: `${60 + Math.random() * 40}%`, height: '12px' }} />
        </td>
      ))}
    </tr>
  );
}

export function SkeletonTable({ rows = 5, cols = 5 }) {
  return (
    <div className="rounded-xl overflow-hidden" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
      <table className="w-full">
        <thead>
          <tr style={{ background: 'var(--surface2)' }}>
            {Array.from({ length: cols }).map((_, i) => (
              <th key={i} className="px-4 py-3"><div className="skeleton" style={{ width: '60px', height: '8px' }} /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => <SkeletonTableRow key={i} cols={cols} />)}
        </tbody>
      </table>
    </div>
  );
}

export function SkeletonDashboard() {
  return (
    <div className="animate-fade-in">
      <div className="mb-6">
        <div className="skeleton" style={{ width: '140px', height: '22px', marginBottom: '6px' }} />
        <div className="skeleton" style={{ width: '200px', height: '14px' }} />
      </div>
      <div className="grid grid-cols-4 gap-4 mb-6">
        {[1,2,3,4].map(i => <SkeletonCard key={i} />)}
      </div>
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="skeleton" style={{ width: '100%', height: '180px', borderRadius: '12px' }} />
        <div className="skeleton" style={{ width: '100%', height: '180px', borderRadius: '12px' }} />
      </div>
      <div className="skeleton" style={{ width: '100%', height: '120px', borderRadius: '12px' }} />
    </div>
  );
}
