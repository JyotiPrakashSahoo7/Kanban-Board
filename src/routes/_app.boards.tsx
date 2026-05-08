import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, LayoutGrid } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

export const Route = createFileRoute("/_app/boards")({
  head: () => ({ meta: [{ title: "Your Boards — Flowboard" }] }),
  component: BoardsPage,
});

type Board = { id: string; name: string; description: string | null; owner_id: string; updated_at: string };

function BoardsPage() {
  const { user } = useAuth();
  const [boards, setBoards] = useState<Board[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  async function load() {
    const { data, error } = await supabase
      .from("boards").select("id,name,description,owner_id,updated_at")
      .order("updated_at", { ascending: false });
    if (error) toast.error(error.message);
    else setBoards((data ?? []) as Board[]);
    setLoading(false);
  }

  useEffect(() => {
    load();
    const ch = supabase.channel("boards-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "boards" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "board_members" }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  async function createBoard(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const name = String(fd.get("name") ?? "").trim();
    const description = String(fd.get("description") ?? "").trim() || null;
    try { z.string().min(1).max(80).parse(name); } catch { toast.error("Name is required (1-80 chars)"); return; }
    setCreating(true);
    const { error } = await supabase.from("boards").insert({ name, description, owner_id: user!.id });
    setCreating(false);
    if (error) toast.error(error.message);
    else { toast.success("Board created"); setOpen(false); }
  }

  return (
    <main className="container mx-auto px-4 py-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Your boards</h1>
          <p className="text-sm text-muted-foreground">Boards you own or have been invited to.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2"><Plus className="h-4 w-4" /> New board</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Create a board</DialogTitle></DialogHeader>
            <form onSubmit={createBoard} className="space-y-4">
              <div><Label htmlFor="name">Name</Label><Input id="name" name="name" required maxLength={80} /></div>
              <div><Label htmlFor="description">Description</Label><Textarea id="description" name="description" maxLength={500} /></div>
              <DialogFooter><Button type="submit" disabled={creating}>{creating ? "Creating…" : "Create"}</Button></DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="text-muted-foreground">Loading…</div>
      ) : boards.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card/50 p-12 text-center">
          <LayoutGrid className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
          <p className="text-muted-foreground">No boards yet. Create your first one to get started.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {boards.map((b) => (
            <Link
              key={b.id}
              to="/boards/$boardId"
              params={{ boardId: b.id }}
              className="group rounded-xl border bg-card p-5 transition hover:-translate-y-0.5"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              <div className="mb-3 h-1.5 w-12 rounded-full" style={{ background: "var(--gradient-primary)" }} />
              <h3 className="font-semibold group-hover:text-primary">{b.name}</h3>
              {b.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{b.description}</p>}
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}