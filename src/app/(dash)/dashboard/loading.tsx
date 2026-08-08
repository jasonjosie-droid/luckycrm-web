// Dashboard V1 · loading skeleton — matches M11 v2 layout shape to avoid CLS.
// PLAN §7.C.7 · P21. Shape mirrors DashboardV1Client so first paint has
// stable dimensions before hydration. Pure Tailwind classes — no inline
// style, complies with pre-commit Rule D (P17 CSP).

function Skel({ hClass, className = '' }: { hClass: string; className?: string }) {
  return (
    <div
      aria-hidden
      className={`animate-pulse rounded-lg bg-surface-sunken ${hClass} ${className}`}
    />
  );
}

export default function DashboardLoading() {
  return (
    <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 bg-surface-page min-h-full">
      <Skel hClass="h-[34px]" className="mb-4 w-48" />
      <Skel hClass="h-[42px]" className="mb-4" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
        <Skel hClass="h-[150px]" />
        <Skel hClass="h-[150px]" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Skel hClass="h-[110px]" />
        <Skel hClass="h-[110px]" />
        <Skel hClass="h-[110px]" />
        <Skel hClass="h-[110px]" />
      </div>
      <Skel hClass="h-[260px]" className="mb-4" />
      <Skel hClass="h-[180px]" className="mb-4" />
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 mb-4">
        <Skel hClass="h-[500px]" />
        <Skel hClass="h-[500px]" />
        <Skel hClass="h-[500px]" />
        <Skel hClass="h-[500px]" />
      </div>
      <Skel hClass="h-[200px]" className="mb-4" />
      <Skel hClass="h-[320px]" className="mb-4" />
      <Skel hClass="h-[420px]" />
    </div>
  );
}
