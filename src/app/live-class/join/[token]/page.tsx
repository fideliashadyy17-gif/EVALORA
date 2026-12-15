import { LiveClassJoin } from "@/components/live-class/LiveClassJoin";
import { uuidSchema } from "@/lib/ids";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

/** Private invitation landing — public by necessity (guests have no account). */
export default async function LiveClassJoinPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!uuidSchema.safeParse(token).success) notFound();
  return <LiveClassJoin token={token} />;
}
