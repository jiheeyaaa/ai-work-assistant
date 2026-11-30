/** Database types for the AI Work Assistant Supabase schema. */

export type TaskStatus = "대기" | "진행 중" | "완료";

/** PostgreSQL DATE values are represented by Supabase as YYYY-MM-DD strings. */
export type ISODate = `${number}-${number}-${number}`;

type Relationship<
  ForeignKey extends string,
  Columns extends string[],
  Relation extends string,
  ReferencedColumns extends string[],
> = {
  foreignKeyName: ForeignKey;
  columns: Columns;
  isOneToOne: false;
  referencedRelation: Relation;
  referencedColumns: ReferencedColumns;
};

type Table<Row, Insert, Update, Relations = []> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: Relations;
};

type CreationField = {
  created_at: string;
};

export type MeetingRow = CreationField & {
  id: string;
  user_id: string;
  title: string;
  summary: string | null;
  source_content: string | null;
};

export type DecisionRow = CreationField & {
  id: string;
  user_id: string;
  meeting_id: string;
  content: string;
};

export type TaskRow = CreationField & {
  id: string;
  user_id: string;
  meeting_id: string;
  title: string;
  assignee: string | null;
  due_date: ISODate | null;
  status: TaskStatus;
};

export type Database = {
  public: {
    Tables: {
      meetings: Table<
        MeetingRow,
        {
          id?: string;
          user_id?: string;
          title: string;
          summary?: string | null;
          source_content?: string | null;
          created_at?: string;
        },
        {
          title?: string;
          summary?: string | null;
          source_content?: string | null;
        },
        []
      >;
      decisions: Table<
        DecisionRow,
        {
          id?: string;
          user_id?: string;
          meeting_id: string;
          content: string;
          created_at?: string;
        },
        {
          meeting_id?: string;
          content?: string;
        },
        [Relationship<"decisions_meeting_owner_fkey", ["meeting_id", "user_id"], "meetings", ["id", "user_id"]>]
      >;
      tasks: Table<
        TaskRow,
        {
          id?: string;
          user_id?: string;
          meeting_id: string;
          title: string;
          assignee?: string | null;
          due_date?: ISODate | null;
          status?: TaskStatus;
          created_at?: string;
        },
        {
          meeting_id?: string;
          title?: string;
          assignee?: string | null;
          due_date?: ISODate | null;
          status?: TaskStatus;
        },
        [Relationship<"tasks_meeting_owner_fkey", ["meeting_id", "user_id"], "meetings", ["id", "user_id"]>]
      >;
    };
    Views: Record<string, never>;
    Functions: {
      save_meeting_analysis: {
        Args: {
          p_title: string;
          p_summary: string;
          p_source_content: string;
          p_decisions: { content: string }[];
          p_tasks: { title: string; assignee: string | null; due_date: string | null }[];
        };
        Returns: string;
      };
    };
    Enums: {
      task_status: TaskStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};
