import { VideoEmbedHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Inline video — verification harness" };

export default function Page() {
  return (
    <div className="p-4">
      <h1 className="mb-2 text-lg font-semibold">Inline video inside a question</h1>
      <VideoEmbedHarness />
    </div>
  );
}
