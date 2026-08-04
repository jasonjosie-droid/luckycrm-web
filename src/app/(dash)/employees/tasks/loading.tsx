function Skel({ hClass, className = '' }: { hClass: string; className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-dash-border-soft ${hClass} ${className}`} />;
}

export default function EmployeesTasksLoading() {
  return (
    <div>
      <Skel hClass="h-[28px]" className="w-24 mb-2" />
      <Skel hClass="h-[42px]" className="mb-3" />
      <Skel hClass="h-[380px]" />
    </div>
  );
}
