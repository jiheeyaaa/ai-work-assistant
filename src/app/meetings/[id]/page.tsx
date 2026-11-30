'use client';

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { DueDatePicker, dueDateValidationError, parseShortDate } from "@/components/due-date-picker";
import { useAuth } from "@/components/auth-provider";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { DecisionRow, ISODate, MeetingRow, TaskRow, TaskStatus } from "@/types/database";

type NewTask = { title: string; assignee: string; dueDate: string; status: TaskStatus };

export default function MeetingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [meeting, setMeeting] = useState<MeetingRow | null>(null);
  const [decisions, setDecisions] = useState<DecisionRow[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [draft, setDraft] = useState<NewTask | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<NewTask | null>(null);
  const [taskError, setTaskError] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [savedTaskId, setSavedTaskId] = useState<string | null>(null);

  const loadMeeting = useCallback(async () => {
    if (authLoading) return;
    if (!user) { setLoading(false); setLoadError("로그인이 필요합니다."); return; }
    const supabase = getSupabaseClient();
    if (!supabase) { setLoading(false); setLoadError("Supabase 연결 설정을 확인해 주세요."); return; }
    setLoading(true);
    setLoadError("");
    const [meetingResult, decisionsResult, tasksResult] = await Promise.all([
      supabase.from("meetings").select("*").eq("id", id).maybeSingle(),
      supabase.from("decisions").select("*").eq("meeting_id", id).order("created_at", { ascending: true }),
      supabase.from("tasks").select("*").eq("meeting_id", id).order("created_at", { ascending: false }),
    ]);
    if (meetingResult.error || decisionsResult.error || tasksResult.error) {
      setLoading(false);
      setLoadError("회의 정보를 불러오지 못했습니다. 다시 시도해 주세요.");
      return;
    }
    if (!meetingResult.data) {
      setLoading(false);
      setLoadError("회의를 찾을 수 없습니다.");
      return;
    }
    setMeeting(meetingResult.data);
    setDecisions(decisionsResult.data ?? []);
    setTasks(tasksResult.data ?? []);
    setLoading(false);
  }, [authLoading, id, user]);

  useEffect(() => { void loadMeeting(); }, [loadMeeting]);

  function startAddingTask() {
    if (editingId) return;
    setDraft({ title: "", assignee: "", dueDate: "", status: "대기" });
    setTaskError("");
  }

  function startEditingTask(task: TaskRow) {
    if (draft || editingId) return;
    setEditingId(task.id);
    setEditDraft({ title: task.title, assignee: task.assignee ?? "", dueDate: task.due_date ? task.due_date.slice(2) : "", status: task.status });
    setTaskError("");
  }

  async function saveTaskEdit() {
    if (!editingId || !editDraft || isSavingEdit) return;
    if (!editDraft.title.trim()) { setTaskError("업무명을 입력해 주세요."); return; }
    if (editDraft.title.length > 50) { setTaskError("업무명은 50자 이내로 입력해 주세요."); return; }
    const dateError = dueDateValidationError(editDraft.dueDate);
    if (dateError) { setTaskError(dateError); return; }
    const supabase = getSupabaseClient();
    if (!supabase) { setTaskError("Supabase 연결 설정을 확인해 주세요."); return; }
    setIsSavingEdit(true);
    setTaskError("");
    const { data, error } = await supabase.from("tasks").update({
      title: editDraft.title.trim(),
      assignee: editDraft.assignee.trim() || null,
      due_date: (editDraft.dueDate.trim() ? parseShortDate(editDraft.dueDate) : null) as ISODate | null,
      status: editDraft.status,
    }).eq("id", editingId).select("*").single();
    setIsSavingEdit(false);
    if (error || !data) { setTaskError("업무를 수정하지 못했습니다. 다시 시도해 주세요."); return; }
    setTasks((current) => current.map((task) => task.id === data.id ? data : task));
    setEditingId(null);
    setEditDraft(null);
    flashSavedTask(data.id);
  }

  async function saveTask() {
    if (!draft || !meeting || isAdding) return;
    if (!draft.title.trim()) { setTaskError("업무명을 입력해 주세요."); return; }
    if (draft.title.length > 50) { setTaskError("업무명은 50자 이내로 입력해 주세요."); return; }
    const dateError = dueDateValidationError(draft.dueDate);
    if (dateError) { setTaskError(dateError); return; }
    const supabase = getSupabaseClient();
    if (!supabase) { setTaskError("Supabase 연결 설정을 확인해 주세요."); return; }
    setIsAdding(true);
    setTaskError("");
    const { data, error } = await supabase.from("tasks").insert({
      meeting_id: meeting.id,
      title: draft.title.trim(),
      assignee: draft.assignee.trim() || null,
      due_date: (draft.dueDate.trim() ? parseShortDate(draft.dueDate) : null) as ISODate | null,
      status: draft.status,
    }).select("*").single();
    setIsAdding(false);
    if (error || !data) { setTaskError("업무를 저장하지 못했습니다. 다시 시도해 주세요."); return; }
    setTasks((current) => [data, ...current]);
    setDraft(null);
    flashSavedTask(data.id);
  }

  function flashSavedTask(taskId: string) {
    setSavedTaskId(taskId);
    window.setTimeout(() => setSavedTaskId((current) => current === taskId ? null : current), 1600);
  }

  async function deleteMeeting() {
    if (!meeting || isDeleting || !window.confirm("회의를 삭제하면 연결된 결정사항과 업무도 함께 삭제됩니다. 삭제할까요?")) return;
    const supabase = getSupabaseClient();
    if (!supabase) { setLoadError("Supabase 연결 설정을 확인해 주세요."); return; }
    setIsDeleting(true);
    const { error } = await supabase.from("meetings").delete().eq("id", meeting.id);
    setIsDeleting(false);
    if (error) { setLoadError("회의를 삭제하지 못했습니다. 다시 시도해 주세요."); return; }
    router.push("/tasks");
  }

  if (loading) return <div className="page-stack"><p className="muted">회의 정보를 불러오고 있습니다.</p></div>;
  if (loadError || !meeting) return <div className="page-stack"><p className="field-error" role="alert">{loadError || "회의를 찾을 수 없습니다."}</p><Link className="text-link" href="/tasks">Tasks로 돌아가기</Link></div>;

  return <div className="page-stack meeting-detail-page">
    <div>
      <Link className="meeting-back-link" href="/tasks"><BackIcon />Tasks로 돌아가기</Link>
      <header className="page-header meeting-detail-header">
        <div><p className="eyebrow">회의 상세</p><h1>{meeting.title}</h1><p className="muted">{new Date(meeting.created_at).toLocaleString("ko-KR")} 분석 · 연결된 업무 {tasks.length}개</p></div>
        <button className="button button-secondary meeting-delete-button" type="button" onClick={() => void deleteMeeting()} disabled={isDeleting}>{isDeleting ? "삭제 중…" : "회의 삭제"}</button>
      </header>
    </div>

    <section className="meeting-detail-card"><h2>회의 요약</h2><p>{meeting.summary || "요약이 없습니다."}</p></section>

    <section className="meeting-detail-card"><h2>주요 결정사항</h2>
      {decisions.length ? <ul className="meeting-decision-list">{decisions.map((decision) => <li key={decision.id}><DecisionIcon /><span>{decision.content}</span></li>)}</ul> : <p className="meeting-detail-empty">등록된 결정사항이 없습니다.</p>}
    </section>

    <section className="panel meeting-task-card">
      <header className="meeting-task-toolbar">
        <h2>연결된 업무 <span>{tasks.length}</span></h2>
        <div className="meeting-task-toolbar-actions">{draft && <span className="meeting-task-hint">입력 중인 업무를 먼저 저장하거나 취소해 주세요.</span>}
          <button className="button button-secondary" type="button" onClick={startAddingTask} disabled={Boolean(draft || editingId)}><PlusIcon /> 업무 추가</button>
        </div>
      </header>
      <div className="table-scroll">
        <table className="data-table meeting-detail-table">
          <thead><tr><th>업무명</th><th>담당자</th><th className="center">마감일</th><th className="center">상태</th><th className="center">편집</th></tr></thead>
          <tbody>
            {draft && <tr className="meeting-add-row">
              <td><input className={`task-list-input${taskError ? " has-error" : ""}`} aria-label="업무명" placeholder="업무명" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />{taskError && <span className="field-error meeting-add-error">{taskError}</span>}</td>
              <td><input className="task-list-input" aria-label="담당자" placeholder="미지정" value={draft.assignee} onChange={(event) => setDraft({ ...draft, assignee: event.target.value })} /></td>
              <td className="center"><DueDatePicker className="task-date-control" value={draft.dueDate} invalid={Boolean(taskError && draft.dueDate)} onChange={(value) => setDraft({ ...draft, dueDate: value })} /></td>
              <td className="center"><div className="task-select-wrap"><select className="task-list-input" aria-label="상태" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as TaskStatus })}><option value="대기">대기</option><option value="진행 중">진행 중</option><option value="완료">완료</option></select><SelectChevron /></div></td>
              <td className="center"><div className="task-edit-actions"><button className="button button-primary task-row-save" type="button" disabled={isAdding} onClick={() => void saveTask()}>{isAdding ? "저장 중…" : "저장"}</button><button className="button button-secondary task-row-cancel" type="button" disabled={isAdding} onClick={() => { setDraft(null); setTaskError(""); }}>취소</button></div></td>
            </tr>}
            {tasks.map((task) => editingId === task.id && editDraft ? <tr key={task.id} className="meeting-add-row">
              <td><input className={`task-list-input${taskError ? " has-error" : ""}`} aria-label="업무명" value={editDraft.title} onChange={(event) => setEditDraft({ ...editDraft, title: event.target.value })} />{taskError && <span className="field-error meeting-add-error" role="alert">{taskError}</span>}</td>
              <td><input className="task-list-input" aria-label="담당자" placeholder="미지정" value={editDraft.assignee} onChange={(event) => setEditDraft({ ...editDraft, assignee: event.target.value })} /></td>
              <td className="center"><DueDatePicker className="task-date-control" value={editDraft.dueDate} invalid={Boolean(taskError && editDraft.dueDate)} onChange={(value) => setEditDraft({ ...editDraft, dueDate: value })} /></td>
              <td className="center"><div className="task-select-wrap"><select className="task-list-input" aria-label="상태" value={editDraft.status} onChange={(event) => setEditDraft({ ...editDraft, status: event.target.value as TaskStatus })}><option value="대기">대기</option><option value="진행 중">진행 중</option><option value="완료">완료</option></select><SelectChevron /></div></td>
              <td className="center"><div className="task-edit-actions"><button className="button button-primary task-row-save" type="button" disabled={isSavingEdit} onClick={() => void saveTaskEdit()}>{isSavingEdit ? "저장 중…" : "저장"}</button><button className="button button-secondary task-row-cancel" type="button" disabled={isSavingEdit} onClick={() => { setEditingId(null); setEditDraft(null); setTaskError(""); }}>취소</button></div></td>
            </tr> : <tr key={task.id} className={`${task.status === "완료" ? "task-done-row" : ""}${savedTaskId === task.id ? " task-saved-row" : ""}`}>
              <td className="task-name-cell">{task.title}</td><td>{task.assignee || <span className="muted">미지정</span>}</td>
              <td className="center">{task.due_date ? task.due_date.slice(2) : <span className="muted">미지정</span>}</td>
              <td className="center"><span className={`task-status status-${task.status === "완료" ? "done" : task.status === "진행 중" ? "progress" : "waiting"}`}>{task.status}</span></td><td className="center"><button className="task-edit-icon" type="button" aria-label={`업무 편집: ${task.title}`} title="업무 편집" onClick={() => startEditingTask(task)} disabled={Boolean(draft || editingId)}><EditIcon /></button></td>
            </tr>)}
            {!draft && tasks.length === 0 && <tr><td className="meeting-no-tasks" colSpan={5}>연결된 업무가 없습니다.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>

    <section className="meeting-detail-card meeting-source-card"><h2>원본 입력</h2><span className="meeting-source-label">회의 메모</span><pre>{meeting.source_content || "저장된 원문이 없습니다."}</pre></section>
  </div>;
}

function localIsoDate(date: Date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function BackIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>; }
function PlusIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>; }
function DecisionIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>; }
function SelectChevron() { return <svg className="task-select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>; }
function EditIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>; }
