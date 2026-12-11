import { redirect } from "next/navigation";

export default function MultiAgentRedirectPage() {
  redirect("/ai-assistant?tab=multi-agent");
}
