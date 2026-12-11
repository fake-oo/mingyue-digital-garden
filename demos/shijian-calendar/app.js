"use strict";

const STORAGE_KEY = "shijian-calendar-notes-v1";
const MAX_NOTE_LENGTH = 2000;

const elements = {
  appShell: document.querySelector(".app-shell"),
  calendarGrid: document.querySelector("#calendarGrid"),
  yearLabel: document.querySelector("#yearLabel"),
  monthHeading: document.querySelector("#monthHeading"),
  previousMonth: document.querySelector("#previousMonth"),
  nextMonth: document.querySelector("#nextMonth"),
  todayButton: document.querySelector("#todayButton"),
  selectedYear: document.querySelector("#selectedYear"),
  selectedTitle: document.querySelector("#selectedTitle"),
  selectedWeekday: document.querySelector("#selectedWeekday"),
  todayBadge: document.querySelector("#todayBadge"),
  noteInput: document.querySelector("#noteInput"),
  characterCount: document.querySelector("#characterCount"),
  saveHint: document.querySelector("#saveHint"),
  clearButton: document.querySelector("#clearButton"),
  todayNumber: document.querySelector("#todayNumber"),
  todayMonth: document.querySelector("#todayMonth"),
  todayYear: document.querySelector("#todayYear"),
  todayWeekday: document.querySelector("#todayWeekday"),
  todayNote: document.querySelector("#todayNote"),
  todayAction: document.querySelector("#todayAction"),
  monthRecordCount: document.querySelector("#monthRecordCount"),
  recordList: document.querySelector("#recordList"),
  exportButton: document.querySelector("#exportButton"),
  importButton: document.querySelector("#importButton"),
  importInput: document.querySelector("#importInput"),
  mobileEditButton: document.querySelector("#mobileEditButton"),
  panelClose: document.querySelector("#panelClose"),
  panelScrim: document.querySelector("#panelScrim"),
  toast: document.querySelector("#toast"),
};

const now = new Date();
const today = startOfDay(now);
let viewDate = new Date(today.getFullYear(), today.getMonth(), 1);
let selectedDate = new Date(today);
let notes = loadNotes();
let saveTimer = null;
let toastTimer = null;

const monthFormatter = new Intl.DateTimeFormat("zh-CN", { month: "long" });
const weekdayFormatter = new Intl.DateTimeFormat("zh-CN", {
  weekday: "long",
});

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateFromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getNote(key) {
  return typeof notes[key] === "string" ? notes[key] : "";
}

function normalizeNotes(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, note]) =>
        /^\d{4}-\d{2}-\d{2}$/.test(key) &&
        typeof note === "string" &&
        note.trim(),
    ),
  );
}

function loadNotes() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return {};
    const parsed = JSON.parse(stored);
    return normalizeNotes(parsed.notes ?? parsed);
  } catch (error) {
    console.warn("无法读取本地日历数据", error);
    return {};
  }
}

function persistNotes() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        updatedAt: new Date().toISOString(),
        notes,
      }),
    );
    return true;
  } catch (error) {
    console.warn("无法保存日历数据", error);
    showToast("保存失败，请检查浏览器存储权限");
    return false;
  }
}

function getMonthPrefix(date = viewDate) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function previewText(text, length = 70) {
  const singleLine = text.replace(/\s+/g, " ").trim();
  return singleLine.length > length
    ? `${singleLine.slice(0, length)}…`
    : singleLine;
}

function createIcon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("icon");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#icon-${name}`);
  svg.append(use);
  return svg;
}

