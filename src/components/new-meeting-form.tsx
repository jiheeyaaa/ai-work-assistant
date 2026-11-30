'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { getSupabaseClient } from "@/lib/supabase/client";

type SelectedFile = { file: File; content: string };
type ReviewTask = {
  id: string;
  title: string;
  assignee: string | null;
  due_date: string | null;
  dueDateInput: string;
};
type AnalysisResult = {
  summary: string;
  decisions: { content: string }[];
  tasks: ReviewTask[];
};
type TaskErrors = { title?: string; dueDate?: string };
const MAX_SOURCE_LENGTH = 30_000;
const MAX_FILE_SIZE_BYTES = 1_048_576;

export function NewMeetingForm() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const analysisHelpRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState("");
  const [memo, setMemo] = useState("");
  const [selectedFile, setSelectedFile] = useState<SelectedFile | null>(null);
  const [fileError, setFileError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [editingTaskIndex, setEditingTaskIndex] = useState<number | null>(null);
  const [editingOriginalTask, setEditingOriginalTask] = useState<ReviewTask | null>(null);
  const [reviewError, setReviewError] = useState("");
  const [taskErrors, setTaskErrors] = useState<Record<number, TaskErrors>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedTaskId, setSavedTaskId] = useState<string | null>(null);
  const [showSaveSuccess, setShowSaveSuccess] = useState(false);
  const [isAnalysisHelpOpen, setIsAnalysisHelpOpen] = useState(false);

  useEffect(() => {
    if (!isAnalysisHelpOpen) return;
    function closeOnOutsideClick(event: PointerEvent) {
      if (!analysisHelpRef.current?.contains(event.target as Node)) setIsAnalysisHelpOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setIsAnalysisHelpOpen(false);
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isAnalysisHelpOpen]);

  const titleError = title.length > 50
    ? "회의 제목은 50자 이내로 입력해 주세요."
    : submitted && !title.trim()
      ? "회의 제목을 입력해 주세요."
      : "";
  const sourceLength = memo.trim().length + (selectedFile?.content.trim().length ?? 0);
  const contentError = sourceLength > MAX_SOURCE_LENGTH
    ? "회의 메모와 파일 내용은 합쳐서 30,000자 이하로 입력해 주세요."
    : submitted && !memo.trim() && !selectedFile
      ? "회의 메모를 입력하거나 TXT 파일을 첨부해 주세요."
      : "";
  const canAnalyze = Boolean(title.trim())
    && title.length <= 50
    && Boolean(memo.trim() || selectedFile)
    && sourceLength <= MAX_SOURCE_LENGTH
    && !fileError;

  async function acceptFile(file?: File) {
    if (!file || isAnalyzing) return;
    if (selectedFile) {
      setFileError("첨부된 파일을 먼저 삭제해 주세요.");
      return;
    }
    if (!file.name.toLowerCase().endsWith(".txt")) {
      setFileError("TXT 파일만 첨부할 수 있습니다.");
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError("TXT 파일은 1MB 이하만 첨부할 수 있습니다.");
      return;
    }
    setFileError("");
    setStatusMessage("");
    try {
      setSelectedFile({ file, content: await file.text() });
    } catch {
      setFileError("파일 내용을 읽을 수 없습니다. 다른 TXT 파일을 선택해 주세요.");
    }
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    void acceptFile(event.target.files?.[0]);
    event.target.value = "";
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (isAnalyzing) return;
    if (event.dataTransfer.files.length > 1) {
      setFileError("TXT 파일은 최대 1개만 첨부할 수 있습니다.");
      return;
    }
    void acceptFile(event.dataTransfer.files?.[0]);
  }

  async function runAnalysis() {
    if (isAnalyzing) return;
    setSubmitted(true);
    setStatusMessage("");
    if (!title.trim() || title.length > 50 || (!memo.trim() && !selectedFile) || fileError) return;
    const meetingMemo = memo.trim();
    const fileContent = selectedFile?.content.trim() ?? "";
    setIsAnalyzing(true);
    setStatusMessage("회의 내용을 분석하고 있습니다. 잠시만 기다려 주세요.");
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase 설정을 확인해 주세요.");
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("로그인이 필요합니다. 다시 로그인해 주세요.");
      const response = await fetch("/api/meetings/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ title: title.trim(), memo: meetingMemo, fileContent }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "회의 분석에 실패했습니다.");
      const result = payload as Omit<AnalysisResult, "tasks"> & {
        tasks: Omit<ReviewTask, "dueDateInput" | "id">[];
      };
      setAnalysisResult({
        ...result,
        tasks: result.tasks.map((task) => ({ ...task, id: crypto.randomUUID(), dueDateInput: formatShortDate(task.due_date) })),
      });
      setStatusMessage("");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "회의 분석에 실패했습니다. 다시 시도해 주세요.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runAnalysis();
  }

  function cancelAnalysis() {
    if (!window.confirm("분석 결과와 입력한 회의 제목, 메모, 첨부 파일을 모두 지울까요?")) return;
    setAnalysisResult(null);
    setTitle("");
    setMemo("");
    setSelectedFile(null);
    setFileError("");
    setSubmitted(false);
    setStatusMessage("");
    setTaskErrors({});
    setEditingTaskIndex(null);
    setEditingOriginalTask(null);
    setReviewError("");
    setSaved(false);
  }

  function removeFile() {
    setSelectedFile(null);
    setFileError("");
    setStatusMessage("");
  }

  function updateTask(index: number, update: Partial<ReviewTask>) {
    setAnalysisResult((current) => current ? {
      ...current,
      tasks: current.tasks.map((task, taskIndex) => taskIndex === index ? { ...task, ...update } : task),
    } : current);
    setTaskErrors((current) => {
      const errors = { ...current[index] };
      if ("title" in update && update.title !== undefined) {
        if (update.title.length > 50) errors.title = "업무 제목은 50자 이내로 입력해 주세요.";
        else if (errors.title) errors.title = update.title.trim() ? undefined : "업무 제목을 입력해 주세요.";
        if (!errors.title) delete errors.title;
      }
      if ("dueDateInput" in update && !getDueDateError(update.dueDateInput ?? "")) delete errors.dueDate;
      const next = { ...current };
      if (Object.keys(errors).length) next[index] = errors;
      else delete next[index];
      return next;
    });
    setReviewError("");
  }

  function addTask() {
    if (!analysisResult || editingTaskIndex !== null) return;
    const tasks = [...analysisResult.tasks, { id: crypto.randomUUID(), title: "", assignee: null, due_date: null, dueDateInput: "" }];
    setAnalysisResult({ ...analysisResult, tasks });
    setEditingTaskIndex(tasks.length - 1);
    setEditingOriginalTask(null);
    setReviewError("");
  }

  function saveTaskEdit(index: number) {
    const task = analysisResult?.tasks[index];
    if (!task) return;
    const dueDate = task.dueDateInput.trim() ? parseShortDate(task.dueDateInput) : null;
    const errors: TaskErrors = {};
    if (!task.title.trim()) errors.title = "업무 제목을 입력해 주세요.";
    else if (task.title.length > 50) errors.title = "업무 제목은 50자 이내로 입력해 주세요.";
    const dueDateError = getDueDateError(task.dueDateInput);
    if (dueDateError) errors.dueDate = dueDateError;
    if (Object.keys(errors).length) {
      setTaskErrors((current) => ({ ...current, [index]: errors }));
      setReviewError(`업무 ${index + 1}의 입력을 확인해 주세요.`);
      return;
    }
    updateTask(index, { title: task.title.trim(), assignee: task.assignee?.trim() || null, due_date: dueDate });
    setEditingTaskIndex(null);
    setEditingOriginalTask(null);
    setTaskErrors((current) => { const next = { ...current }; delete next[index]; return next; });
    setSavedTaskId(task.id);
    window.setTimeout(() => setSavedTaskId((current) => current === task.id ? null : current), 1600);
  }

  function cancelTaskEdit(index: number) {
    if (!analysisResult) return;
    if (!editingOriginalTask) {
      setAnalysisResult({ ...analysisResult, tasks: analysisResult.tasks.filter((_, taskIndex) => taskIndex !== index) });
    } else {
      setAnalysisResult({ ...analysisResult, tasks: analysisResult.tasks.map((item, taskIndex) => taskIndex === index ? editingOriginalTask : item) });
    }
    setEditingTaskIndex(null);
    setEditingOriginalTask(null);
    setTaskErrors((current) => { const next = { ...current }; delete next[index]; return next; });
    setReviewError("");
  }

  async function saveAnalysis() {
    if (!analysisResult || isSaving || saved) return;
    setReviewError("");
    const errorsByIndex: Record<number, TaskErrors> = {};
    analysisResult.tasks.forEach((task, index) => {
      const errors: TaskErrors = {};
      if (!task.title.trim()) errors.title = "업무 제목을 입력해 주세요.";
      else if (task.title.length > 50) errors.title = "업무 제목은 50자 이내로 입력해 주세요.";
      const dueDateError = getDueDateError(task.dueDateInput);
      if (dueDateError) errors.dueDate = dueDateError;
      if (Object.keys(errors).length) errorsByIndex[index] = errors;
    });
    const firstInvalidIndex = Object.keys(errorsByIndex)[0];
    const invalidIndex = firstInvalidIndex === undefined ? -1 : Number(firstInvalidIndex);
    if (invalidIndex !== -1) {
      setTaskErrors(errorsByIndex);
      setEditingTaskIndex(invalidIndex);
      const invalidTask = analysisResult.tasks[invalidIndex];
      setReviewError(!invalidTask.title.trim()
        ? `업무 ${invalidIndex + 1}의 제목을 입력해 주세요.`
        : invalidTask.title.length > 50
          ? `업무 ${invalidIndex + 1}의 제목은 50자 이내로 입력해 주세요.`
          : (errorsByIndex[invalidIndex]?.dueDate ?? "마감일을 확인해 주세요."));
      return;
    }

    setIsSaving(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) throw new Error("Supabase 연결 설정을 확인해 주세요.");
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("로그인이 만료되었습니다. 다시 로그인해 주세요.");

      const { data: meetingId, error } = await supabase.rpc("save_meeting_analysis", {
        p_title: title.trim(),
        p_summary: analysisResult.summary.trim(),
        p_source_content: [memo.trim(), selectedFile?.content.trim()].filter(Boolean).join("\n\n"),
        p_decisions: analysisResult.decisions,
        p_tasks: analysisResult.tasks.map((task) => ({
          title: task.title.trim(),
          assignee: task.assignee?.trim() || null,
          due_date: task.dueDateInput.trim() ? parseShortDate(task.dueDateInput) : null,
        })),
      });
      if (error) throw error;
      if (!meetingId) throw new Error("저장 결과를 확인할 수 없습니다.");
      setSaved(true);
      setShowSaveSuccess(true);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "알 수 없는 오류";
      setReviewError(`데이터베이스에 저장하지 못했습니다. ${detail}`);
    } finally {
      setIsSaving(false);
    }
  }

  function validateTaskTitle(index: number) {
    const task = analysisResult?.tasks[index];
    const error = !task?.title.trim()
      ? "업무 제목을 입력해 주세요."
      : task.title.length > 50
        ? "업무 제목은 50자 이내로 입력해 주세요."
        : undefined;
    setTaskFieldError(index, "title", error);
  }

  function validateTaskDueDate(index: number) {
    const task = analysisResult?.tasks[index];
    setTaskFieldError(index, "dueDate", getDueDateError(task?.dueDateInput ?? ""));
  }

  function setTaskFieldError(index: number, field: keyof TaskErrors, message?: string) {
    setTaskErrors((current) => {
      const errors = { ...current[index] };
      if (message) errors[field] = message;
      else delete errors[field];
      const next = { ...current };
      if (Object.keys(errors).length) next[index] = errors;
      else delete next[index];
      return next;
    });
  }

  if (analysisResult) {
    return (
      <>
      <div className="analysis-review" aria-busy={isAnalyzing} inert={isAnalyzing}>
        <header className="analysis-result-header">
          <p className="eyebrow">AI 분석 결과</p>
          <h1>{title.trim()}</h1>
          <p className="muted">AI가 추출한 내용을 확인하고 필요하면 수정한 뒤 업무로 저장하세요.</p>
        </header>

        {!saved && <section className="analysis-exit-panel" aria-label="분석 결과 처리">
          <div className="analysis-exit-copy">
            <strong>결과를 사용하지 않으시나요?</strong>
            <span>분석을 취소하면 입력한 회의 내용도 함께 지워집니다.</span>
          </div>
          <button className="analysis-cancel-button" type="button" onClick={cancelAnalysis} disabled={isAnalyzing}>분석 취소</button>
        </section>}

        <section className="analysis-result-card">
          <h2>회의 요약</h2>
          <p className="analysis-summary">{analysisResult.summary || "요약된 내용이 없습니다."}</p>
        </section>

        <section className="analysis-result-card">
          <h2>주요 결정사항</h2>
          {analysisResult.decisions.length ? <ul className="decision-list">
            {analysisResult.decisions.map((decision, index) => <li key={index}>
              <DecisionCheckIcon />
              <span>{decision.content}</span>
            </li>)}
          </ul> : <p className="analysis-empty">추출된 결정사항이 없습니다.</p>}
        </section>

        {(memo.trim() || selectedFile) && <section className="analysis-source-card" aria-labelledby="analysis-source-heading">
          <div className="analysis-source-heading">
            <div><h2 id="analysis-source-heading">분석에 사용한 원문</h2><p>원문을 펼쳐서 추출된 업무와 비교해 보세요.</p></div>
          </div>
          {memo.trim() && <details className="analysis-source-detail">
            <summary><span>회의 메모</span><span className="analysis-source-count">{memo.trim().length.toLocaleString("ko-KR")}자</span></summary>
            <pre>{memo.trim()}</pre>
          </details>}
          {selectedFile && <details className="analysis-source-detail">
            <summary><span className="analysis-source-file-name">첨부 파일 · {selectedFile.file.name}</span><span className="analysis-source-count">{selectedFile.content.trim().length.toLocaleString("ko-KR")}자</span></summary>
            <pre>{selectedFile.content.trim() || "파일 내용이 비어 있습니다."}</pre>
          </details>}
        </section>}

        <section className="analysis-result-card analysis-task-card">
          <header className="analysis-task-heading">
            <div className="analysis-task-title"><h2>저장할 업무 <span>{analysisResult.tasks.length}</span></h2><span className={`status-badge ${saved ? "status-saved" : "status-waiting"}`}>{saved ? "저장 완료" : "저장 전"}</span></div>
            <button className="button button-secondary" type="button" onClick={addTask} disabled={saved || editingTaskIndex !== null}><PlusIcon /> 업무 추가</button>
          </header>
          <div className="analysis-note">
            <InfoIcon />
            <span>{saved ? "회의, 결정사항, 업무가 데이터베이스에 저장되었습니다." : "아직 저장되지 않은 업무입니다. 내용을 확인하고 수정한 뒤 저장해 주세요."}</span>
          </div>
          <p className="analysis-caption">원문에서 확인되지 않은 담당자와 마감일은 ‘미지정’으로 표시됩니다. 상대적 날짜는 자동으로 계산하지 않습니다.</p>
          <div className="analysis-table-scroll">
            <table className="data-table analysis-task-table">
              <thead><tr><th>업무 제목</th><th>담당자</th><th>마감일</th><th aria-label="업무 편집"></th></tr></thead>
              <tbody>{analysisResult.tasks.map((task, index) => {
                const editing = editingTaskIndex === index;
                return <tr className={`${editing ? "task-editing-row" : ""}${savedTaskId === task.id ? " task-saved-row" : ""}`} key={task.id}>
                  <td>{editing ? <div className="task-edit-field">
                    <input className={`meeting-input table-input${taskErrors[index]?.title ? " has-error" : ""}`} aria-label="업무 제목" aria-invalid={Boolean(taskErrors[index]?.title)} aria-describedby={`task-title-error-${index} task-title-count-${index}`} placeholder="업무 제목" value={task.title} onChange={(event) => updateTask(index, { title: event.target.value })} onBlur={() => validateTaskTitle(index)} />
                    <span id={`task-title-count-${index}`} className={`character-count task-character-count${task.title.length > 50 ? " count-error" : ""}`}>{task.title.length}/50</span>
                    {taskErrors[index]?.title && <span id={`task-title-error-${index}`} className="field-error">{taskErrors[index].title}</span>}
                  </div> : <span>{task.title}</span>}</td>
                  <td>{editing ? <input className="meeting-input table-input" aria-label="담당자" placeholder="미지정" value={task.assignee ?? ""} onChange={(event) => updateTask(index, { assignee: event.target.value || null })} /> : task.assignee || <span className="muted">미지정</span>}</td>
                  <td>{editing ? <div className="task-edit-field">
                    <DueDatePicker value={task.dueDateInput} invalid={Boolean(taskErrors[index]?.dueDate)} onChange={(value) => updateTask(index, { dueDateInput: value })} onBlur={() => validateTaskDueDate(index)} />
                    {taskErrors[index]?.dueDate && <span className="field-error">{taskErrors[index].dueDate}</span>}
                  </div> : task.due_date ? <span className="deadline-date">{formatShortDate(task.due_date)}</span> : <span className="muted">미지정</span>}</td>
                  <td className="analysis-row-actions">{editing ? <>
                    <button className="button button-primary row-save-button" type="button" onClick={() => saveTaskEdit(index)}>저장</button>
                    <button className="button button-secondary row-cancel-button" type="button" onClick={() => cancelTaskEdit(index)}>취소</button>
                  </> : <>
                    <button className="button button-secondary icon-button" type="button" aria-label={`업무 ${index + 1} 수정`} onClick={() => { setEditingOriginalTask(task); setEditingTaskIndex(index); setReviewError(""); }} disabled={saved || editingTaskIndex !== null}><EditIcon /></button>
                    <button className="button button-secondary icon-button" type="button" aria-label={`업무 ${index + 1} 삭제`} onClick={() => { setAnalysisResult({ ...analysisResult, tasks: analysisResult.tasks.filter((_, taskIndex) => taskIndex !== index) }); setReviewError(""); }} disabled={saved || editingTaskIndex !== null}><DeleteIcon /></button>
                  </>}</td>
                </tr>;
              })}</tbody>
            </table>
            {!analysisResult.tasks.length && <p className="analysis-empty analysis-task-empty">저장할 업무가 없습니다. 회의와 결정사항은 그대로 저장할 수 있습니다.</p>}
          </div>
        </section>

        {reviewError && <p className="field-error analysis-save-error" role="alert">{reviewError}</p>}
        <div className="analysis-save-row">
          <span className="analysis-caption">{saved ? "회의 분석 결과가 데이터베이스에 저장되었습니다." : `저장하면 업무 ${analysisResult.tasks.length}개가 Tasks에 등록됩니다.`}</span>
          <button className="button button-primary analysis-save-button" type="button" onClick={() => void saveAnalysis()} disabled={isSaving || saved}>
            {saved ? "저장 완료" : isSaving ? "저장 중…" : `업무 저장 (${analysisResult.tasks.length})`}
          </button>
        </div>
      </div>
      {isAnalyzing && <div className="analysis-loading-mask" role="alertdialog" aria-modal="true" aria-label="AI 회의 분석 중">
        <div className="analysis-loading-card"><span className="analysis-spinner" aria-hidden="true" /><strong>AI 회의 분석 중</strong><p>회의 내용을 다시 분석하고 있습니다.<br />잠시만 기다려 주세요.</p></div>
      </div>}
      {showSaveSuccess && <div className="save-success-overlay" role="alertdialog" aria-modal="true" aria-labelledby="save-success-title" aria-describedby="save-success-description">
        <div className="save-success-dialog">
          <span className="save-success-icon"><DecisionCheckIcon /></span>
          <h2 id="save-success-title">저장이 완료되었습니다</h2>
          <p id="save-success-description">저장된 업무 목록으로 이동합니다.</p>
          <button className="button button-primary" type="button" autoFocus onClick={() => router.push("/tasks")}>확인</button>
        </div>
      </div>}
      </>
    );
  }

  return (
    <>
    <header className="page-header">
      <div>
        <div className="new-meeting-title-row">
          <h1>New Meeting</h1>
          <div className={`analysis-help${isAnalysisHelpOpen ? " is-open" : ""}`} ref={analysisHelpRef}>
            <button className="analysis-help-trigger" type="button" aria-label="AI 회의 분석 안내" aria-expanded={isAnalysisHelpOpen} aria-describedby="analysis-help-tooltip" onClick={() => setIsAnalysisHelpOpen((open) => !open)}>
              <InfoIcon />
            </button>
            <span className="analysis-help-tooltip" id="analysis-help-tooltip" role="tooltip">회의 제목과 함께 메모를 입력하거나 TXT 파일을 첨부하면 분석할 수 있습니다.</span>
          </div>
        </div>
        <p className="muted">회의 메모나 기존 회의록을 활용해 실행할 업무를 추출하세요.</p>
      </div>
    </header>
    <form className="meeting-form" onSubmit={onSubmit} noValidate aria-busy={isAnalyzing} inert={isAnalyzing}>
      <div className="meeting-field">
        <label htmlFor="meeting-title">회의 제목 <span className="required">*</span></label>
        <input
          id="meeting-title"
          className={`meeting-input${titleError ? " has-error" : ""}`}
          placeholder="예) 11월 서비스 개선 회의"
          value={title}
          onChange={(event) => { setTitle(event.target.value); setStatusMessage(""); }}
          aria-invalid={Boolean(titleError)}
          aria-describedby="meeting-title-error meeting-title-count"
        />
        <div className="meeting-field-meta">
          <p id="meeting-title-error" className="field-error" role={titleError ? "alert" : undefined}>{titleError}</p>
          <span id="meeting-title-count" className={`character-count${title.length > 50 ? " count-error" : ""}`}>{title.length}/50</span>
        </div>
      </div>

      <div className="meeting-field">
        <label htmlFor="meeting-memo">회의 메모</label>
        <textarea
          id="meeting-memo"
          className={`meeting-input meeting-textarea${contentError ? " has-error" : ""}`}
          placeholder="완성된 회의록이 아닌 키워드만 입력해도 분석 가능합니다."
          value={memo}
          onChange={(event) => { setMemo(event.target.value); setStatusMessage(""); }}
          aria-invalid={Boolean(contentError)}
          aria-describedby="meeting-content-error meeting-source-count"
        />
        <div className="meeting-field-meta">
          <p id="meeting-content-error" className="field-error" role={contentError ? "alert" : undefined}>{contentError}</p>
          <span id="meeting-source-count" className={`character-count${sourceLength > MAX_SOURCE_LENGTH ? " count-error" : ""}`}>
            {sourceLength.toLocaleString("ko-KR")}/{MAX_SOURCE_LENGTH.toLocaleString("ko-KR")}자
          </span>
        </div>
      </div>

      <div className="meeting-field">
        <span className="meeting-label">회의록 파일 첨부</span>
        <input ref={fileInput} className="visually-hidden" type="file" accept=".txt,text/plain" onChange={onFileChange} aria-label="TXT 회의록 파일 선택" disabled={isAnalyzing} />
        {selectedFile ? (
          <div className="attached-file">
            <span className="file-symbol" aria-hidden="true">TXT</span>
            <div className="file-copy"><strong>{selectedFile.file.name}</strong><span>{formatFileSize(selectedFile.file.size)}</span></div>
            <button className="button button-secondary file-remove" type="button" onClick={removeFile} disabled={isAnalyzing}>첨부 파일 삭제</button>
          </div>
        ) : (
          <div className="upload-dropzone" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>
            <p>파일을 여기로 끌어다 놓거나</p>
            <button className="button button-secondary" type="button" onClick={() => fileInput.current?.click()}>파일 선택</button>
            <p className="upload-hint">TXT 파일만 지원합니다 · 최대 1개 · 1MB 이하</p>
          </div>
        )}
        {selectedFile && <>
          <div className="file-preview-heading">파일 내용 미리보기</div>
          <pre className="file-preview">{selectedFile.content}</pre>
        </>}
        {fileError && <p className="field-error upload-error" role="alert">{fileError}</p>}
      </div>

      <div className="meeting-submit-row">
        <div className="submit-hint" aria-live="polite">{statusMessage}</div>
        <div className="analyze-actions">
          <button className="button button-primary analyze-button" type="submit" disabled={!canAnalyze || isAnalyzing}>{isAnalyzing ? "분석 중…" : "AI 회의 분석하기"}</button>
        </div>
      </div>
    </form>
    {isAnalyzing && <div className="analysis-loading-mask" role="alertdialog" aria-modal="true" aria-label="AI 회의 분석 중">
      <div className="analysis-loading-card"><span className="analysis-spinner" aria-hidden="true" /><strong>AI 회의 분석 중</strong><p>회의 내용을 분석하고 있습니다.<br />잠시만 기다려 주세요.</p></div>
    </div>}
    </>
  );
}

function formatFileSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)}KB` : `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function formatShortDate(value: string | null) {
  return value ? value.slice(2) : "";
}

function parseShortDate(value: string) {
  const match = /^(\d{2})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const isoDate = `20${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(`${isoDate}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === isoDate ? isoDate : null;
}

function fullLocalDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function getDueDateError(value: string) {
  if (!value.trim()) return undefined;
  const date = parseShortDate(value);
  if (!date) return "YY-MM-DD 형식으로 입력해 주세요. 예: 26-12-04";
  if (date < fullLocalDate(new Date())) return "오늘 이전 날짜는 마감일로 설정할 수 없습니다.";
  return undefined;
}

function formatDateObject(date: Date) {
  const year = String(date.getFullYear()).slice(-2);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateFromShortDate(value: string) {
  const iso = parseShortDate(value);
  if (!iso) return null;
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function DueDatePicker({ value, invalid, onChange, onBlur }: {
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const selected = dateFromShortDate(value);
    const initial = selected ?? new Date();
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const selectedDate = dateFromShortDate(value);

  function openCalendar() {
    const rect = inputRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 280;
    const estimatedHeight = 330;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    const below = rect.bottom + 8;
    const top = below + estimatedHeight <= window.innerHeight
      ? below
      : Math.max(12, rect.top - estimatedHeight - 8);
    setPosition({ top, left });
    const selected = dateFromShortDate(value);
    const initial = selected ?? new Date();
    setMonth(new Date(initial.getFullYear(), initial.getMonth(), 1));
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      const rect = inputRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = 280;
      const estimatedHeight = 330;
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
      const below = rect.bottom + 8;
      const top = below + estimatedHeight <= window.innerHeight
        ? below
        : Math.max(12, rect.top - estimatedHeight - 8);
      setPosition({ top, left });
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!calendarRef.current?.contains(target) && !inputRef.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    reposition();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open]);

  const days = Array.from({ length: 42 }, (_, index) => new Date(month.getFullYear(), month.getMonth(), 1 - month.getDay() + index));
  const today = new Date();
  const todayKey = formatDateObject(today);
  const todayIso = fullLocalDate(today);
  const selectedKey = selectedDate ? formatDateObject(selectedDate) : "";

  return <>
    <div className="date-picker-control">
      <input
        ref={inputRef}
        className={`meeting-input table-input date-picker-input${invalid ? " has-error" : ""}`}
        type="text"
        aria-label="마감일"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid}
        placeholder="YY-MM-DD"
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        onClick={openCalendar}
        onKeyDown={(event) => { if (event.key === "ArrowDown") { event.preventDefault(); openCalendar(); } }}
      />
      <button className="date-picker-trigger" type="button" aria-label="달력 열기" onClick={openCalendar}>
        <CalendarIcon />
      </button>
    </div>
    {open && position && typeof document !== "undefined" && createPortal(
      <div ref={calendarRef} className="date-picker-popover" role="dialog" aria-label="마감일 달력" style={{ top: position.top, left: position.left }}>
        <div className="date-picker-header">
          <button type="button" aria-label="이전 달" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}><ChevronIcon direction="left" /></button>
          <strong>{month.getFullYear()}년 {month.getMonth() + 1}월</strong>
          <button type="button" aria-label="다음 달" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}><ChevronIcon direction="right" /></button>
        </div>
        <div className="date-picker-grid date-picker-weekdays" aria-hidden="true">{"일월화수목금토".split("").map((day) => <span key={day}>{day}</span>)}</div>
        <div className="date-picker-grid date-picker-days">
          {days.map((day) => {
            const dayKey = formatDateObject(day);
            const dayIso = fullLocalDate(day);
            const inMonth = day.getMonth() === month.getMonth();
            const isSelected = dayKey === selectedKey;
            const isPast = dayIso < todayIso;
            return <button key={dayIso} type="button" className={`${inMonth ? "" : "out-month"}${isSelected ? " selected" : ""}${dayKey === todayKey ? " today" : ""}`} aria-label={`${day.getFullYear()}년 ${day.getMonth() + 1}월 ${day.getDate()}일`} aria-pressed={isSelected} disabled={isPast} onClick={() => { onChange(dayKey); setOpen(false); }}>
              {day.getDate()}
            </button>;
          })}
        </div>
        <div className="date-picker-footer">
          <button type="button" onClick={() => { onChange(""); setOpen(false); }}>마감일 지우기</button>
          <button type="button" onClick={() => { onChange(todayKey); setOpen(false); }}>오늘</button>
        </div>
      </div>,
      document.body,
    )}
  </>;
}

function DecisionCheckIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 6" /></svg>;
}

function PlusIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
}

function InfoIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></svg>;
}

function EditIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>;
}

function DeleteIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" /></svg>;
}

function CalendarIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>;
}

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={direction === "left" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} /></svg>;
}
