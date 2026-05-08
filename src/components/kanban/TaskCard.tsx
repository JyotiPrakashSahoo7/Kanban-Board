import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Calendar, User as UserIcon } from "lucide-react";
import { format } from "date-fns";
import type { TaskWithProfile } from "./types";

export function TaskCard({ task, onClick }: { task: TaskWithProfile; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: "task", listId: task.list_id },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={(e) => { if (!isDragging) onClick(); e.stopPropagation(); }}
      className="cursor-grab rounded-lg border bg-card p-3 text-sm active:cursor-grabbing"
    >
      <p className="font-medium leading-snug">{task.title}</p>
      {task.description && (
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{task.description}</p>
      )}
      {(task.due_date || task.assignee) && (
        <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
          {task.due_date && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {format(new Date(task.due_date), "MMM d")}
            </span>
          )}
          {task.assignee && (
            <span className="inline-flex items-center gap-1">
              <UserIcon className="h-3 w-3" />
              {task.assignee.display_name}
            </span>
          )}
        </div>
      )}
    </div>
  );
}