function getCalendarDates(year, month) {
  const firstDay = new Date(year, month, 1);
  const MondayBasedOffset = (firstDay.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - MondayBasedOffset);

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

function createDayCell(date) {
  const key = dateKey(date);
  const note = getNote(key);
  const isCurrentMonth =
    date.getFullYear() === viewDate.getFullYear() &&
    date.getMonth() === viewDate.getMonth();
  const isToday = isSameDay(date, today);
  const isSelected = isSameDay(date, selectedDate);

  const cell = document.createElement("button");
  cell.type = "button";
  cell.className = "day-cell";
  cell.dataset.date = key;
  cell.setAttribute("role", "gridcell");
  cell.setAttribute("aria-selected", String(isSelected));
  cell.setAttribute(
    "aria-label",
    `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日${isToday ? "，今天" : ""}${note ? `，已记录：${previewText(note, 25)}` : ""}`,
  );

  if (!isCurrentMonth) cell.classList.add("is-outside");
  if (isToday) cell.classList.add("is-today");
  if (isSelected) cell.classList.add("is-selected");
  if (note) cell.classList.add("has-note");

  const top = document.createElement("span");
  top.className = "day-top";

  const number = document.createElement("span");
  number.className = "day-number";
  number.textContent = String(date.getDate());
  top.append(number);

  if (isToday) {
    const todayText = document.createElement("span");
    todayText.className = "today-text";
    todayText.textContent = "今天";
    top.append(todayText);
  }

  const noteSlot = document.createElement("span");
  noteSlot.className = "day-note-slot";
  updateNoteSlot(noteSlot, note);

  cell.append(top, noteSlot);
  cell.addEventListener("click", () => selectDate(date));
  return cell;
}

function updateNoteSlot(slot, note) {
  slot.replaceChildren();
  if (!note.trim()) return;

  const preview = document.createElement("span");
  preview.className = "day-note";
  preview.textContent = previewText(note, 105);
  slot.append(preview);
}

function renderCalendar() {
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  elements.yearLabel.textContent = String(year);
  elements.monthHeading.textContent = monthFormatter.format(viewDate);

  const fragment = document.createDocumentFragment();
  getCalendarDates(year, month).forEach((date) => {
    fragment.append(createDayCell(date));
  });
  elements.calendarGrid.replaceChildren(fragment);
}

function renderEditor() {
  const key = dateKey(selectedDate);
  const note = getNote(key);
  const isToday = isSameDay(selectedDate, today);

  elements.selectedYear.textContent = `${selectedDate.getFullYear()}年`;
  elements.selectedTitle.textContent = `${selectedDate.getMonth() + 1}月${selectedDate.getDate()}日`;
  elements.selectedWeekday.textContent = weekdayFormatter.format(selectedDate);
  elements.todayBadge.classList.toggle("is-visible", isToday);
  elements.noteInput.value = note;
  elements.characterCount.textContent = `${note.length} / ${MAX_NOTE_LENGTH}`;
  elements.saveHint.classList.toggle("is-saved", Boolean(note));
  updateSaveHint(note ? "内容已保存在本机" : "点选日期即可记录", Boolean(note));
}

function renderTodayOverview() {
  const key = dateKey(today);
  const note = getNote(key);

  elements.todayNumber.textContent = String(today.getDate()).padStart(2, "0");
  elements.todayMonth.textContent = monthFormatter.format(today);
  elements.todayYear.textContent = String(today.getFullYear());
  elements.todayWeekday.textContent = weekdayFormatter.format(today);
  elements.todayNote.textContent = note
    ? previewText(note, 78)
    : "今天还没有内容";
  elements.todayAction.querySelector("span").textContent = note
    ? "查看今天"
    : "填写今天";
}

function renderRecords() {
  const prefix = getMonthPrefix();
  const monthDates = Object.keys(notes)
    .filter((key) => key.startsWith(prefix) && getNote(key).trim())
    .sort();

  elements.monthRecordCount.textContent = `${monthDates.length} 天`;
  elements.recordList.replaceChildren();

  if (!monthDates.length) {
    const empty = document.createElement("p");
    empty.className = "empty-records";
    empty.textContent = "这个月还没有留下记录。选择一个日期，写下第一条内容吧。";
    elements.recordList.append(empty);
    return;
  }

  monthDates.slice(0, 4).forEach((key) => {
    const date = dateFromKey(key);
    const note = getNote(key);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "record-item";
    button.dataset.date = key;
    button.setAttribute(
      "aria-label",
      `查看${date.getMonth() + 1}月${date.getDate()}日的记录`,
    );

    const dateBlock = document.createElement("span");
    dateBlock.className = "record-date";
    const day = document.createElement("strong");
    day.textContent = String(date.getDate()).padStart(2, "0");
    const weekday = document.createElement("span");
    weekday.textContent = weekdayFormatter.format(date).replace("星期", "周");
    dateBlock.append(day, weekday);

    const copy = document.createElement("span");
    copy.className = "record-copy";
    const title = document.createElement("strong");
    title.textContent = `${date.getMonth() + 1}月${date.getDate()}日`;
    const excerpt = document.createElement("span");
    excerpt.textContent = previewText(note, 45);
    copy.append(title, excerpt);

    button.append(dateBlock, copy);
    button.addEventListener("click", () => selectDate(date));
    elements.recordList.append(button);
  });
}

function renderAll() {
  renderCalendar();
  renderEditor();
  renderTodayOverview();
  renderRecords();
}

function updateSaveHint(message, isSaved = false) {
  elements.saveHint.replaceChildren(createIcon("spark"), document.createTextNode(message));
  elements.saveHint.classList.toggle("is-saved", isSaved);
}

function selectDate(date, options = {}) {
  flushPendingSave();
  selectedDate = startOfDay(date);

  if (
    viewDate.getFullYear() !== selectedDate.getFullYear() ||
    viewDate.getMonth() !== selectedDate.getMonth()
  ) {
    viewDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
  }

  renderAll();

  if (window.matchMedia("(max-width: 760px)").matches) {
    openDetailPanel();
  }

  if (options.focusCalendar) {
    const selectedCell = elements.calendarGrid.querySelector(
      `[data-date="${dateKey(selectedDate)}"]`,
    );
    selectedCell?.focus();
  }
}

function flushPendingSave() {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  saveCurrentNote();
}

function changeMonth(offset) {
  const targetYear = viewDate.getFullYear();
  const targetMonth = viewDate.getMonth() + offset;
  const daysInTarget = getDaysInMonth(
    new Date(targetYear, targetMonth, 1).getFullYear(),
    new Date(targetYear, targetMonth, 1).getMonth(),
  );
  const targetDay = Math.min(selectedDate.getDate(), daysInTarget);
  const nextDate = new Date(targetYear, targetMonth, targetDay);
  selectDate(nextDate);
}

function shiftSelectedDate(days) {
  const nextDate = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate() + days,
  );
  selectDate(nextDate, { focusCalendar: true });
}

