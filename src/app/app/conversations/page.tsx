import { ConversationInbox, type InboxItem } from "@/components/conversation-inbox";
import { getStaffContext } from "@/lib/server-context";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function ConversationsPage() {
  const ctx = await getStaffContext();
  const supabase = await createClient();
  const { data: conversations } = await supabase
    .from("conversations")
    .select("id, channel, status, assistant_paused, updated_at")
    .eq("business_id", ctx?.businessId ?? "")
    .order("updated_at", { ascending: false })
    .limit(50);

  // Dernier message de chaque fil en UNE requête (et non une par fil).
  const ids = (conversations ?? []).map((conv) => conv.id as string);
  const previews = new Map<string, string>();
  if (ids.length > 0) {
    const { data: recent } = await supabase
      .from("messages")
      .select("conversation_id, content, created_at")
      .in("conversation_id", ids)
      .neq("sender_role", "system")
      .order("created_at", { ascending: false })
      .limit(Math.min(1000, ids.length * 12));
    for (const message of recent ?? []) {
      const key = message.conversation_id as string;
      if (!previews.has(key)) previews.set(key, message.content as string);
    }
  }

  const items: InboxItem[] = (conversations ?? []).map((conv) => ({
    id: conv.id as string,
    channel: conv.channel as string,
    status: conv.status as string,
    assistant_paused: Boolean(conv.assistant_paused),
    updated_at: conv.updated_at as string,
    preview: previews.get(conv.id as string) ?? "",
  }));

  return <ConversationInbox items={items} />;
}
