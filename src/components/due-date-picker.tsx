'use client';

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function parseShortDate(value: string) {
  const match = /^(\d{2})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const iso = `20${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(`${iso}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === iso ? iso : null;
}

export function dueDateValidationError(value: string) {
  if (!value.trim()) return "";
  const iso = parseShortDate(value);
  if (!iso) return "YY-MM-DD 형식으로 입력해 주세요. 예: 26-12-04";
  if (iso < localIsoDate(new Date())) return "오늘 이전 날짜는 마감일로 설정할 수 없습니다.";
  return "";
}

export function DueDatePicker({ value, onChange, invalid = false, onBlur, ariaLabel = "마감일", className = "" }: {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  onBlur?: () => void;
  ariaLabel?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const parsed = parseShortDate(value);
    const initial = parsed ? new Date(`${parsed}T00:00:00`) : new Date();
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  function openCalendar() {
    const rect = inputRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPosition(calendarPosition(rect));
    const parsed = parseShortDate(value);
    const initial = parsed ? new Date(`${parsed}T00:00:00`) : new Date();
    setMonth(new Date(initial.getFullYear(), initial.getMonth(), 1));
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      const rect = inputRef.current?.getBoundingClientRect();
      if (rect) setPosition(calendarPosition(rect));
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!calendarRef.current?.contains(target) && !inputRef.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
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
  const selectedIso = parseShortDate(value);
  const todayIso = localIsoDate(new Date());

  return <>
    <div className={`date-picker-control task-date-picker ${className}`}>
      <input
        ref={inputRef}
        className={`task-list-input task-date-input${invalid ? " has-error" : ""}`}
        type="text"
        aria-label={ariaLabel}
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
      <button className="date-picker-trigger" type="button" aria-label="달력 열기" onClick={openCalendar}><CalendarIcon /></button>
    </div>
    {open && position && typeof document !== "undefined" && createPortal(
      <div ref={calendarRef} className="date-picker-popover" role="dialog" aria-label="마감일 선택" style={{ top: position.top, left: position.left }}>
        <div className="date-picker-header">
          <button type="button" aria-label="이전 달" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}><ChevronIcon direction="left" /></button>
          <strong>{month.getFullYear()}년 {month.getMonth() + 1}월</strong>
          <button type="button" aria-label="다음 달" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}><ChevronIcon direction="right" /></button>
        </div>
        <div className="date-picker-grid date-picker-weekdays" aria-hidden="true">{"일월화수목금토".split("").map((day) => <span key={day}>{day}</span>)}</div>
        <div className="date-picker-grid date-picker-days">
          {days.map((day) => {
            const iso = localIsoDate(day);
            const selected = selectedIso === iso;
            const isPast = iso < todayIso;
            return <button key={iso} type="button" disabled={isPast} className={`${day.getMonth() !== month.getMonth() ? "out-month" : ""}${selected ? " selected" : ""}${iso === todayIso ? " today" : ""}`} aria-label={`${day.getFullYear()}년 ${day.getMonth() + 1}월 ${day.getDate()}일`} aria-pressed={selected} onClick={() => { onChange(formatShortDate(day)); setOpen(false); }}>
              {day.getDate()}
            </button>;
          })}
        </div>
        <div className="date-picker-footer"><button type="button" onClick={() => { onChange(""); setOpen(false); }}>마감일 삭제</button><button type="button" onClick={() => { onChange(formatShortDate(new Date())); setOpen(false); }}>오늘</button></div>
      </div>,
      document.body,
    )}
  </>;
}

function calendarPosition(rect: DOMRect) {
  const width = 280;
  const height = 330;
  return {
    left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)),
    top: rect.bottom + 8 + height <= window.innerHeight ? rect.bottom + 8 : Math.max(12, rect.top - height - 8),
  };
}
function localIsoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function formatShortDate(date: Date) {
  return `${String(date.getFullYear()).slice(-2)}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function CalendarIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>;
}
function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={direction === "left" ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"} /></svg>;
}
