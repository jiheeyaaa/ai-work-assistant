'use client';

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { TaskRow } from "@/types/database";

export type TaskWithMeeting = TaskRow & { meetingTitle: string };

export function useTaskData() {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const [tasks, setTasks] = useState<TaskWithMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    if (!userId) {
      setTasks([]);
      setLoading(false);
      return;
    }

    let active = true;
    setTasks([]);
    setLoading(true);
    setError("");
    const supabase = getSupabaseClient();
    if (!supabase) {
      setError("Supabase 연결 설정을 확인해 주세요.");
      setLoading(false);
      return;
    }

    void (async () => {
      try {
        const { data, error: queryError } = await supabase
          .from("tasks")
          .select("*")
          .order("created_at", { ascending: false });
        if (!active) return;
        if (queryError) {
          setError("저장된 업무를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
          setLoading(false);
          return;
        }
        const taskRows = data ?? [];
        const meetingIds = [...new Set(taskRows.map((task) => task.meeting_id))];
        const { data: meetings, error: meetingError } = meetingIds.length
          ? await supabase.from("meetings").select("id, title").in("id", meetingIds)
          : { data: [], error: null };
        if (!active) return;
        if (meetingError) {
          setError("관련 회의 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
          setLoading(false);
          return;
        }
        const meetingTitles = new Map((meetings ?? []).map((meeting) => [meeting.id, meeting.title]));
        setTasks(taskRows.map((task) => ({ ...task, meetingTitle: meetingTitles.get(task.meeting_id) ?? "회의 정보 없음" })));
        setLoading(false);
      } catch {
        if (!active) return;
        setError("저장된 업무를 불러오지 못했습니다. 네트워크 연결을 확인해 주세요.");
        setLoading(false);
      }
    })();

    return () => { active = false; };
  }, [authLoading, userId, reloadVersion]);

  return { tasks, loading: authLoading || loading, error, refresh: () => setReloadVersion((value) => value + 1) };
}

export function formatTaskDate(value: string | null) {
  return value ? value.slice(2) : "미지정";
}
