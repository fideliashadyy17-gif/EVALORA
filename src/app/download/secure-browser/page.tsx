import type { Metadata } from "next";
import DownloadClient from "./DownloadClient";

export const metadata: Metadata = {
  title: "Télécharger EVALORA Lockdown — Windows & Android",
  description:
    "Application officielle EVALORA Lockdown : exécutable Windows, APK Android distribuée uniquement par EVALORA, iPad non pris en charge.",
};

export default function DownloadSecureBrowserPage() {
  return <DownloadClient />;
}
