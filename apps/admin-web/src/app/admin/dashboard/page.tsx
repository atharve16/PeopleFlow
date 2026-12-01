import { PageContainer } from "@/components/layouts/page-container";

export default function AdminDashboardPage() {
  return (
    <PageContainer>
      <div className="mb-6 space-y-4 lg:mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">Admin workspace</p>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Workforce overview</h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
          Dashboard content will be migrated in a later slice.
        </p>
      </div>
    </PageContainer>
  );
}
