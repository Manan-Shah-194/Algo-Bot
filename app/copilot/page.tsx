import { redirect } from "next/navigation";

export default function CopilotRedirectPage() {
  redirect("/ai-assistant?tab=copilot");
}
