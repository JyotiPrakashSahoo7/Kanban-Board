import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { LayoutGrid, Users, Zap, MoveRight } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Flowboard — Real-time Collaborative Kanban" },
      { name: "description", content: "Plan, track, and ship work together with a live, collaborative Kanban board." },
      { property: "og:title", content: "Flowboard — Real-time Collaborative Kanban" },
      { property: "og:description", content: "Plan, track, and ship work together with a live, collaborative Kanban board." },
    ],
  }),
  component: Index,
});

function Index() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen" style={{ background: "var(--gradient-bg)" }}>
      <header className="container mx-auto flex items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2 font-semibold">
          <div className="grid h-8 w-8 place-items-center rounded-lg text-primary-foreground" style={{ background: "var(--gradient-primary)" }}>
            <LayoutGrid className="h-4 w-4" />
          </div>
          Flowboard
        </div>
        <div className="flex gap-2">
          {user ? (
            <Button asChild><Link to="/boards">Open boards</Link></Button>
          ) : (
            <>
              <Button asChild variant="ghost"><Link to="/auth">Sign in</Link></Button>
              <Button asChild><Link to="/auth">Get started</Link></Button>
            </>
          )}
        </div>
      </header>

      <main className="container mx-auto px-6 pb-24 pt-12 md:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="text-balance text-5xl font-bold tracking-tight md:text-6xl">
            Plan together. <span className="bg-clip-text text-transparent" style={{ backgroundImage: "var(--gradient-primary)" }}>Ship faster.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            A real-time collaborative Kanban board for teams. Drag, drop, assign, and watch updates appear instantly for everyone on the board.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Button asChild size="lg" className="gap-2">
              <Link to={user ? "/boards" : "/auth"}>
                {user ? "Go to your boards" : "Start for free"} <MoveRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="mx-auto mt-20 grid max-w-5xl gap-6 md:grid-cols-3">
          {[
            { icon: LayoutGrid, t: "Boards & lists", d: "Organize work with Todo, In Progress and Done lists out of the box." },
            { icon: Users, t: "Invite your team", d: "Add members by email and collaborate in real time." },
            { icon: Zap, t: "Live updates", d: "Every drag, edit and assignment syncs instantly to all members." },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="rounded-xl border bg-card p-6" style={{ boxShadow: "var(--shadow-card)" }}>
              <div className="mb-3 grid h-10 w-10 place-items-center rounded-lg bg-accent text-accent-foreground">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