function saveCurrentNote() {
  const key = dateKey(selectedDate);
  const value = elements.noteInput.value;

  if (value.trim()) {
    notes[key] = value;
  } else {
    delete notes[key];
  }

  if (!persistNotes()) return;

  const isSaved = Boolean(value.trim());
  updateSaveHint(isSaved ? "内容已保存在本机" : "点选日期即可记录", isSaved);
  renderCalendar();
  renderTodayOverview();
  renderRecords();
}

function scheduleSave() {
  clearTimeout(saveTimer);
  elements.characterCount.textContent = `${elements.noteInput.value.length} / ${MAX_NOTE_LENGTH}`;
  updateSaveHint("正在保存…");

  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveCurrentNote();
  }, 280);
}

function clearCurrentNote() {
  if (!elements.noteInput.value.trim()) {
    elements.noteInput.focus();
    showToast("当天还没有可清空的内容");
    return;
  }

  elements.noteInput.value = "";
  clearTimeout(saveTimer);
  saveCurrentNote();
  elements.noteInput.focus();
  showToast("已清空当天内容");
}

function showToast(message) {
  clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add("is-visible");
  toastTimer = setTimeout(() => {
    elements.toast.classList.remove("is-visible");
  }, 2200);
}

function openDetailPanel() {
  elements.appShell.classList.add("detail-open");
}

function closeDetailPanel() {
  elements.appShell.classList.remove("detail-open");
}

function exportBackup() {
  const payload = {
    app: "时笺桌面日历",
    version: 1,
    exportedAt: new Date().toISOString(),
    notes,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const todayLabel = dateKey(today);
  anchor.href = url;
  anchor.download = `时笺日历备份-${todayLabel}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  showToast("日历备份已导出");
}

async function importBackup(file) {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const importedNotes = normalizeNotes(parsed.notes ?? parsed);
    const count = Object.keys(importedNotes).length;

    if (!count) {
      showToast("备份中没有可导入的内容");
      return;
    }

    const confirmed = window.confirm(
      `将导入 ${count} 天的记录，并替换当前日历内容。是否继续？`,
    );
    if (!confirmed) return;

    notes = importedNotes;
    persistNotes();
    clearTimeout(saveTimer);
    renderAll();
    showToast(`已导入 ${count} 天的记录`);
  } catch (error) {
    console.warn("导入备份失败", error);
    showToast("无法读取这个备份文件");
  } finally {
    elements.importInput.value = "";
  }
}

elements.previousMonth.addEventListener("click", () => changeMonth(-1));
elements.nextMonth.addEventListener("click", () => changeMonth(1));
elements.todayButton.addEventListener("click", () => selectDate(today));
elements.todayAction.addEventListener("click", () => selectDate(today));
elements.noteInput.addEventListener("input", scheduleSave);
elements.clearButton.addEventListener("click", clearCurrentNote);
elements.exportButton.addEventListener("click", exportBackup);
elements.importButton.addEventListener("click", () => elements.importInput.click());
elements.importInput.addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (file) importBackup(file);
});
elements.mobileEditButton.addEventListener("click", openDetailPanel);
elements.panelClose.addEventListener("click", closeDetailPanel);
elements.panelScrim.addEventListener("click", closeDetailPanel);

document.addEventListener("keydown", (event) => {
  const isEditing = event.target.closest("textarea, input, select");

  if (event.key === "Escape") {
    closeDetailPanel();
    elements.noteInput.blur();
    return;
  }

  if (isEditing) return;

  const keyDirections = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -7,
    ArrowDown: 7,
  };

  if (keyDirections[event.key]) {
    event.preventDefault();
    shiftSelectedDate(keyDirections[event.key]);
  }
});

window.addEventListener("beforeunload", () => {
  if (saveTimer) {
    flushPendingSave();
  }
});

renderAll();
