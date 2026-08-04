// Analytics Hub · Phase C · Employees section layout.
// D25 · nested route TabBar wrapper (Employees | Tasks | Activity).
// R15/H14 · Does NOT touch existing /employees page.tsx content — this
// layout wraps ALL sub-routes under /employees, and delegates the tab
// content to the matching page.tsx.

import EmployeesTabBar from './_components/EmployeesTabBar';

export const dynamic = 'force-dynamic';

export default function EmployeesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <EmployeesTabBar />
      {children}
    </div>
  );
}
