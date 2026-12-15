import { LiveClassRoom } from "@/components/live-class/LiveClassRoom";
import { uuidSchema } from "@/lib/ids";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * The classroom itself. No session requirement: guests hold a server-only
 * participant credential issued by the validated join endpoint — sign-in is
 * optional, authorization is not.
 */
export default async function LiveClassRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  return <LiveClassRoom classId={id} />;
}
