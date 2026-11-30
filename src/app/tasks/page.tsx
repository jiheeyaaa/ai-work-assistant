'use client';

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTaskData, formatTaskDate, type TaskWithMeeting } from "@/components/use-task-data";
import { DueDatePicker, dueDateValidationError } from "@/components/due-date-picker";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { ISODate, TaskStatus } from "@/types/database";

type SortMode = "meeting" | "due_date" | "created_at";
const PAGE_SIZE = 10;

export default function TasksPage() {
  const searchParams = useSearchParams();
  const statusFilter = searchParams.get("status");
  const { tasks, loading, error, refresh } = useTaskData();
  const [sortMode, setSortMode] = useState<SortMode>("created_at");
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ title: string; assignee: string; dueDate: string; status: TaskStatus } | null>(null);
  const [editErrors, setEditErrors] = useState<{ title?: string; dueDate?: string }>({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [savedTaskId, setSavedTaskId] = useState<string | null>(null);
  const [showSavedToast, setShowSavedToast] = useState(false);
  const filteredTasks = useMemo(() => {
    if (statusFilter === "in-progress") return tasks.filter((task) => task.status === "진행 중");
    if (statusFilter === "completed") return tasks.filter((task) => task.status === "완료");
    return tasks;
  }, [tasks, statusFilter]);
  const sortedTasks = useMemo(() => sortTasks(filteredTasks, sortMode), [filteredTasks, sortMode]);
  const filterTitle = statusFilter === "in-progress" ? "진행 중 업무" : statusFilter === "completed" ? "완료된 업무" : "전체 업무";
  const pageCount = Math.max(1, Math.ceil(sortedTasks.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleTasks = sortedTasks.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const rangeStart = sortedTasks.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, sortedTasks.length);

  function changeSort(mode: SortMode) {
    setSortMode(mode);
    setPage(1);
  }

  function startEditing(task: TaskWithMeeting) {
    setEditingId(task.id);
    setDraft({ title: task.title, assignee: task.assignee ?? "", dueDate: formatTaskDate(task.due_date) === "미지정" ? "" : formatTaskDate(task.due_date), status: task.status });
    setEditErrors({});
  }

  async function saveEdit() {
    if (!editingId || !draft || savingEdit) return;
    const nextErrors: { title?: string; dueDate?: string } = {};
    if (!draft.title.trim()) nextErrors.title = "업무 제목을 입력해 주세요.";
    else if (draft.title.length > 50) nextErrors.title = "업무 제목은 50자 이내로 입력해 주세요.";
    const dueDateError = dueDateValidationError(draft.dueDate);
    if (dueDateError) nextErrors.dueDate = dueDateError;
    if (Object.keys(nextErrors).length) { setEditErrors(nextErrors); return; }
    const dueDate = draft.dueDate.trim() ? parseTaskDate(draft.dueDate) : null;
    const supabase = getSupabaseClient();
    if (!supabase) { setEditErrors({ title: "Supabase 연결 설정을 확인해 주세요." }); return; }
    setSavingEdit(true);
    setEditErrors({});
    const { error: updateError } = await supabase.from("tasks").update({
      title: draft.title.trim(),
      assignee: draft.assignee.trim() || null,
      due_date: dueDate as ISODate | null,
      status: draft.status,
    }).eq("id", editingId);
    setSavingEdit(false);
    if (updateError) { setEditErrors({ title: "업무를 저장하지 못했습니다. 다시 시도해 주세요." }); return; }
    setEditingId(null);
    setDraft(null);
    setSavedTaskId(editingId);
    setShowSavedToast(true);
    window.setTimeout(() => setSavedTaskId((current) => current === editingId ? null : current), 1600);
    window.setTimeout(() => setShowSavedToast(false), 2200);
    refresh();
  }

  return (
    <div className="page-stack">
      <header className="page-header">
        <div><h1>Tasks</h1><p className="muted">저장된 업무를 확인하고 관리하세요.</p></div>
        {tasks.length > 0 && <Link className="button button-primary" href="/meetings/new"><PlusIcon /> 새 회의 분석</Link>}
      </header>

      <section className="panel tasks-card">
        <div className="tasks-toolbar">
          <h2>{filterTitle}</h2>
          <div className="sort-control" role="group" aria-label="정렬 기준">
            <button type="button" aria-pressed={sortMode === "created_at"} className={sortMode === "created_at" ? "sort-active" : ""} onClick={() => changeSort("created_at")}>최신 생성순</button>
            <button type="button" aria-pressed={sortMode === "meeting"} className={sortMode === "meeting" ? "sort-active" : ""} onClick={() => changeSort("meeting")}>회의별</button>
            <button type="button" aria-pressed={sortMode === "due_date"} className={sortMode === "due_date" ? "sort-active" : ""} onClick={() => changeSort("due_date")}>마감일순</button>
          </div>
        </div>
        {error ? <div className="empty-state"><p role="alert">{error}</p></div>
          : loading ? <div className="empty-state"><p className="muted">저장된 업무를 불러오고 있습니다.</p></div>
          : filteredTasks.length === 0 ? <div className="empty-state"><h3>{statusFilter === "in-progress" ? "진행 중인 업무가 없습니다." : statusFilter === "completed" ? "완료된 업무가 없습니다." : "아직 등록된 업무가 없습니다."}</h3>{statusFilter ? <Link className="text-link" href="/tasks">전체 업무 보기 →</Link> : <><p>첫 회의 내용을 분석하고 실행할 업무를 만들어 보세요.</p><Link className="button button-primary" href="/meetings/new">새 회의 분석하기</Link></>}</div>
          : <>
            <div className="table-scroll">
              <table className="data-table tasks-table">
                <thead><tr><th>업무명</th><th>관련 회의</th><th>담당자</th><th className="center">마감일</th><th className="center">상태</th><th className="center">편집</th></tr></thead>
                <tbody>{visibleTasks.map((task) => <TaskRow key={task.id} task={task} editing={editingId === task.id} editDisabled={editingId !== null && editingId !== task.id} saved={savedTaskId === task.id} draft={editingId === task.id ? draft : null} editErrors={editingId === task.id ? editErrors : {}} saving={savingEdit} onEdit={() => startEditing(task)} onCancel={() => { setEditingId(null); setDraft(null); setEditErrors({}); }} onDraftChange={(key, value) => setDraft((current) => current ? key === "status" ? { ...current, status: value as TaskStatus } : { ...current, [key]: value } : current)} onSave={() => void saveEdit()} />)}</tbody>
              </table>
            </div>
            <footer className="tasks-footer">
              <span>전체 {sortedTasks.length}개 업무 중 {rangeStart}–{rangeEnd}</span>
              <nav className="pagination" aria-label="페이지 이동">
                <button className="button button-secondary pagination-arrow" type="button" aria-label="이전 페이지" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronIcon direction="left" /></button>
                {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => <button key={pageNumber} className={`button ${pageNumber === currentPage ? "button-primary" : "button-secondary"} pagination-number`} type="button" aria-label={`${pageNumber} 페이지`} aria-current={pageNumber === currentPage ? "page" : undefined} onClick={() => setPage(pageNumber)}>{pageNumber}</button>)}
                <button className="button button-secondary pagination-arrow" type="button" aria-label="다음 페이지" disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}><ChevronIcon direction="right" /></button>
              </nav>
            </footer>
          </>}
      </section>
      {showSavedToast && <div className="task-saved-toast" role="status"><CheckIcon /> 업무를 저장했습니다.</div>}
    </div>
  );
}

