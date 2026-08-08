function Skel({ hClass, className = '' }: { hClass: string; className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-surface-sunken ${hClass} ${className}`} />;
}

export default function StrategyMatrixLoading() {
  return (
    <div className="max-w-[1400px] mx-auto px-3 md:px-5 py-5 bg-surface-page min-h-full space-y-4">
      <Skel hClass="h-[34px]" className="w-64" />
      <Skel hClass="h-[420px]" />
    </div>
  );
}
