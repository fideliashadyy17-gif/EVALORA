import { LiveClassRecordings } from "@/components/live-class/LiveClassRecordings";
import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LiveClassRecordingsPage() {
  await requireUser();
  return <LiveClassRecordings />;
}
