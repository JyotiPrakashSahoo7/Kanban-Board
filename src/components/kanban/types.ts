export type Profile = { id: string; display_name: string; avatar_url: string | null };
export type List = { id: string; board_id: string; title: string; position: number };
export type Task = {
  id: string;
  list_id: string;
  board_id: string;
  title: string;
  description: string | null;
  assignee_id: string | null;
  due_date: string | null;
  position: number;
  created_by: string;
};
export type TaskWithProfile = Task & { assignee?: Profile | null };