function TaskRow({ task, editing, editDisabled, saved, draft, editErrors, saving, onEdit, onCancel, onDraftChange, onSave }: {
  task: TaskWithMeeting;
  editing: boolean;
  editDisabled: boolean;
  saved: boolean;
  draft: { title: string; assignee: string; dueDate: string; status: TaskStatus } | null;
  editErrors: { title?: string; dueDate?: string };
  saving: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onDraftChange: (key: "title" | "assignee" | "dueDate" | "status", value: string) => void;
  onSave: () => void;
}) {
  const overdue = task.status !== "완료" && Boolean(task.due_date && task.due_date < localIsoDate(new Date()));
  return <tr className={`${task.status === "완료" ? "task-done-row" : ""}${editing ? " task-editing-row" : ""}${saved ? " task-saved-row" : ""}`}>
    <td className="task-name-cell">{editing && draft ? <><input className={`task-list-input${editErrors.title ? " has-error" : ""}`} aria-label="업무명" value={draft.title} onChange={(event) => onDraftChange("title", event.target.value)} />{editErrors.title && <span className="field-error">{editErrors.title}</span>}</> : task.title}</td>
    <td className="task-meeting-cell"><Link className="meeting-link-look" href={`/meetings/${task.meeting_id}`} title={`${task.meetingTitle} 상세 보기`}><span className="meeting-link-text">{task.meetingTitle}</span><OpenMeetingIcon /></Link></td>
    <td className="task-assignee-cell">{editing && draft ? <input className="task-list-input" aria-label="담당자" value={draft.assignee} onChange={(event) => onDraftChange("assignee", event.target.value)} /> : task.assignee || <span className="muted">미지정</span>}</td>
    <td className="center">{editing && draft ? <div><DueDatePicker className="task-date-control" value={draft.dueDate} invalid={Boolean(editErrors.dueDate)} onChange={(value) => onDraftChange("dueDate", value)} /><span className="field-error task-date-error">{editErrors.dueDate}</span></div> : task.due_date ? overdue ? <span className="overdue-date"><AlertIcon />{formatTaskDate(task.due_date)}</span> : formatTaskDate(task.due_date) : <span className="muted">미지정</span>}</td>
    <td className="center">{editing && draft ? <div className="task-select-wrap"><select className="task-list-input" aria-label="상태" value={draft.status} onChange={(event) => onDraftChange("status", event.target.value)}><option value="대기">대기</option><option value="진행 중">진행 중</option><option value="완료">완료</option></select><SelectChevron /></div> : <span className={`task-status status-${task.status === "완료" ? "done" : task.status === "진행 중" ? "progress" : "waiting"}`}>{task.status === "완료" && <CheckIcon />}{task.status}</span>}</td>
    <td className="center">{editing ? <div className="task-edit-actions"><button className="button button-primary task-row-save" type="button" onClick={onSave} disabled={saving}>{saving ? "저장 중" : "저장"}</button><button className="button button-secondary task-row-cancel" type="button" onClick={onCancel} disabled={saving}>취소</button></div> : <button className="task-edit-icon" type="button" aria-label={`업무 편집: ${task.title}`} title="업무 편집" onClick={onEdit} disabled={editDisabled}><EditIcon /></button>}</td>
  </tr>;
}

function sortTasks(tasks: TaskWithMeeting[], mode: SortMode) {
  return [...tasks].sort((a, b) => {
    if (mode === "meeting") {
      const meetingOrder = a.meetingTitle.localeCompare(b.meetingTitle, "ko");
      return meetingOrder || b.created_at.localeCompare(a.created_at);
    }
    if (mode === "due_date") {
      if (!a.due_date && !b.due_date) return b.created_at.localeCompare(a.created_at);
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      return a.due_date.localeCompare(b.due_date) || b.created_at.localeCompare(a.created_at);
    }
    return b.created_at.localeCompare(a.created_at);
  });
}

function localIsoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseTaskDate(value: string) {
  const match = /^(\d{2})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const isoDate = `20${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === isoDate ? isoDate : null;
}

function PlusIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
}
function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={direction === "left" ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"} /></svg>;
}
function EditIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>;
}
function OpenMeetingIcon() {
  return <svg className="meeting-link-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" /></svg>;
}
function SelectChevron() {
  return <svg className="task-select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;
}
function AlertIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 8v4M12 16h.01" /></svg>;
}
function CheckIcon() {
  return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>;
}
