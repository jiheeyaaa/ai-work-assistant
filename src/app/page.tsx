'use client';

import Link from "next/link";
import type { ReactNode } from "react";
import { useTaskData, formatTaskDate } from "@/components/use-task-data";

export default function DashboardPage() {
  const { tasks, loading, error } = useTaskData();
  const inProgressCount = tasks.filter((task) => task.status === "진행 중").length;
  const completedCount = tasks.filter((task) => task.status === "완료").length;
  const recentTasks = tasks.slice(0, 7);

  return (
    <div className="page-stack dashboard-page">
      <header className="page-header">
        <div><h1>Dashboard</h1><p className="muted">업무 현황을 한눈에 확인하세요.</p></div>
        {tasks.length > 0 && <Link className="button button-primary" href="/meetings/new"><span aria-hidden="true">＋</span> 새 회의 분석</Link>}
      </header>

      <section className="stats-grid dashboard-stats" aria-label="업무 요약">
        <DashboardStatCard href={!loading && tasks.length > 0 ? "/tasks" : null} label="전체 업무" value={loading ? "—" : tasks.length} icon={<ClipboardIcon />} color="slate" />
        <DashboardStatCard href={!loading && inProgressCount > 0 ? "/tasks?status=in-progress" : null} label="진행 중" value={loading ? "—" : inProgressCount} icon={<HourglassIcon />} color="blue" />
        <DashboardStatCard href={!loading && completedCount > 0 ? "/tasks?status=completed" : null} label="완료된 업무" value={loading ? "—" : completedCount} icon={<CompleteIcon />} color="green" />
      </section>

      <section className="dashboard-recent">
        <h2>최근 생성된 업무</h2>
        {error ? <div className="dashboard-empty-card"><p role="alert">{error}</p></div>
          : loading ? <div className="dashboard-empty-card"><p className="muted">저장된 업무를 불러오고 있습니다.</p></div>
          : tasks.length === 0 ? <div className="dashboard-empty-card">
            <span className="dashboard-empty-icon"><TaskListIcon /></span>
            <h3>아직 등록된 업무가 없습니다.</h3>
            <p>첫 회의 내용을 분석하고 실행할 업무를 만들어 보세요.</p>
            <Link className="button button-primary" href="/meetings/new">새 회의 분석하기</Link>
          </div> : <div className="panel table-scroll">
            <table className="data-table task-list-table">
              <thead><tr><th>업무명</th><th>관련 회의</th><th>담당자</th><th>마감일</th><th>상태</th></tr></thead>
              <tbody>{recentTasks.map((task) => <tr key={task.id}>
                <td>{task.title}</td>
                <td className="task-meeting-cell"><Link className="meeting-link-look" href={`/meetings/${task.meeting_id}`} title={`${task.meetingTitle} 상세 보기`}><span className="meeting-link-text">{task.meetingTitle}</span><OpenMeetingIcon /></Link></td>
                <td>{task.assignee || <span className="muted">미지정</span>}</td>
                <td>{formatTaskDate(task.due_date)}</td><td><span className={`task-status status-${task.status === "완료" ? "done" : task.status === "진행 중" ? "progress" : "waiting"}`}>{task.status}</span></td>
              </tr>)}</tbody>
            </table>
          </div>}
      </section>
    </div>
  );
}

function DashboardStatCard({ href, label, value, icon, color }: { href: string | null; label: string; value: string | number; icon: ReactNode; color: "slate" | "blue" | "green" }) {
  const content = <><span className={`stat-icon ${color}`}>{icon}</span><div><strong>{value}</strong><p>{label}</p></div></>;
  return href
    ? <Link className="stat-card dashboard-stat-link" href={href} aria-label={`${label} ${value}개 보기`}>{content}</Link>
    : <article className="stat-card">{content}</article>;
}

function TaskListIcon() {
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>;
}

function ClipboardIcon() {
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4h6a2 2 0 0 1 2 2v1h2v14H5V7h2V6a2 2 0 0 1 2-2Z" /><path d="M9 4a2 2 0 0 0-2 2v1h10V6a2 2 0 0 0-2-2M9 11h.01M12 11h4M9 15h.01M12 15h4" /></svg>;
}

function HourglassIcon() {
  return <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h10M7 21h10M8 3v3a4 4 0 0 0 1.5 3.1L12 11l2.5-1.9A4 4 0 0 0 16 6V3M8 21v-3a4 4 0 0 1 1.5-3.1L12 13l2.5 1.9A4 4 0 0 1 16 18v3" /></svg>;
}

function CompleteIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></svg>;
}

function OpenMeetingIcon() {
  return <svg className="meeting-link-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" /></svg>;
}
