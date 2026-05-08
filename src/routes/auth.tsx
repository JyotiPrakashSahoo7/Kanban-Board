import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LayoutGrid } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Sign in — Flowboard" }] }),
  component: AuthPage,
});

const emailSchema = z.string().email().max(255);
const passwordSchema = z.string().min(6).max(72);
const nameSchema = z.string().trim().min(1).max(60);

function AuthPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate({ to: "/boards" });
  }, [user, loading, navigate]);

  async function onSignIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email"));
    const password = String(fd.get("password"));
    try {
      emailSchema.parse(email); passwordSchema.parse(password);
    } catch { toast.error("Enter a valid email and password (6+ chars)"); return; }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) toast.error(error.message);
  }

  async function onSignUp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email"));
    const password = String(fd.get("password"));
    const display_name = String(fd.get("display_name"));
    try {
      emailSchema.parse(email); passwordSchema.parse(password); nameSchema.parse(display_name);
    } catch { toast.error("Check your inputs (name, valid email, 6+ char password)"); return; }
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email, password,
      options: { emailRedirectTo: `${window.location.origin}/boards`, data: { display_name } },
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success("Account created! Check your email to confirm, then sign in.");
  }

  return (
    <div className="min-h-screen grid place-items-center px-4" style={{ background: "var(--gradient-bg)" }}>
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2 font-semibold">
          <div className="grid h-8 w-8 place-items-center rounded-lg text-primary-foreground" style={{ background: "var(--gradient-primary)" }}>
            <LayoutGrid className="h-4 w-4" />
          </div>
          Flowboard
        </Link>
        <div className="rounded-2xl border bg-card p-6" style={{ boxShadow: "var(--shadow-elegant)" }}>
          <Tabs defaultValue="signin">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="signin">Sign in</TabsTrigger>
              <TabsTrigger value="signup">Sign up</TabsTrigger>
            </TabsList>
            <TabsContent value="signin">
              <form onSubmit={onSignIn} className="space-y-4 pt-4">
                <div><Label htmlFor="si-email">Email</Label><Input id="si-email" name="email" type="email" required maxLength={255} /></div>
                <div><Label htmlFor="si-password">Password</Label><Input id="si-password" name="password" type="password" required maxLength={72} /></div>
                <Button type="submit" className="w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
              </form>
            </TabsContent>
            <TabsContent value="signup">
              <form onSubmit={onSignUp} className="space-y-4 pt-4">
                <div><Label htmlFor="su-name">Display name</Label><Input id="su-name" name="display_name" required maxLength={60} /></div>
                <div><Label htmlFor="su-email">Email</Label><Input id="su-email" name="email" type="email" required maxLength={255} /></div>
                <div><Label htmlFor="su-password">Password</Label><Input id="su-password" name="password" type="password" required minLength={6} maxLength={72} /></div>
                <Button type="submit" className="w-full" disabled={busy}>{busy ? "Creating…" : "Create account"}</Button>
              </form>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}