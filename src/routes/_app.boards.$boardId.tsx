import { createFileRoute, useParams, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  DndContext, DragOverlay, PointerSensor, useSensor, useSensors,
  closestCorners, type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronLeft, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { ListColumn } from "@/components/kanban/ListColumn";
import { TaskCard } from "@/components/kanban/TaskCard";
import type { List, Profile, Task, TaskWithProfile } from "@/components/kanban/types";

export const Route = createFileRoute("/_app/boards/$boardId")({
  head: () => ({ meta: [{ title: "Board — Flowboard" }] }),
  component: BoardPage,
});

type BoardData = { id: string; name: string; description: string | null; owner_id: string };
type Member = { user_id: string; role: "admin" | "member"; profile: Profile | null };

function BoardPage() {
  const { boardId } = useParams({ from: "/_app/boards/$boardId" });
  const { user } = useAuth();

  const [board, setBoard] = useState<BoardData | null>(null);
  const [lists, setLists] = useState<List[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTask, setActiveTask] = useState<TaskWithProfile | null>(null);

  // dialogs
  const [taskDialog, setTaskDialog] = useState<{ open: boolean; listId?: string; task?: TaskWithProfile }>({ open: false });
  const [memberDialog, setMemberDialog] = useState(false);
  const [addListOpen, setAddListOpen] = useState(false);

  const profileById = useMemo(() => {
    const m: Record<string, Profile> = {};
    members.forEach((mem) => { if (mem.profile) m[mem.user_id] = mem.profile; });
    return m;
  }, [members]);

  const tasksWithProfiles: TaskWithProfile[] = useMemo(
    () => tasks.map((t) => ({ ...t, assignee: t.assignee_id ? profileById[t.assignee_id] ?? null : null })),
    [tasks, profileById]
  );

  const isAdmin = !!members.find((m) => m.user_id === user?.id && m.role === "admin") || board?.owner_id === user?.id;

  async function loadAll() {
    const [b, l, t, mem] = await Promise.all([
      supabase.from("boards").select("*").eq("id", boardId).maybeSingle(),
      supabase.from("lists").select("*").eq("board_id", boardId).order("position"),
      supabase.from("tasks").select("*").eq("board_id", boardId).order("position"),
      supabase.from("board_members").select("user_id, role, profiles:profiles!board_members_user_id_fkey(id,display_name,avatar_url)").eq("board_id", boardId),
    ]);
    if (b.error) { toast.error(b.error.message); setLoading(false); return; }
    setBoard(b.data as BoardData);
    setLists((l.data ?? []) as List[]);
    setTasks((t.data ?? []) as Task[]);
    // fetch profiles separately if join didn't work due to FK naming
    const memberRows = (mem.data ?? []) as any[];
    if (memberRows.length && !memberRows[0].profiles) {
      const ids = memberRows.map((m) => m.user_id);
      const { data: profs } = await supabase.from("profiles").select("id,display_name,avatar_url").in("id", ids);
      const map = new Map((profs ?? []).map((p: any) => [p.id, p]));
      setMembers(memberRows.map((m) => ({ user_id: m.user_id, role: m.role, profile: map.get(m.user_id) ?? null })));
    } else {
      setMembers(memberRows.map((m) => ({ user_id: m.user_id, role: m.role, profile: m.profiles })));
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    const ch = supabase.channel(`board-${boardId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "lists", filter: `board_id=eq.${boardId}` }, () => loadAll())
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `board_id=eq.${boardId}` }, () => loadAll())
      .on("postgres_changes", { event: "*", schema: "public", table: "board_members", filter: `board_id=eq.${boardId}` }, () => loadAll())
      .on("postgres_changes", { event: "*", schema: "public", table: "boards", filter: `id=eq.${boardId}` }, () => loadAll())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  function tasksByList(listId: string) {
    return tasksWithProfiles.filter((t) => t.list_id === listId).sort((a, b) => a.position - b.position);
  }

  function onDragStart(e: DragStartEvent) {
    const t = tasksWithProfiles.find((x) => x.id === e.active.id);
    if (t) setActiveTask(t);
  }

  function onDragOver(e: DragOverEvent) {
    const { active, over } = e;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    setTasks((prev) => {
      const a = prev.find((t) => t.id === activeId);
      if (!a) return prev;
      const overType = (over.data.current as any)?.type;
      const overListId = overType === "list" ? overId : prev.find((t) => t.id === overId)?.list_id;
      if (!overListId || a.list_id === overListId) return prev;
      return prev.map((t) => (t.id === activeId ? { ...t, list_id: overListId } : t));
    });
  }

  async function onDragEnd(e: DragEndEvent) {
    setActiveTask(null);
    const { active, over } = e;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    const a = tasks.find((t) => t.id === activeId);
    if (!a) return;

    const overType = (over.data.current as any)?.type;
    const targetListId = overType === "list" ? overId : tasks.find((t) => t.id === overId)?.list_id ?? a.list_id;

    // build new ordering
    const inTarget = tasks.filter((t) => t.list_id === targetListId && t.id !== activeId).sort((x, y) => x.position - y.position);
    let insertIdx = inTarget.length;
    if (overType === "task") {
      const overIdx = inTarget.findIndex((t) => t.id === overId);
      if (overIdx >= 0) insertIdx = overIdx;
    }
    const reordered = [...inTarget.slice(0, insertIdx), { ...a, list_id: targetListId }, ...inTarget.slice(insertIdx)];

    // optimistic
    setTasks((prev) => {
      const others = prev.filter((t) => t.list_id !== targetListId && t.id !== activeId);
      return [...others, ...reordered.map((t, i) => ({ ...t, position: i }))];
    });

    // persist
    const updates = reordered.map((t, i) =>
      supabase.from("tasks").update({ list_id: targetListId, position: i }).eq("id", t.id)
    );
    const results = await Promise.all(updates);
    const err = results.find((r) => r.error);
    if (err?.error) { toast.error(err.error.message); loadAll(); }
  }

  async function saveTask(form: FormData) {
    const title = String(form.get("title") ?? "").trim();
    const description = String(form.get("description") ?? "").trim() || null;
    const due_raw = String(form.get("due_date") ?? "");
    const assignee_id = String(form.get("assignee_id") ?? "") || null;
    if (!title || title.length > 200) { toast.error("Title required (max 200)"); return; }
    const due_date = due_raw ? new Date(due_raw).toISOString() : null;

    if (taskDialog.task) {
      const { error } = await supabase.from("tasks").update({ title, description, due_date, assignee_id }).eq("id", taskDialog.task.id);
      if (error) toast.error(error.message); else toast.success("Task updated");
    } else {
      const listId = taskDialog.listId!;
      const max = tasks.filter((t) => t.list_id === listId).reduce((m, t) => Math.max(m, t.position), -1);
      const { error } = await supabase.from("tasks").insert({
        title, description, due_date, assignee_id,
        list_id: listId, board_id: boardId, position: max + 1, created_by: user!.id,
      });
      if (error) toast.error(error.message); else toast.success("Task added");
    }
    setTaskDialog({ open: false });
  }

  async function deleteTask() {
    if (!taskDialog.task) return;
    const { error } = await supabase.from("tasks").delete().eq("id", taskDialog.task.id);
    if (error) toast.error(error.message); else toast.success("Task deleted");
    setTaskDialog({ open: false });
  }

  async function deleteList(listId: string) {
    if (!confirm("Delete this list and all its tasks?")) return;
    const { error } = await supabase.from("lists").delete().eq("id", listId);
    if (error) toast.error(error.message);
  }

  async function addList(form: FormData) {
    const title = String(form.get("title") ?? "").trim();
    if (!title || title.length > 60) { toast.error("Title required (max 60)"); return; }
    const max = lists.reduce((m, l) => Math.max(m, l.position), -1);
    const { error } = await supabase.from("lists").insert({ title, board_id: boardId, position: max + 1 });
    if (error) toast.error(error.message); else setAddListOpen(false);
  }

  async function inviteMember(form: FormData) {
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    if (!email) return;
    const { error } = await supabase.rpc("invite_member_by_email", { _board_id: boardId, _email: email });
    if (error) toast.error(error.message); else toast.success("Member added");
  }

  if (loading) return <div className="container mx-auto p-8 text-muted-foreground">Loading board…</div>;
  if (!board) return <div className="container mx-auto p-8">Board not found.</div>;

  return (
    <main className="flex h-[calc(100vh-57px)] flex-col">
      <div className="container mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-4">
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="gap-1"><Link to="/boards"><ChevronLeft className="h-4 w-4" /> Boards</Link></Button>
          <h1 className="text-2xl font-bold tracking-tight">{board.name}</h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex -space-x-2">
            {members.slice(0, 5).map((m) => (
              <div key={m.user_id} title={m.profile?.display_name ?? ""}
                   className="grid h-8 w-8 place-items-center rounded-full border-2 border-background bg-primary text-xs font-semibold text-primary-foreground">
                {(m.profile?.display_name ?? "?").slice(0, 1).toUpperCase()}
              </div>
            ))}
          </div>
          <Dialog open={memberDialog} onOpenChange={setMemberDialog}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2"><Users className="h-4 w-4" /> Members</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Board members</DialogTitle></DialogHeader>
              <div className="space-y-2">
                {members.map((m) => (
                  <div key={m.user_id} className="flex items-center justify-between rounded-md border p-2 text-sm">
                    <span>{m.profile?.display_name ?? m.user_id.slice(0, 8)}</span>
                    <span className="text-xs text-muted-foreground">{m.role}</span>
                  </div>
                ))}
              </div>
              {isAdmin && (
                <form onSubmit={(e) => { e.preventDefault(); inviteMember(new FormData(e.currentTarget)); e.currentTarget.reset(); }} className="mt-2 flex gap-2">
                  <Input name="email" type="email" placeholder="member@email.com" required />
                  <Button type="submit" className="gap-2"><UserPlus className="h-4 w-4" /> Invite</Button>
                </form>
              )}
              {!isAdmin && <p className="text-xs text-muted-foreground">Only admins can invite new members.</p>}
            </DialogContent>
          </Dialog>
          <Dialog open={addListOpen} onOpenChange={setAddListOpen}>
            <DialogTrigger asChild><Button size="sm" className="gap-2"><Plus className="h-4 w-4" /> List</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New list</DialogTitle></DialogHeader>
              <form onSubmit={(e) => { e.preventDefault(); addList(new FormData(e.currentTarget)); }} className="space-y-3">
                <div><Label htmlFor="title">Title</Label><Input id="title" name="title" required maxLength={60} /></div>
                <DialogFooter><Button type="submit">Create list</Button></DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="flex-1 overflow-x-auto px-4 pb-6">
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd}>
          <div className="flex gap-4">
            {lists.map((l) => (
              <ListColumn
                key={l.id}
                list={l}
                tasks={tasksByList(l.id)}
                onAddTask={(listId) => setTaskDialog({ open: true, listId })}
                onDeleteList={deleteList}
                onOpenTask={(task) => setTaskDialog({ open: true, task })}
              />
            ))}
          </div>
          <DragOverlay>{activeTask && <TaskCard task={activeTask} onClick={() => {}} />}</DragOverlay>
        </DndContext>
      </div>

      <Dialog open={taskDialog.open} onOpenChange={(o) => setTaskDialog(o ? taskDialog : { open: false })}>
        <DialogContent>
          <DialogHeader><DialogTitle>{taskDialog.task ? "Edit task" : "New task"}</DialogTitle></DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); saveTask(new FormData(e.currentTarget)); }} className="space-y-3">
            <div><Label htmlFor="t-title">Title</Label><Input id="t-title" name="title" required maxLength={200} defaultValue={taskDialog.task?.title} /></div>
            <div><Label htmlFor="t-desc">Description</Label><Textarea id="t-desc" name="description" maxLength={2000} defaultValue={taskDialog.task?.description ?? ""} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="t-due">Due date</Label>
                <Input id="t-due" name="due_date" type="date"
                       defaultValue={taskDialog.task?.due_date ? taskDialog.task.due_date.slice(0, 10) : ""} />
              </div>
              <div>
                <Label>Assignee</Label>
                <Select name="assignee_id" defaultValue={taskDialog.task?.assignee_id ?? "none"}>
                  <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {members.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>{m.profile?.display_name ?? m.user_id.slice(0, 8)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="flex justify-between sm:justify-between">
              {taskDialog.task ? (
                <Button type="button" variant="ghost" className="text-destructive gap-2" onClick={deleteTask}>
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              ) : <span />}
              <Button type="submit">{taskDialog.task ? "Save" : "Create"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}