import { IbPremiumHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "IB Premium — verification harness" };

export default function Page() {
  return (
    <div className="p-4">
      <h1 className="mb-2 text-lg font-semibold">IB Premium interactive layer</h1>
      <IbPremiumHarness />
    </div>
  );
}
