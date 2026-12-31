import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ResetPasswordClient } from "./reset-password-client";
import { studioDestination } from "@/lib/auth";

export default async function ResetPasswordPage({ searchParams }: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  return <ResetPasswordClient destination={typeof next === "string" ? studioDestination(next) : "/profile"} />;
}
