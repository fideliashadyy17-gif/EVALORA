import { LiveClassManage } from "@/components/live-class/LiveClassManage";
import { requireUser } from "@/lib/auth";
import { uuidSchema } from "@/lib/ids";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ManageLiveClassPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireUser();
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  return <LiveClassManage classId={id} />;
}
