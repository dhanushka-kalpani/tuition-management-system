import { PageHeader } from '@/components/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ChargesTab } from './charges-tab';
import { FeePlansTab } from './fee-plans-tab';
import { OverviewTab } from './overview-tab';
import { PaymentsTab } from './payments-tab';

/** Teacher payment management: overview, fees owed, payments received and fee plans. */
export default function TeacherPaymentsPage() {
  return (
    <>
      <PageHeader title="Payments" description="Track class fees, record payments and follow up on outstanding balances." />
      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="fees">Fees</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="plans">Fee plans</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <OverviewTab />
        </TabsContent>
        <TabsContent value="fees">
          <ChargesTab />
        </TabsContent>
        <TabsContent value="payments">
          <PaymentsTab />
        </TabsContent>
        <TabsContent value="plans">
          <FeePlansTab />
        </TabsContent>
      </Tabs>
    </>
  );
}
