"use server";

import { createClient } from "@/lib/supabase/server";

export async function signOutAction(studio: boolean) {
  const supabase = await createClient();

  // 无论是否获取到用户，都尝试执行注销操作以清除可能存在的会话
  const { error } = await supabase.auth.signOut({ scope: studio ? "local" : "global" });
  if (error) throw error;
}
