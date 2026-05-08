import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TaskCard } from "./TaskCard";
import type { List, TaskWithProfile } from "./types";

export function ListColumn({
  list, tasks, onAddTask, onDeleteList, onOpenTask,
}: {
  list: List;
  tasks: TaskWithProfile[];
  onAddTask: (listId: string) => void;
  onDeleteList: (listId: string) => void;
  onOpenTask: (task: TaskWithProfile) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: list.id, data: { type: "list", listId: list.id } });

  return (
    <div className="flex w-72 shrink-0 flex-col rounded-xl bg-secondary/60 p-3">
      <div className="mb-2 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">{list.title}</h3>
          <span className="rounded-full bg-background px-2 py-0.5 text-xs text-muted-foreground">{tasks.length}</span>
        </div>
        <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => onDeleteList(list.id)}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div
        ref={setNodeRef}
        className={`flex min-h-[60px] flex-col gap-2 rounded-lg p-1 transition-colors ${isOver ? "bg-accent/60" : ""}`}
      >
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((t) => <TaskCard key={t.id} task={t} onClick={() => onOpenTask(t)} />)}
        </SortableContext>
      </div>
      <Button variant="ghost" size="sm" className="mt-2 justify-start gap-2 text-muted-foreground" onClick={() => onAddTask(list.id)}>
        <Plus className="h-4 w-4" /> Add task
      </Button>
    </div>
  );
}