import { PageShell } from "@/components/ui";
import WeekFlow from "./week-flow";

export const metadata = { title: "Week" };

export default function WeekPage() {
  return (
    <PageShell>
      <WeekFlow />
    </PageShell>
  );
}
