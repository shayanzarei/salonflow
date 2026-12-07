import BillingClient from "./BillingClient";
import { isBetaModeEnabled } from "@/lib/tenant-access";

export default function BillingPage() {
  return <BillingClient betaMode={isBetaModeEnabled()} />;
}
