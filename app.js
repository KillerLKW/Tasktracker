"use strict";

function createWeekView(app, views) {
  let selectedWeek = startOfWeek(new Date());
  const touchWeekLayout = window.matchMedia("(hover: none) and (pointer: coarse)");
  let weekLayoutMode = 'auto';
  try { const saved = localStorage.getItem('tasktracker-sb-v1-week-layout'); if (['auto', 'mobile', 'standard'].includes(saved)) weekLayoutMode = saved; } catch {}
  function useMobileWeekLayout() { return weekLayoutMode === 'mobile' || (weekLayoutMode === 'auto' && touchWeekLayout.matches); }
  let selectedWeekCount = useMobileWeekLayout() ? 1 : 4;
  let mobileWeekDetails = false;
  const weekProjectExpansion = new Map();
  let weekTaskDrag = null;
  const weekDensity = document.querySelector("#week-density");
  const weekSettings = document.querySelector("#week-settings");
  const weekSettingsToggle = document.querySelector("#week-settings-toggle");
  const weekOptionsPanel = document.querySelector("#week-options-panel");
  function setWeekSettingsOpen(open) {
    weekSettings.classList.toggle("is-open", open);
    weekSettingsToggle.setAttribute("aria-expanded", String(open));
    weekOptionsPanel.inert = !open;
    weekOptionsPanel.hidden = !open;
  }
  const weekLayoutSelect = document.querySelector('#week-layout');
  function applyWeekLayout() {
    document.querySelector('#week-view').classList.toggle('is-mobile-layout', useMobileWeekLayout());
    weekDensity.hidden = !useMobileWeekLayout();
  }
  let semesterMode = true;

  function startOfWeek(value) {
    const start = new Date(value);
    start.setHours(12, 0, 0, 0);
    start.setDate(start.getDate() - (start.getDay() + 6) % 7);
    return start;
  }

  function isWeekTaskOverdue(task, today) {
    const deadline = task.dueDate || task.plannedDate;
    return !task.completed && !!deadline && deadline < today;
  }

  function weekTaskDate(task) {
    // Keep the calendar position stable when tasks become overdue or are completed.
    return task.plannedDate || task.dueDate;
  }

  function groupWeekTasks(items, week, weekCount = 1, knownProjects = [], now = new Date()) {
    const start = startOfWeek(week);
    const end = new Date(start);
    end.setDate(end.getDate() + weekCount * 7 - 1);
    const firstDay = app.localDateKey(start);
    const lastDay = app.localDateKey(end);
    const projects = new Map();
    for (const project of knownProjects) {
      projects.set(`id:${project.id}`, { project: project.name, tasks: [] });
    }
    for (const task of items) {
      if (task.deletedAt) continue;
      const project = (task.project || "").trim();
      const key = task.projectId ? `id:${task.projectId}` : `name:${project}`;
      if (!projects.has(key)) projects.set(key, { project, tasks: [] });
      const date = weekTaskDate(task);
      if (!date || date < firstDay || date > lastDay) continue;
      projects.get(key).tasks.push(task);
    }
    if (!projects.size) projects.set("name:", { project: "", tasks: [] });
    const order = views.home.projectSortOrder();
    return [...projects].sort(([aKey, a], [bKey, b]) =>
      views.home.compareProjectEntries([aKey, a.project], [bKey, b.project], order)
    ).map(([key, { project, tasks: items }]) => ({ key, project, tasks: items.sort((a, b) =>
      (a.plannedDate || a.dueDate).localeCompare(b.plannedDate || b.dueDate) || a.title.localeCompare(b.title, "de")) }));
  }

  function buildWeekRows(columns, start, count, now = new Date()) {
    return Array.from({ length: count }, (_, index) => {
      const first = startOfWeek(start);
      first.setDate(first.getDate() + index * 7);
      const last = new Date(first);
      last.setDate(last.getDate() + 6);
      const firstKey = app.localDateKey(first), lastKey = app.localDateKey(last);
      return { start: first, end: last, cells: columns.map(column => column.tasks.filter(task => {
        const date = weekTaskDate(task);
        return date >= firstKey && date <= lastKey;
      })) };
    });
  }

  function isoWeekNumber(date) {
    const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    day.setUTCDate(day.getUTCDate() + 4 - (day.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
    return Math.ceil(((day - yearStart) / 86400000 + 1) / 7);
  }

  function createWeekTaskCard(task, now, dateFormat) {
        const row = document.createElement("li");
        row.className = `week-task${task.completed ? " is-completed" : ""}`;
        row.classList.toggle('is-overdue', isWeekTaskOverdue(task, app.localDateKey(now)));
        const title = document.createElement("div");
        title.className = "week-task-title";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "task-complete";
        checkbox.checked = !!task.completed;
        checkbox.dataset.taskId = task.id;
        checkbox.disabled = !app.canChangeFile() || app.hasPendingDraft();
        checkbox.setAttribute("aria-label", `„${task.title}“ ${task.completed ? "wieder öffnen" : "als erledigt markieren"}`);
        checkbox.addEventListener("change", () => app.completeTask(task.id, checkbox));
        const titleText = views.editor.createTaskButton(task);
        const grip = document.createElement('button'); grip.type = 'button'; grip.className = 'week-task-drag-handle';
        const dots = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        dots.setAttribute('viewBox', '0 0 16 20'); dots.setAttribute('width', '14'); dots.setAttribute('height', '18');
        dots.setAttribute('aria-hidden', 'true'); dots.setAttribute('focusable', 'false');
        for (const x of [5, 11]) for (const y of [4, 10, 16]) {
          const dot = document.createElementNS(dots.namespaceURI, 'circle');
          dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.setAttribute('r', '1.5'); dots.append(dot);
        }
        grip.append(dots);
        grip.title = 'In eine andere Woche ziehen · Pfeil ↑/↓: eine Woche zurück/vor';
        grip.setAttribute('aria-label', '„' + task.title + '“ verschieben; Pfeil nach oben oder unten für eine andere Woche');
        grip.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown');
        grip.disabled = !app.canChangeFile() || app.hasPendingDraft();
        bindWeekTaskDrag(grip, row, task.id);
        title.append(checkbox, titleText, grip);
        row.append(title);
        const footer = document.createElement("div"); footer.className = "week-task-footer";
        const dates = document.createElement("div"); dates.className = "week-task-dates";
        for (const [label, date] of [["Geplant", task.plannedDate], ["Frist", task.dueDate]]) {
          if (!date) continue;
          const time = document.createElement("time");
          time.dateTime = date;
          const overdue = (label === "Frist" || !task.dueDate) && isWeekTaskOverdue(task, app.localDateKey(now));
          if (overdue) time.className = "task-date-overdue";
          const dateLabel = document.createElement("span");
          dateLabel.className = "week-date-label";
          dateLabel.textContent = (overdue ? "Überfällig" : label) + ":";
          const dateValue = document.createElement("span");
          dateValue.className = "week-date-value";
          dateValue.textContent = dateFormat.format(new Date(`${date}T12:00:00`));
          time.append(dateLabel, dateValue);
          dates.append(time);
        }
    footer.append(dates);
    if (!task.completed) footer.append(views.home.createTaskActions(task));
        row.append(footer, views.home.createTaskCardExtras(task));
    views.editor.bindTaskRow(row, task);
    return row;
  }

  function weekMoveTargetDate(task, targetWeek) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(targetWeek)) throw new Error('Ungültige Zielwoche.');
    const source = new Date(weekTaskDate(task) + 'T12:00:00'), target = new Date(targetWeek + 'T12:00:00');
    if (!Number.isFinite(source.getTime()) || !Number.isFinite(target.getTime()) || target.getDay() !== 1 || app.localDateKey(target) !== targetWeek) throw new Error('Ungültige Zielwoche.');
    target.setDate(target.getDate() + (source.getDay() + 6) % 7);
    return app.localDateKey(target);
  }

  async function moveWeekTask(id, targetWeek, expected, sourceRevision = app.documentRevision()) {
    if (!app.loaded || !app.canChangeFile() || app.hasPendingDraft() || weekTaskDrag) return;
    const output = document.querySelector('#week-move-feedback');
    let success = false;
    try {
      if (sourceRevision !== app.documentRevision()) throw new Error('Der geöffnete Tracker wurde inzwischen gewechselt.');
      const task = app.tasks.find(item => item.id === id);
      const raw = app.readTask(id);
      if (!task || !raw || raw.deletedAt) throw new Error('Die Aufgabe ist nicht mehr verfügbar.');
      const plannedDate = weekMoveTargetDate(task, targetWeek);
      if (app.localDateKey(startOfWeek(new Date(weekTaskDate(task) + 'T12:00:00'))) === targetWeek) return;
      const snapshot = expected || structuredClone(raw);
      if (!trackerMerge.equal(raw, snapshot)) throw new Error('Die Aufgabe wurde inzwischen geändert. Bitte erneut verschieben.');
      app.beginTaskSave(); app.updateFileStatus();
      await app.persistPlannedDate(id, snapshot, plannedDate);
      weekProjectExpansion.set(JSON.stringify([targetWeek, views.home.projectKey(task)]), true);
      output.classList.remove('is-error');
      output.textContent = '„' + task.title + '“ für ' + new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' }).format(new Date(plannedDate + 'T12:00:00')) + ' geplant. Die Frist bleibt unverändert.';
      success = true;
    } catch (error) { output.classList.add('is-error'); output.textContent = error.message || 'Die Aufgabe konnte nicht verschoben werden.'; }
    finally { app.endTaskSave(); if (success) app.refreshTasks(); app.updateFileStatus(); }
    if (success) document.querySelector('#week-board .week-task-drag-handle[data-task-id="' + CSS.escape(id) + '"]')?.focus({ preventScroll: true });
  }

  function bindWeekTaskDrag(grip, row, id) {
    grip.dataset.taskId = id;
    const clear = () => {
      if (!weekTaskDrag || weekTaskDrag.grip !== grip) return null;
      const state = weekTaskDrag; weekTaskDrag = null; cancelAnimationFrame(state.frame);
      row.classList.remove('is-dragging'); document.querySelectorAll('.week-drop-target').forEach(el => el.classList.remove('week-drop-target'));
      return state;
    };
    const updateTarget = () => {
      const state = weekTaskDrag;
      if (!state || state.grip !== grip || !state.moved) return;
      if (!row.isConnected) { clear(); return; }
      const page = document.querySelector('.page'), bounds = page.getBoundingClientRect();
      if (state.y < bounds.top + 48) page.scrollTop -= 12;
      else if (state.y > bounds.bottom - 48) page.scrollTop += 12;
      const board = document.querySelector('#week-board'), boardBounds = board.getBoundingClientRect();
      if (!useMobileWeekLayout()) {
        if (state.x < boardBounds.left + 32) board.scrollLeft -= 10;
        else if (state.x > boardBounds.right - 32) board.scrollLeft += 10;
      }
      const header = document.querySelector('.week-sticky-viewport');
      const covered = !header.hidden && state.y < header.getBoundingClientRect().bottom;
      const zone = covered ? null : document.elementFromPoint(state.x, state.y)?.closest('[data-week-start]');
      document.querySelectorAll('.week-drop-target').forEach(el => el.classList.remove('week-drop-target'));
      state.target = zone?.dataset.weekStart || null;
      if (zone) zone.classList.add('week-drop-target');
      state.frame = requestAnimationFrame(updateTarget);
    };
    grip.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !app.canChangeFile() || app.hasPendingDraft() || weekTaskDrag) return;
      const raw = app.readTask(id);
      if (!raw) return;
      weekTaskDrag = { grip, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, moved: false,
        expected: structuredClone(raw), sourceRevision: app.documentRevision(), target: null, frame: 0, cancel: clear };
      grip.setPointerCapture(event.pointerId);
    });
    grip.addEventListener('pointermove', event => {
      const state = weekTaskDrag; if (!state || state.grip !== grip) return;
      state.x = event.clientX; state.y = event.clientY;
      if (!state.moved && Math.hypot(state.x - state.startX, state.y - state.startY) >= 6) {
        state.moved = true; row.classList.add('is-dragging'); updateTarget();
      }
    });
    grip.addEventListener('pointerup', event => {
      if (weekTaskDrag?.grip === grip && weekTaskDrag.moved) {
        const header = document.querySelector('.week-sticky-viewport');
        const covered = !header.hidden && event.clientY < header.getBoundingClientRect().bottom;
        weekTaskDrag.target = covered ? null : document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-week-start]')?.dataset.weekStart || null;
      }
      const state = clear();
      if (grip.hasPointerCapture(event.pointerId)) grip.releasePointerCapture(event.pointerId);
      if (state?.moved && state.target) moveWeekTask(id, state.target, state.expected, state.sourceRevision);
    });
    for (const type of ['pointercancel', 'lostpointercapture']) grip.addEventListener(type, clear);
    grip.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); });
    grip.addEventListener('keydown', event => {
      if (event.key === 'Escape') { clear(); return; }
      if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault(); const task = app.tasks.find(item => item.id === id); if (!task) return;
      const week = startOfWeek(new Date(weekTaskDate(task) + 'T12:00:00'));
      week.setDate(week.getDate() + (event.key === 'ArrowUp' ? -7 : 7));
      moveWeekTask(id, app.localDateKey(week));
    });
  }

  function renderWeekTasks(now = new Date()) {
    const filters = views.home.getFilters();
    const knownProjects = [...(app.taskScope.active() ? app.taskScope.labels : app.projectLabels())].map(([id, name]) => ({ id, name }));
    const { start, count, weeks } = weekPeriod();
    const allColumns = groupWeekTasks(app.tasks, start, count, knownProjects, now);
    const weekTasks = allColumns.flatMap(column => column.tasks);
    const columns = allColumns.map(column => ({ ...column, total: column.tasks.length,
      tasks: views.home.filterTasks(column.tasks, filters, now).filter(task =>
        filters.status === "all" || !!task.completed === (filters.status === "done")) }));
    const filtered = columns.flatMap(column => column.tasks);
    const board = document.querySelector("#week-board");
    const dateFormat = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" });
    const rows = buildWeekRows(columns, start, count, now);
    const mobile = useMobileWeekLayout();
    board.setAttribute("aria-label", mobile ? "Wochen und Projekte" : "Projektspalten – seitlich scrollbar");
    board.tabIndex = mobile ? -1 : 0;
    board.classList.toggle("is-stacked", mobile);
    board.classList.toggle("is-compact", mobile && !mobileWeekDetails);
    board.replaceChildren(mobile ? createMobileWeeks(rows, columns, now, dateFormat, weeks)
      : createWeekTable(rows, columns, now, dateFormat, weeks));
    board.hidden = columns.length === 0;
    refreshStickyWeekHeader();
    const empty = document.querySelector("#week-empty");
    empty.hidden = columns.length > 0;
    empty.textContent = weekTasks.length ? "Keine Aufgaben passen zu diesen Filtern." : "Keine Aufgaben für diesen Zeitraum.";
    const active = filters.status !== "all" || filters.search.trim() || filters.due !== "all" || filters.planned !== "all" || !!filters.project;
    document.querySelector("#filter-summary").textContent = active ? `${filtered.length} von ${weekTasks.length} Aufgaben dieses Zeitraums angezeigt` : "";
  }

  const weekShortDate = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit" });
  function appendWeekLabel(label, week, isCurrentWeek, weeks, compact = false) {
    const number = document.createElement("strong");
    number.textContent = "KW " + isoWeekNumber(week.start);
    const range = document.createElement("span");
    range.className = "week-row-range";
    range.textContent = weekShortDate.format(week.start) + (compact ? '–' : ' – ') + weekShortDate.format(week.end);
    label.append(number, range);
    if (weeks) {
      const semesterLabel = document.createElement("span");
      semesterLabel.className = "semester-week-label";
      const weekNumber = weeks.get(app.localDateKey(week.start));
      const full = weekNumber === 0 ? 'Semesterpause' : 'Semesterwoche ' + weekNumber;
      semesterLabel.textContent = compact ? weekNumber === 0 ? 'Pause' : 'SW ' + weekNumber : full;
      semesterLabel.title = full;
      semesterLabel.setAttribute('aria-label', full);
      label.append(semesterLabel);
    }
    if (isCurrentWeek) {
      const current = document.createElement("span");
      current.className = "current-week-label";
      current.textContent = "Diese Woche";
      label.append(current);
    }
  }
  function createWeekTaskList(items, now, dateFormat) {
    const list = document.createElement("ul");
    list.className = "week-task-list";
    for (const task of items) list.append(createWeekTaskCard(task, now, dateFormat));
    return list;
  }

  // The board scrolls horizontally while .page scrolls vertically. A normal sticky
  // table cell would stick to the board's overflow container, not to .page.
  // Keep an inert header copy outside that container and mirror its horizontal offset.
  function refreshStickyWeekHeader() {
    const board = document.querySelector('#week-board');
    const viewport = document.querySelector('#week-sticky-header > .week-sticky-viewport');
    const table = board.querySelector('.week-table');
    viewport.replaceChildren();
    if (table && !board.hidden) {
      const copy = document.createElement('table');
      copy.className = 'week-table';
      copy.setAttribute('role', 'presentation');
      copy.append(table.querySelector('colgroup').cloneNode(true), table.querySelector('thead').cloneNode(true));
      [...copy.querySelectorAll('thead th')].slice(1).forEach((th,i)=>{const key=table.tHead.rows[0].cells[i+1].dataset.projectKey; if(key)views.home.bindProjectMenu(th,key);});
      viewport.append(copy);
    }
    updateStickyWeekHeader();
  }
  function updateStickyWeekHeader() {
    const board = document.querySelector('#week-board');
    const viewport = document.querySelector('#week-sticky-header > .week-sticky-viewport');
    const table = board.querySelector('.week-table'), copy = viewport.firstElementChild;
    if (app.view !== 'week' || board.hidden || !table || !copy) { viewport.hidden = true; return; }
    const pageTop = document.querySelector('.page').getBoundingClientRect().top;
    const head = table.tHead.getBoundingClientRect(), bounds = board.getBoundingClientRect();
    viewport.hidden = head.top >= pageTop || bounds.bottom <= pageTop;
    if (viewport.hidden) return;
    copy.style.width = table.getBoundingClientRect().width + 'px';
    viewport.style.width = board.clientWidth + 'px';
    viewport.scrollLeft = board.scrollLeft;
    viewport.style.transform = 'translateY(' + Math.min(0, bounds.bottom - pageTop - head.height) + 'px)';
  }
  let stickyWeekFrame = 0;
  function scheduleStickyWeekHeader() {
    if (app.view !== 'week' || useMobileWeekLayout() || stickyWeekFrame) return;
    stickyWeekFrame = requestAnimationFrame(() => { stickyWeekFrame = 0; updateStickyWeekHeader(); });
  }
  const stickyWeekResize = new ResizeObserver(scheduleStickyWeekHeader);
  function createMobileWeeks(rows, columns, now, dateFormat, weeks) {
    const result = document.createDocumentFragment();
    const currentWeek = app.localDateKey(startOfWeek(now));
    for (const week of rows) {
      const section = document.createElement("section");
      const isCurrentWeek = app.localDateKey(week.start) === currentWeek;
      section.className = `mobile-week${isCurrentWeek ? " is-current-week" : ""}`;
      section.dataset.weekStart = app.localDateKey(week.start);
      if (isCurrentWeek) section.setAttribute("aria-current", "date");
      const heading = document.createElement("h3");
      heading.className = "mobile-week-heading";
      appendWeekLabel(heading, week, isCurrentWeek, weeks);
      cx.bind(heading,()=>cx.weekMenu(section.dataset.weekStart),true);
      const header = document.createElement('div'); header.className = 'mobile-week-header';
      header.append(heading); section.append(header);
      const groups = [];
      const toggleAll = document.createElement('button'); toggleAll.type = 'button'; toggleAll.className = 'button week-toggle-all';
      function updateToggleAll() {
        const allOpen = groups.length > 0 && groups.every(({ project }) => project.open);
        toggleAll.textContent = allOpen ? 'Alle zuklappen' : 'Alle aufklappen';
        toggleAll.setAttribute('aria-expanded', String(allOpen));
        toggleAll.setAttribute('aria-label', 'Alle Aufgaben der KW ' + isoWeekNumber(week.start) + (allOpen ? ' zuklappen' : ' aufklappen'));
      }
      toggleAll.addEventListener('click', () => {
        const open = !groups.every(({ project }) => project.open);
        for (const { project, key } of groups) { project.open = open; weekProjectExpansion.set(key, open); }
        updateToggleAll();
      });
      week.cells.forEach((items, index) => {
        if (!items.length) return;
        const project = document.createElement("details");
        project.className = "mobile-week-project";
        const key = JSON.stringify([app.localDateKey(week.start), views.home.projectKey(items[0])]);
        project.id = 'week-project-' + app.localDateKey(week.start) + '-' + index;
        groups.push({ project, key });
        project.open = weekProjectExpansion.get(key) ?? false;
        project.addEventListener("toggle", () => {
          if (project.isConnected) { weekProjectExpansion.set(key, project.open); updateToggleAll(); }
        });
        const summary = document.createElement("summary");
        const name = document.createElement("span");
        name.textContent = columns[index].project || "Ohne Projekt";
        const count = document.createElement("span");
        count.className = "mobile-week-project-count";
        const open = items.filter(task => !task.completed).length;
        const done = items.length - open;
        count.textContent = [open ? open + " offen" : "", done ? done + " erledigt" : ""].filter(Boolean).join(" · ");
        views.home.bindProjectMenu(summary, columns[index].key, section.dataset.weekStart);
        summary.append(name, views.home.createProjectProgress(columns[index].key, columns[index].project), count);
        project.append(summary, createWeekTaskList(items, now, dateFormat));
        section.append(project);
      });
      if (groups.length) {
        toggleAll.setAttribute('aria-controls', groups.map(({ project }) => project.id).join(' '));
        updateToggleAll(); header.append(toggleAll);
      }
      if (!week.cells.some(items => items.length)) {
        const empty = document.createElement("p");
        empty.className = "mobile-week-empty";
        empty.textContent = "Keine Aufgaben für diese Woche.";
        section.append(empty);
        cx.bind(empty,()=>cx.weekMenu(section.dataset.weekStart),true);
      }
      result.append(section);
    }
    return result;
  }
  function createWeekTable(rows, columns, now, dateFormat, weeks) {
    const table = document.createElement("table");
    table.className = "week-table";
    table.setAttribute("aria-label", "Wochen und Projekte");
    table.style.minWidth = (88 + columns.length * 300) + "px";
    const colgroup = document.createElement("colgroup");
    const weekColumn = document.createElement("col");
    weekColumn.className = "week-label-column";
    colgroup.append(weekColumn);
    for (const column of columns) colgroup.append(document.createElement("col"));
    const thead = document.createElement("thead");
    const headings = document.createElement("tr");
    const corner = document.createElement("th");
    corner.scope = "col";
    corner.textContent = "Woche";
    headings.append(corner);
    for (const column of columns) {
      const heading = document.createElement("th");
      heading.scope = "col";
      heading.textContent = column.project || "Ohne Projekt";
      views.home.bindProjectMenu(heading, column.key);
      heading.append(views.home.createProjectProgress(column.key, column.project));
      headings.append(heading);
    }
    thead.append(headings);
    const tbody = document.createElement("tbody");
    for (const week of rows) {
      const tr = document.createElement("tr");
      tr.dataset.weekStart = app.localDateKey(week.start);
      const isCurrentWeek = app.localDateKey(week.start) === app.localDateKey(startOfWeek(now));
      if (isCurrentWeek) tr.className = "current-week-row";
      const label = document.createElement("th");
      label.scope = "row";
      appendWeekLabel(label, week, isCurrentWeek, weeks, true);
      cx.bind(label,()=>cx.weekMenu(tr.dataset.weekStart),true);
      tr.append(label);
      for (const [index,cellTasks] of week.cells.entries()) {
        const cell = document.createElement("td");
        cx.bind(cell,()=>cx.weekMenu(tr.dataset.weekStart,columns[index].key),!cellTasks.length);
        if (cellTasks.length) {
          cell.append(createWeekTaskList(cellTasks, now, dateFormat));
        } else {
          const emptyCell = document.createElement("span");
          emptyCell.className = "week-cell-empty";
          emptyCell.textContent = "–";
          emptyCell.setAttribute("aria-label", "Keine Aufgaben in dieser Woche für die gewählten Filter");
          cell.append(emptyCell);
        }
        tr.append(cell);
      }
      tbody.append(tr);
    }
    table.append(colgroup, thead, tbody);
    return table;
  }

  function updateWeekRange() {
    const { start, end, title } = weekPeriod();
    const showSemester = !!title;
    document.querySelector("#week-count").value = showSemester ? "semester" : String(selectedWeekCount);
    for (const id of ["previous-week", "next-week", "current-week"]) document.getElementById(id).hidden = showSemester;
    const note = document.querySelector("#semester-note");
    note.hidden = !showSemester;
    note.textContent = title || "";
    const format = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
    const range = document.querySelector("#week-range");
    const fullRange = `${format.format(start)} – ${format.format(end)}`;
    range.textContent = useMobileWeekLayout() ? `${weekShortDate.format(start)} – ${weekShortDate.format(end)}` : fullRange;
    range.setAttribute("aria-label", fullRange);
  }

  function weekPeriod() {
    const term = semesterMode ? semesterPeriod() : null;
    if (term) return term;
    const end = new Date(selectedWeek);
    end.setDate(end.getDate() + selectedWeekCount * 7 - 1);
    return { start: selectedWeek, end, count: selectedWeekCount };
  }

  // The statistics and planning views share the same full weeks and pause rules.
  function semesterPeriod() {
    const semester = app.currentSemester();
    if (!semester) return null;
    const start = startOfWeek(new Date(semester.start + "T12:00:00"));
    const week = new Date(start), weeks = new Map();
    let number = 0;
    while (number < semester.length) {
      const first = app.localDateKey(week);
      const last = new Date(week);
      last.setDate(last.getDate() + 6);
      const lastKey = app.localDateKey(last);
      const paused = semester.pauses.some(pause => pause.from <= lastKey && pause.to >= first);
      weeks.set(first, paused ? 0 : ++number);
      week.setDate(week.getDate() + 7);
    }
    const year = semester.start.slice(0, 4);
    const title = semester.type === "summer" ? "Sommersemester " + year : "Wintersemester " + year + "/" + (Number(year) + 1);
    const end = new Date(week);
    end.setDate(end.getDate() - 1);
    return { start, end, count: weeks.size, weeks, title };
  }

  function showWeeks(start, count) {
    selectedWeek = startOfWeek(start);
    selectedWeekCount = count;
    semesterMode = false;
    updateWeekRange();
    app.refreshTasks();
  }

  function initWeekView() {
    window.addEventListener('blur', () => weekTaskDrag?.cancel());
    document.addEventListener('visibilitychange', () => { if (document.hidden) weekTaskDrag?.cancel(); });

    weekSettingsToggle.addEventListener("click", () => setWeekSettingsOpen(!weekSettings.classList.contains("is-open")));
    document.addEventListener("pointerdown", event => {
      if (weekSettings.classList.contains("is-open") && !weekSettings.contains(event.target) && !document.querySelector("dialog:modal")) setWeekSettingsOpen(false);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && weekSettings.classList.contains("is-open") && !document.querySelector("dialog:modal")) {
        setWeekSettingsOpen(false);
        weekSettingsToggle.focus();
        event.preventDefault();
      }
    });

    weekLayoutSelect.value = weekLayoutMode;

    applyWeekLayout();
    weekLayoutSelect.addEventListener('change', () => {
      weekLayoutMode = ['auto', 'mobile', 'standard'].includes(weekLayoutSelect.value) ? weekLayoutSelect.value : 'auto';
      try { localStorage.setItem('tasktracker-sb-v1-week-layout', weekLayoutMode); } catch {}
      applyWeekLayout(); updateWeekRange();
      if (app.loaded) renderWeekTasks();
    });
    try { mobileWeekDetails = localStorage.getItem("tasktracker-sb-v1-mobile-week-details") === "1"; } catch {}
    weekDensity.setAttribute("aria-pressed", String(mobileWeekDetails));
    weekDensity.addEventListener("click", () => {
      mobileWeekDetails = !mobileWeekDetails;
      weekDensity.setAttribute("aria-pressed", String(mobileWeekDetails));
      document.querySelector("#week-board").classList.toggle("is-compact", !mobileWeekDetails);
      try { localStorage.setItem("tasktracker-sb-v1-mobile-week-details", mobileWeekDetails ? "1" : "0"); } catch {}
    });

    touchWeekLayout.addEventListener("change", () => {
      if (weekLayoutMode !== 'auto') return;
      applyWeekLayout();
      if (app.view === "week") {
        updateWeekRange();
        if (app.loaded) renderWeekTasks();
      }
    });

    document.querySelector('.page').addEventListener('scroll', scheduleStickyWeekHeader, { passive: true });
    document.querySelector('#week-board').addEventListener('scroll', scheduleStickyWeekHeader, { passive: true });

    stickyWeekResize.observe(document.querySelector('.page'));
    stickyWeekResize.observe(document.querySelector('#week-board'));

    document.querySelector("#previous-week").addEventListener("click", () => {
      selectedWeek.setDate(selectedWeek.getDate() - selectedWeekCount * 7);
      updateWeekRange();
      app.refreshTasks();
    });
    document.querySelector("#next-week").addEventListener("click", () => {
      selectedWeek.setDate(selectedWeek.getDate() + selectedWeekCount * 7);
      updateWeekRange();
      app.refreshTasks();
    });
    document.querySelector("#current-week").addEventListener("click", () => {
      selectedWeek = startOfWeek(new Date());
      updateWeekRange();
      app.refreshTasks();
    });
    document.querySelector("#week-count").addEventListener("change", event => {
      if (event.target.value === "semester") {
        if (!app.currentSemester()) {
          event.target.value = String(selectedWeekCount);
          app.openSemesterDialog();
          return;
        }
        semesterMode = true;
        updateWeekRange();
        app.refreshTasks();
        return;
      }
      const count = Number(event.target.value);
      if (![1, 4, 6, 8].includes(count)) return;
      showWeeks(selectedWeek, count);
    });
  }

  return Object.freeze({
    init: initWeekView, updateRange: updateWeekRange, render: renderWeekTasks,
    moveTask: moveWeekTask, targetDate: weekMoveTargetDate, isDragging: () => !!weekTaskDrag, isTaskOverdue: isWeekTaskOverdue,
    semesterPeriod, enableSemesterMode: () => { semesterMode = true; },
    selectedWeekDate: () => app.localDateKey(selectedWeek), showWeeks, startOfWeek
  });
}

"use strict";

function createTimerView(app, views) {
  let timeControlsReady = false;
  // Trackers can arrive after the first render. Only a deliberate selection
  // should override the running timer, including an explicit "Ohne Aufgabe".
  let manualTimeTask = null;
  let timerMiniVisible = false;
  let timeOptionSignature = "";
  const timeTaskOrder = new Intl.Collator("de", { numeric: true, sensitivity: "base" });
  const timeTaskDueFormat = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  const timeTaskSelect = document.querySelector("#time-task");
  const timeModeSelect = document.querySelector("#time-mode");
  const timeConfigForm = document.querySelector("#time-config-form");
  let timeConfigSignature = "", timeConfigTarget = null, timeConfigExpected = null;
  function renderTimeConfig(current, locked, task) {
    const config = taskTime.settings(current), signature = JSON.stringify([task?.id, config]);
    if (signature !== timeConfigSignature && (timeConfigTarget !== task?.id || !timeConfigForm.contains(document.activeElement))) {
      for (const key of ["focus", "short", "long", "rounds"]) timeConfigForm.elements.namedItem(key).value = config[key];
      timeConfigExpected = structuredClone(config); timeConfigSignature = signature; timeConfigTarget = task?.id;
      document.querySelector("#time-config-status").textContent = "";
    }
    const active = current.startedAt !== null || current.elapsedMs > 0 || current.rounds > 0 || current.phase !== "focus";
    const disabled = locked || !task || task.completed || active;
    timeConfigForm.querySelectorAll("input, button").forEach(control => { control.disabled = disabled; });
    document.querySelector("#time-pomodoro-settings").hidden = current.mode !== "pomodoro";
    document.querySelector("#time-config-hint").textContent = active ? "Zum Ändern die aktuelle Sitzung beenden. Erfasste Arbeitszeit bleibt erhalten." :
      task?.completed ? "Erledigte Aufgaben sind schreibgeschützt." : "Gilt für den ausgewählten Timer. Änderungen werden automatisch gespeichert.";
  }
  const timeWorkspaceSeen = new Set();
  let timeWorkspaceSignature = "";
  let timeWorkspaceRevision;
  function renderTimeWorkspace(task) {
    if (app.view !== "time") return;
    const raw = task?.id ? app.readTask(task.id) : null;
    const signature = JSON.stringify([task?.id, task?.project, task?.completed, raw ? taskDetails.values(raw) : null]);
    const revision = app.documentRevision();
    if (signature === timeWorkspaceSignature && timeWorkspaceRevision === revision) return;
    if (app.savingSubtasks || views.home.checklistRefreshDelay()) return;
    timeWorkspaceSignature = signature; timeWorkspaceRevision = revision;
    document.querySelector("#time-task-title").textContent = task?.title || "Ohne Aufgabe";
    const project = task?.id ? task.project || "Ohne Projekt" : "Freie Zeiterfassung";
    document.querySelector("#time-task-project").textContent = project;
    document.querySelector("#time-task-project").title = task?.project || "";
    const wide = document.querySelector("#time-view").clientWidth >= 720;
    const extras = document.querySelector("#time-task-extras");
    const focusedSubtask = extras.contains(document.activeElement) ? document.activeElement.dataset.subtaskId : null;
    extras.replaceChildren();
    if (raw) {
      const key = JSON.stringify([app.documentKey(), task.id]);
      // Keep the first mobile visit compact and respect later manual changes.
      if (!timeWorkspaceSeen.has(key)) {
        if (wide) views.home.expandChecklist(task.id);
        timeWorkspaceSeen.add(key);
      }
      extras.append(views.home.createTaskCardExtras(task));
    }
    if (focusedSubtask) [...extras.querySelectorAll("input")].find(input => input.dataset.subtaskId === focusedSubtask)?.focus({ preventScroll: true });
    document.querySelector("#time-edit-task").hidden = !raw;
    document.getElementById("nb-timer").hidden = !raw;
    document.getElementById("nb-timer").onclick = () => views.notes.forTask(task.id, task.description);
    document.querySelector("#time-task-empty").hidden = !!raw && !!(task.checklist?.length || task.description);
    document.querySelector("#time-task-empty").textContent = raw ? "Noch keine Unteraufgaben oder Notizen. Über Bearbeiten kannst du sie ergänzen." : "Wähle eine Aufgabe, um ihre Unteraufgaben und Notizen hier zu sehen. Der Timer funktioniert auch ohne Aufgabe.";
    const notes = document.querySelector("#time-task-notes");
    if (notes.dataset.taskId !== (task?.id || "")) {
      notes.open = wide;
      notes.dataset.taskId = task?.id || "";
    }
    notes.hidden = !task?.description;
    document.querySelector("#time-task-description").textContent = task?.description || "";
  }
  function timeClock(ms) {
    const seconds = Math.floor(ms / 1000);
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map(n => String(n).padStart(2, "0")).join(":");
  }
  function createTimeButton(task) {
    const button = document.createElement("button");
    button.type = "button"; button.className = "button task-time-button";
    button.textContent = "Zeit erfassen";
    button.setAttribute("aria-label", "Zeit für „" + task.title + "“ erfassen");
    button.addEventListener("click", () => {
      if (!app.canChangeFile()) return;
      openForTask(task.id);
    });
    return button;
  }
  function selectTask(id) {
    manualTimeTask = id;
    renderTimePanel();
  }

  function openForTask(id) {
    selectTask(id);
    openTimeControls();
  }

  function openTimeControls() {
    app.closeMobileMenu();
    location.hash = "#zeiterfassung";
    app.updateView();
    document.querySelector("#time-toggle").focus({ preventScroll: true });
  }
  function renderTimeMini(selectedTask) {
    // The running task stays visible even while another task is selected in the menu.
    const candidates = app.timeTargets().filter(t => !t.completed);
    const task = candidates.find(t => t.timeTracking?.startedAt != null) ||
      (selectedTask?.timeTracking ? selectedTask : candidates.find(t => t.timeTracking &&
        (t.timeTracking.elapsedMs > 0 || t.timeTracking.rounds > 0)));
    const mini = document.querySelector("#timer-mini");
    mini.hidden = !timerMiniVisible;
    const visibility = document.querySelector("#timer-visibility");
    visibility.textContent = timerMiniVisible ? "Timer ausblenden" : "Timer einblenden";
    visibility.setAttribute("aria-expanded", String(timerMiniVisible));
    if (!task) {
      delete mini.dataset.taskId;
      mini.classList.remove("is-running");
      document.querySelector("#timer-mini-task").textContent = "Kein Timer gestartet";
      document.querySelector("#timer-mini-clock").textContent = "00:00:00";
      mini.title = "Zeiterfassung öffnen";
      mini.setAttribute("aria-label", mini.title);
      return;
    }
    const state = task.timeTracking, elapsed = taskTime.elapsed(state);
    const clock = timeClock(state.mode === "pomodoro" ? Math.max(0, taskTime.limit(state) - elapsed) : elapsed);
    const running = state.startedAt !== null;
    const phase = state.mode === "standard" ? "Standard-Timer" : "Pomodoro · " +
      ({ focus: "Fokus", short: "Kurze Pause", long: "Lange Pause" }[state.phase]);
    mini.dataset.taskId = task.id;
    mini.classList.toggle("is-running", running);
    document.querySelector("#timer-mini-task").textContent = task.title;
    document.querySelector("#timer-mini-clock").textContent = clock;
    mini.title = task.title + " · " + phase + " · " + (running ? "Läuft" : "Bereit / unterbrochen");
    mini.setAttribute("aria-label", mini.title + " · " + clock + ". Zeiterfassung öffnen");
  }
  const recentClock = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
  let recentSignature = "";

  function recordedWork(state, elapsed = taskTime.elapsed(state)) {
    const working = state.startedAt !== null && (state.mode === "standard" || state.phase === "focus");
    return state.totalMs + (working ? Math.max(0, elapsed - state.elapsedMs) : 0);
  }

  function recentTimerButton(task, running, blocked) {
    const control = document.createElement("button");
    control.type = "button";
    control.className = "icon-button recent-toggle";
    control.disabled = blocked;
    const action = running ? "pausieren" : task.timeTracking.elapsedMs ? "fortsetzen" : "starten";
    control.title = "Timer für „" + task.title + "“ " + action;
    control.setAttribute("aria-label", control.title);
    control.innerHTML = running
      ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M5 4h5v16H5zM14 4h5v16h-5z"/></svg>'
      : '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M6 4v16l14-8z"/></svg>';
    control.addEventListener("click", async () => {
      const current = app.timeTargets().find(t => t.id === task.id);
      if (!current?.timeTracking || current.completed || (current.timeTracking.startedAt !== null) !== running) return;
      const saved = await changeTime(running ? "pause" : "switch", task.id, current.timeTracking.mode);
      if (saved) selectTask(task.id);
    });
    return control;
  }

  function renderRecentTasks(available, selectedId, locked) {
    if (app.view !== "time") return;
    const recent = [];
    for (const task of available) {
      const state = task.timeTracking;
      if (!task.id || !state || app.taskScope.remote(task.id)?.rawId === "") continue;
      const last = state.entries.at(-1);
      const running = state.startedAt !== null;
      if (!running && !last) continue;
      const at = running ? state.startedAt : last.at + last.durationMs;
      if (!Number.isFinite(new Date(at).getTime())) continue;
      recent.push({ task, at, running });
    }
    recent.sort((a, b) => Number(b.running) - Number(a.running) || b.at - a.at);
    const items = recent.slice(0, 5);
    const today = localDateKey(new Date());
    const signature = JSON.stringify([today, selectedId, locked, items.map(({ task, at, running }) =>
      [task.id, task.title, task.project, task.completed, at, running, task.timeTracking.totalMs, task.timeTracking.elapsedMs])]);
    if (signature === recentSignature) {
      const active = items.find(item => item.running);
      if (active) document.querySelector("#time-recent-list .recent-total").textContent = timeClock(recordedWork(active.task.timeTracking));
      return;
    }
    recentSignature = signature;
    const list = document.querySelector("#time-recent-list");
    document.querySelector("#time-recent-empty").hidden = items.length > 0;
    list.replaceChildren(...items.map(({ task, at, running }) => {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.disabled = locked;
      button.setAttribute("aria-current", String(task.id === selectedId));
      cx.bind(button,()=>cx.timer(task.id));
      const info = document.createElement("span");
      const title = document.createElement("strong");
      title.textContent = task.title;
      const project = document.createElement("span");
      project.textContent = (task.project || "Ohne Projekt") + (task.completed ? " · Erledigt" : "");
      info.append(title, project);
      const time = document.createElement("time");
      const date = new Date(at);
      time.dateTime = date.toISOString();
      time.title = date.toLocaleString("de-DE");
      time.textContent = running ? "Läuft" : localDateKey(date) === today ? recentClock.format(date) : timeTaskDueFormat.format(date);
      if (running) time.className = "is-running";
      project.append(" · ", time);
      const total = document.createElement("span");
      total.className = "recent-total";
      total.textContent = timeClock(recordedWork(task.timeTracking));
      total.title = "Erfasste Arbeitszeit";
      button.append(info, total);
      button.addEventListener("click", () => {
        selectTask(task.id);
      });
      row.append(button);
      if (task.completed) row.className = "recent-completed";
      else row.append(recentTimerButton(task, running, locked));
      return row;
    }));
  }

  function renderTimePanel() {
    if (!timeControlsReady) return;
    const available = app.timeTargets().sort((a, b) => {
      if (a.id === b.id) return 0;
      if (a.id === "") return -1;
      if (b.id === "") return 1;
      const aProject = (a.project || "").trim(), bProject = (b.project || "").trim();
      return Number(!aProject) - Number(!bProject) || timeTaskOrder.compare(aProject, bProject) ||
        views.home.projectKey(a).localeCompare(views.home.projectKey(b)) || Number(!a.dueDate) - Number(!b.dueDate) ||
        (a.dueDate || "").localeCompare(b.dueDate || "") || timeTaskOrder.compare(a.title, b.title) || a.id.localeCompare(b.id);
    });
    if (manualTimeTask !== null && !available.some(t => t.id === manualTimeTask)) manualTimeTask = null;
    const selectedTimeTask = manualTimeTask ?? available.find(t => !t.completed && t.timeTracking?.startedAt != null)?.id ?? "";
    const signature = JSON.stringify(available.map(t => [t.id, t.title, views.home.projectKey(t), t.project, t.dueDate, t.completed, t.timeTracking?.startedAt != null]));
    if (signature !== timeOptionSignature) {
      timeOptionSignature = signature;
      const groups = new Map(), children = [new Option("Ohne Aufgabe", "")];
      for (const t of available) {
        if (t.id === "") continue;
        const key = views.home.projectKey(t);
        if (!groups.has(key)) {
          const group = document.createElement("optgroup");
          group.label = (t.project || "").trim() || "Ohne Projekt";
          groups.set(key, group); children.push(group);
        }
        const due = t.dueDate ? "Frist: " + timeTaskDueFormat.format(new Date(t.dueDate + "T12:00:00")) : "Keine Frist";
        groups.get(key).append(new Option(t.title + (t.completed ? " · Erledigt" : "") + " · " + due + (t.timeTracking?.startedAt != null ? " · läuft" : ""), t.id));
      }
      timeTaskSelect.replaceChildren(...children);
    }
    timeTaskSelect.value = selectedTimeTask;
    const displayedTask = document.querySelector(".time-task-value");
    const label = timeTaskSelect.selectedOptions[0]?.textContent || "Ohne Aufgabe";
    if (displayedTask.textContent !== label) displayedTask.textContent = label;
    const task = available.find(t => t.id === selectedTimeTask), state = task?.timeTracking;
    renderTimeMini(task);
    const current = state || taskTime.fresh(timeModeSelect.value);
    const running = current.startedAt !== null;
    const elapsed = taskTime.elapsed(current);
    if (state) timeModeSelect.value = state.mode;
    const locked = !app.canChangeFile() || !app.loaded || app.hasPendingDraft();
    timeTaskSelect.disabled = locked;
    timeModeSelect.disabled = locked || !task || task.completed;
    document.querySelectorAll("[data-time-mode]").forEach(button => {
      button.disabled = timeModeSelect.disabled;
      button.setAttribute("aria-pressed", String(button.dataset.timeMode === timeModeSelect.value));
    });
    const pomodoro = current.mode === "pomodoro";
    const pomodoroConfig = taskTime.settings(current);
    document.querySelector("#time-view").classList.toggle("is-pomodoro", pomodoro);
    document.querySelector(".time-phases").hidden = !pomodoro;
    document.querySelector("#time-phase-hint").hidden = !pomodoro;
    document.querySelector("#time-ring-progress").style.strokeDashoffset = String(pomodoro ? Math.min(100, elapsed / taskTime.limit(current) * 100) : 0);
    document.querySelectorAll(".time-phases li").forEach(item => {
      item.querySelector("span").textContent = pomodoroConfig[item.dataset.phase] + " min";
      if (item.dataset.phase === current.phase) item.setAttribute("aria-current", "step"); else item.removeAttribute("aria-current");
    });
    renderTimeConfig(current, locked, task);
    renderTimeWorkspace(task);
    renderRecentTasks(available, selectedTimeTask, locked);
    document.querySelector("#time-edit-task").disabled = locked;
    document.querySelector("#time-toggle").disabled = locked || !task || task.completed;
    document.querySelector("#time-stop").disabled = locked || !task || task.completed || !state || (!running && !state.elapsedMs && !state.rounds && state.phase === "focus");
    document.querySelector("#time-toggle").textContent = running ? "Pause" : current.elapsedMs ? "Fortsetzen" : "Starten";
    const phase = current.mode === "standard" ? "Arbeitszeit" :
      ({ focus: "Fokus", short: "Kurze Pause", long: "Lange Pause" }[current.phase]) + " · Runde " + (current.phase === "focus" ? current.rounds % pomodoroConfig.rounds + 1 : (current.rounds % pomodoroConfig.rounds || pomodoroConfig.rounds)) + " von " + pomodoroConfig.rounds;
    document.querySelector("#time-phase").textContent = phase;
    const remainingSeconds = Math.floor(Math.max(0, taskTime.limit(current) - elapsed) / 1000);
    document.querySelector("#time-clock").textContent = pomodoro ? String(Math.floor(remainingSeconds / 60)).padStart(2, "0") + ":" + String(remainingSeconds % 60).padStart(2, "0") : timeClock(elapsed);
    const statusText = !task ? "Wähle eine Aufgabe aus." : task.completed ? "Erledigt · Erfasste Zeiten bleiben erhalten · " + task.title :
      (running ? "Läuft" : current.mode === "pomodoro" && current.rounds && !current.elapsedMs ? "Phase abgeschlossen · Nächste Phase bereit" : "Bereit / unterbrochen") + " · " + task.title;
    const statusOutput = document.querySelector("#time-status");
    if (statusOutput.textContent !== statusText) statusOutput.textContent = statusText;
    document.querySelector("#time-total").textContent = "Erfasste Arbeitszeit: " + timeClock(recordedWork(current, elapsed));
    const edit = document.querySelector("#time-edit");
    edit.disabled = locked || !task || running;
    edit.textContent = running ? "Zum Bearbeiten zuerst pausieren" : "Arbeitszeit bearbeiten";
    const history = document.querySelector("#time-history");
    const historyKey = task?.id + ":" + JSON.stringify(current.entries);
    if (history.dataset.key !== historyKey) {
      history.dataset.key = historyKey;
      history.replaceChildren(...current.entries.slice().reverse().map(entry => {
        const row = document.createElement("li");
        row.textContent = new Date(entry.at).toLocaleString("de-DE") + " · " + timeClock(entry.durationMs) + " · " + (entry.mode === "pomodoro" ? "Pomodoro" : "Standard-Timer");
        return row;
      }));
    }
  }

  async function changeTime(action, id = timeTaskSelect.value, mode = timeModeSelect.value, configuration) {
    if (!app.canChangeFile() || !app.loaded || app.hasPendingDraft()) return false;
    const task = app.timeTargets().find(item => item.id === id);
    if (!task || (task.completed && action !== "correct")) return false;
    const errorOutput = document.querySelector("#time-error");
    errorOutput.hidden = true;
    try {
      return await app.changeTime(action, id, mode, configuration);
    } catch (error) {
      errorOutput.textContent = error.message || "Zeit konnte nicht gespeichert werden.";
      errorOutput.hidden = false;
      return false;
    }
  }

  function initTimerView() {
    const dialog = document.querySelector("#time-correction");
    const form = dialog.querySelector("form");
    const error = dialog.querySelector("[role=alert]");
    const clear = dialog.querySelector("#time-clear");
    let target, expected, original;
    document.querySelector("#time-edit").addEventListener("click", () => {
      const task = app.timeTargets().find(item => item.id === timeTaskSelect.value);
      if (!task || task.timeTracking?.startedAt != null) return;
      target = task.id;
      expected = JSON.stringify(task.timeTracking);
      original = task.timeTracking?.totalMs || 0;
      const seconds = Math.floor(original / 1000);
      form.elements.hours.value = Math.floor(seconds / 3600);
      form.elements.minutes.value = Math.floor(seconds / 60) % 60;
      form.elements.seconds.value = seconds % 60;
      dialog.querySelector("#correction-task").textContent = task.title + " · " + timeClock(original);
      clear.disabled = !original && !task.timeTracking?.rounds && !task.timeTracking?.elapsedMs;
      error.hidden = true;
      dialog.showModal();
    });
    dialog.querySelector("#time-cancel").onclick = () => dialog.close();
    clear.onclick = () => saveCorrection(0);
    form.onsubmit = event => {
      event.preventDefault();
      const { hours, minutes, seconds } = form.elements;
      const total = hours.valueAsNumber * 3600 + minutes.valueAsNumber * 60 + seconds.valueAsNumber;
      if (total && total === Math.floor(original / 1000)) return dialog.close();
      saveCorrection(total * 1000);
    };
    async function saveCorrection(totalMs) {
      if (!totalMs && !confirm("Gesamte Arbeitszeit und alle Zeiteinträge für „" + dialog.querySelector("#correction-task").textContent + "“ zurücksetzen?")) return;
      const submit = form.querySelector("[type=submit]");
      submit.disabled = clear.disabled = true;
      const success = await changeTime("correct", target, undefined, { expected, totalMs });
      submit.disabled = clear.disabled = false;
      if (success) dialog.close();
      else {
        const output = document.querySelector("#time-error");
        error.textContent = output.hidden ? "Speichern gerade nicht möglich. Bitte erneut versuchen." : output.textContent;
        error.hidden = false;
      }
    }

    timeConfigForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (!timeConfigForm.reportValidity()) return;
      const config = Object.fromEntries(["focus", "short", "long", "rounds"].map(key => [key, Number(timeConfigForm.elements.namedItem(key).value)]));
      const task = app.timeTargets().find(t => t.id === timeTaskSelect.value), status = document.querySelector("#time-config-status");
      if (!taskTime.validSettings(config)) { status.textContent = "Bitte ganze Minuten von 1 bis 180 und 1 bis 12 Runden eingeben."; return; }
      if (!trackerMerge.equal(taskTime.settings(task?.timeTracking), timeConfigExpected)) { status.textContent = "Die Einstellungen wurden inzwischen geändert. Schließe das Formular und öffne es erneut."; return; }
      const success = await changeTime("configure", timeTaskSelect.value, undefined, config);
      if (success) { timeConfigTarget = null; renderTimePanel(); }
      status.textContent = success ? "Pomodoro-Einstellungen gespeichert." : document.querySelector("#time-error").textContent || "Die Einstellungen konnten gerade nicht gespeichert werden.";
    });
    document.querySelector("#time-config-reset").addEventListener("click", () => {
      const defaults = taskTime.settings();
      for (const key of ["focus", "short", "long", "rounds"]) timeConfigForm.elements.namedItem(key).value = defaults[key];
      document.querySelector("#time-config-status").textContent = "Standardwerte eingetragen. Mit Übernehmen speichern.";
    });
    document.querySelector("#time-pomodoro-settings").addEventListener("toggle", event => {
      if (event.currentTarget.open) { timeConfigTarget = null; renderTimePanel(); }
    });

    document.querySelector("#time-edit-task").addEventListener("click", () => { if (timeTaskSelect.value) views.editor.openTask(timeTaskSelect.value); });
    document.querySelectorAll("[data-time-mode]").forEach(button => button.addEventListener("click", () => {
      if (timeModeSelect.disabled || timeModeSelect.value === button.dataset.timeMode) return;
      timeModeSelect.value = button.dataset.timeMode;
      timeModeSelect.dispatchEvent(new Event("change"));
    }));

    document.querySelector("#timer-visibility").addEventListener("click", () => {
      timerMiniVisible = !timerMiniVisible;
      renderTimePanel();
    });
    document.querySelector("#timer-mini").addEventListener("click", () => {
      selectTask(document.querySelector("#timer-mini").dataset.taskId ?? timeTaskSelect.value);
      openTimeControls();
    });
    timeTaskSelect.addEventListener("change", () => selectTask(timeTaskSelect.value));
    timeModeSelect.addEventListener("change", () => changeTime("mode", timeTaskSelect.value, timeModeSelect.value));
    document.querySelector("#time-toggle").addEventListener("click", () => {
      const task = app.timeTargets().find(t => t.id === timeTaskSelect.value);
      changeTime(task?.timeTracking?.startedAt != null ? "pause" : "start");
    });
    document.querySelector("#time-stop").addEventListener("click", () => changeTime("stop"));
    timeControlsReady = true;
    setInterval(() => {
      renderTimePanel();
      if (app.view === "today") views.today.tick();
      const finished = app.timeTargets().find(t => !t.completed && t.timeTracking?.startedAt != null && t.timeTracking.mode === "pomodoro" &&
        taskTime.elapsed(t.timeTracking) >= taskTime.limit(t.timeTracking));
      if (finished && document.querySelector("#time-error").hidden) changeTime("finish", finished.id);
    }, 500);
    renderTimePanel();
  }

  return Object.freeze({
    init: initTimerView, render: renderTimePanel, selectTask, openForTask,
    createTaskButton: createTimeButton, formatTime: timeClock, recordedWork
  });
}

"use strict";

// Sample the timer at the click, before a queued save or a dialog can delay it.
// Positions use the task's work clock so pauses and rest periods never add time.
function checklistWorkPosition(state, now = Date.now()) {
  if (!state || state.phase !== "focus" || (state.startedAt === null && !state.elapsedMs)) return null;
  const start = Math.max(0, state.totalMs - state.elapsedMs);
  return { start, end: start + taskTime.elapsed(state, now) };
}

function setChecklistDone(list, item, done, position, day = localDateKey(new Date())) {
  if (done && !item.done && position) {
    // Reopening retains earlier work. Only assign the unclaimed part of this session.
    let cursor = position.start;
    for (const other of list) cursor = Math.max(cursor, other.subtaskThroughMs ?? 0);
    if (position.end > cursor) {
      item.subtaskTimeMs = (item.subtaskTimeMs ?? 0) + position.end - cursor;
      item.subtaskThroughMs = position.end;
    }
  }
  if (done && !item.done) item.subtaskDoneOn = day;
  if (!done) delete item.subtaskDoneOn;
  item.done = done;
}

function subtaskDuration(item) {
  const duration = document.createElement("small");
  duration.className = "subtask-duration";
  duration.hidden = !item.subtaskTimeMs;
  if (!duration.hidden) {
    duration.textContent = views.timer.formatTime(item.subtaskTimeMs);
    duration.title = "Anteil an der Arbeitszeit der Aufgabe";
    duration.setAttribute("aria-label", "Arbeitszeit der Unteraufgabe: " + duration.textContent);
  }
  return duration;
}

function createTaskEditor(app, views) {
  const taskDialog = document.querySelector("#task-dialog");
  const taskForm = document.querySelector("#task-form");
  const taskTitle = document.querySelector("#task-title");
  const taskDue = document.querySelector("#task-due");
  const taskPlanned = document.querySelector("#task-planned");
  const taskProject = document.querySelector("#task-project");
  const taskNewProject = document.querySelector("#task-new-project");
  function updateTaskNewProject() {
    const creating = taskProject.value === "new";
    document.querySelector("#task-new-project-row").hidden = !creating;
    taskNewProject.disabled = !creating;
    taskNewProject.required = creating;
    taskNewProject.setCustomValidity("");
  }
  const taskError = document.querySelector("#task-error");
  const saveTask = document.querySelector("#save-task");

  function updateTaskProjectOptions(projects) {
    if (app.sharedProjectId) {
      const id = app.sharedProjectId;
      taskProject.replaceChildren(new Option(app.projectLabels().get(id), "id:" + id));
      return;
    }
    const selected = taskProject.value;
    taskProject.replaceChildren(new Option("Ohne Projekt", ""),
      ...projects.filter(([key]) => key !== "name:").map(([key, name]) => new Option(name, key)),
      new Option("Neues Projekt …", "new"));
    taskProject.value = [...taskProject.options].some(option => option.value === selected) ? selected : "";
  }

  function setupRepeatControls(prefix) {
    document.querySelector(`#${prefix}-repeat-controls`).innerHTML = `
    <label for="${prefix}-repeat">Wiederholung</label>
    <select id="${prefix}-repeat"><option value="none">Keine</option><option value="weekly">Wöchentlich</option><option value="daily">Täglich</option></select>
    <div id="${prefix}-repeat-fields" hidden>
      <div class="options-dates"><div><label for="${prefix}-repeat-interval">Abstand (Wochen / Tage)</label><input id="${prefix}-repeat-interval" type="number" min="1" max="52" value="1" required disabled></div>
      <div><label for="${prefix}-repeat-total">Anzahl insgesamt</label><input id="${prefix}-repeat-total" type="number" min="1" max="1000" placeholder="Unbegrenzt" disabled></div></div>
      <label for="${prefix}-repeat-pauses">Soll die Aufgabe Semesterpausen berücksichtigen?</label>
      <select id="${prefix}-repeat-pauses" required disabled><option value="">Bitte auswählen</option><option value="yes">Ja, Pausenwochen überspringen</option><option value="no">Nein, auch während der Pausen</option></select>
      <p class="storage-note">Mit Gesamtanzahl werden alle Termine sofort erstellt. Die Anzahl zählt diese Aufgabe mit. Leer bedeutet unbegrenzt; dann entsteht der nächste Termin beim Erledigen. Bereits erstellte Termine bleiben erhalten.</p>
    </div>`;
    document.querySelector(`#${prefix}-repeat`).addEventListener("change", () => updateRepeatControls(prefix));
  }
  function updateRepeatControls(prefix) {
    const enabled = document.querySelector(`#${prefix}-repeat`).value !== "none";
    const fields = document.querySelector(`#${prefix}-repeat-fields`);
    fields.hidden = !enabled;
    fields.querySelectorAll("input, select").forEach(input => { input.disabled = !enabled; });
  }
  function fillRepeatControls(prefix, rule) {
    document.querySelector(`#${prefix}-repeat`).value = rule?.frequency || "none";
    document.querySelector(`#${prefix}-repeat-interval`).value = rule?.interval || 1;
    document.querySelector(`#${prefix}-repeat-total`).value = rule?.total == null ? "" : rule.total - rule.index;
    document.querySelector(`#${prefix}-repeat-pauses`).value = rule ? rule.skipPauses ? "yes" : "no" : "";
    updateRepeatControls(prefix);
  }
  function readRepeatControls(prefix, previous) {
    const frequency = document.querySelector(`#${prefix}-repeat`).value;
    if (frequency === "none") return null;
    const planned = document.querySelector(`#${prefix}-planned`).value, due = document.querySelector(`#${prefix}-due`).value;
    if (!planned && !due) throw new Error("Bitte für die Wiederholung ein Bearbeitungsdatum oder eine Frist angeben.");
    const skipPauses = document.querySelector(`#${prefix}-repeat-pauses`).value === "yes";
    if (skipPauses && !app.repeatSemester()) throw new Error("Bitte zuerst in der Wochenansicht das Semester und seine Pausen einstellen.");
    const interval = Number(document.querySelector(`#${prefix}-repeat-interval`).value);
    const value = document.querySelector(`#${prefix}-repeat-total`).value;
    const total = value === "" ? null : Number(value);
    if (previous && previous.frequency === frequency && previous.interval === interval && previous.skipPauses === skipPauses &&
        (previous.total === null ? null : previous.total - previous.index) === total) return structuredClone(previous);
    const rule = { version: 1, seriesId: crypto.randomUUID(), index: 0, frequency, interval, total, skipPauses };
    if (!taskRepeat.valid(rule)) throw new Error("Bitte gültige Angaben zur Wiederholung machen.");
    return rule;
  }

  let templateSteps=[];
  function openNewTask(prefill={}) {
    if (!app.canChangeFile() || app.hasPendingDraft()) return;
    taskForm.reset();
    if (app.view === "today") taskPlanned.value = app.localDateKey(new Date());
    const project = app.view === "today" ? views.today.project() : views.home.getFilters().project;
    taskProject.value = app.sharedProjectId ? "id:" + app.sharedProjectId :
      [...taskProject.options].some(option => option.value === project) ? project : "";
    taskNewProject.value = "";
    updateTaskNewProject();
    fillRepeatControls("task", null);
    taskTitle.setCustomValidity("");
    taskError.hidden = true;
    document.querySelector("#task-storage-note").textContent = app.editingStorageMessage();
    app.taskScope.prepareNewTask();
    templateSteps=[];
    const {copy,space,type,day}=prefill;
    let {key}=prefill;
    const dest=document.getElementById('task-destination');
    if(space&&app.taskScope.active()){
      if(![...dest.options].some(o=>o.value===space))throw Error('Zieltracker nicht verfügbar.');
      dest.value=space;dest.dispatchEvent(new Event('change'));
    }
    const kind=document.getElementById('task-type');
    if(type)kind.value=type;
    if(day)taskPlanned.value=day;
    if(copy){
      const values=taskDetails.values(copy);
      taskTitle.value=copy.title;kind.value=values.taskType;
      taskPlanned.value=taskDue.value='';
      document.getElementById('task-estimate').value=values.estimate||'';
      key=views.home.projectKey(copy);
      templateSteps=values.checklist.map(item=>({id:crypto.randomUUID(),text:item.text,done:false}));
      document.getElementById('task-storage-note').textContent+=' Einzelaufgabe mit '+templateSteps.length+' offenen Unteraufgaben, ohne Zeiten, Notizen oder Wiederholung.';
    }
    if(key!==undefined){
      if(key==='name:')key='';
      if(![...taskProject.options].some(o=>o.value===key))throw Error('Zielprojekt nicht mehr verfügbar.');
      taskProject.value=key;updateTaskNewProject();
    }
    taskDialog.showModal();
    beginEditor("task");
  }
  function closeTaskDialog() { if (!app.saving) requestEditorClose("task"); }

  async function submitNewTask(event) {
    event.preventDefault();
    if (editorSessions.get("task")?.pending) return;
    if (!app.canChangeFile() || app.hasPendingDraft()) return;
    taskTitle.setCustomValidity(taskTitle.value.trim() ? "" : "Bitte einen Titel eingeben.");
    taskNewProject.setCustomValidity(taskProject.value === "new" && !taskNewProject.value.trim() ? "Bitte einen Projektnamen eingeben." : "");
    if (!taskForm.reportValidity()) return;
    app.beginTaskSave();
    saveTask.disabled = true;
    taskError.hidden = true;
    try {
      const projectChoice = taskProject.value;
      const destination = app.taskScope.targetSpace(document.getElementById('task-destination').value);
      const projectNames = destination ? trackerFiles.projectLabels(destination.doc) : app.projectLabels();
      const projectName = projectChoice === "new" ? taskNewProject.value.trim() : projectChoice.startsWith("id:")
        ? projectNames.get(projectChoice.slice(3)) || "" : projectChoice.startsWith("name:") ? projectChoice.slice(5) : projectChoice;
      const task = {
        id: crypto.randomUUID(), title: taskTitle.value.trim(), dueDate: taskDue.value,
        plannedDate: taskPlanned.value, estimate: Number(document.querySelector("#task-estimate").value),
        project: projectName,
        ...(app.hasDocument && projectChoice.startsWith("id:") ? { projectId: projectChoice.slice(3) } : {}),
        taskType: document.querySelector("#task-type").value, repeatRule: readRepeatControls("task"),
        ...(templateSteps.length?{checklist:structuredClone(templateSteps)}:{}),
        completed: false, createdAt: new Date().toISOString(),
      };
      await app.persistNewTask(task);
      app.updateProjectOptions();
      app.refreshTasks();
      finishEditor("task"); taskDialog.close();
    } catch (error) {
      taskError.textContent = error.message || "Die Aufgabe konnte nicht gespeichert werden. Deine Eingaben bleiben erhalten.";
      taskError.hidden = false;
    } finally {
      app.endTaskSave();
      saveTask.disabled = false;
      app.updateFileStatus();
    }
  }

  const optionsDialog = document.querySelector("#task-options");
  const optionsForm = document.querySelector("#task-options-form");
  let editorViewportFrame = null;
  function fitTaskEditorViewport() {
    const viewport = window.visualViewport;
    optionsDialog.style.setProperty("--editor-viewport-height", `${Math.floor(viewport?.height || window.innerHeight)}px`);
    optionsDialog.style.setProperty("--editor-viewport-top", `${Math.max(0, viewport?.offsetTop || 0)}px`);
  }
  function scheduleTaskEditorViewport() {
    if (!optionsDialog.open || editorViewportFrame !== null) return;
    editorViewportFrame = requestAnimationFrame(() => { editorViewportFrame = null; fitTaskEditorViewport(); });
  }
  const optionsActions = document.querySelector("#options-actions");
  const optionsActionsTrigger = optionsActions.querySelector("summary");
  const optionsActionsPanel = document.querySelector("#options-actions-panel");

  function closeOptionsActions(restoreFocus = false) {
    if (!optionsActions.open) return;
    if (restoreFocus) optionsActionsTrigger.focus({ preventScroll: true });
    optionsActionsPanel.inert = true;
    optionsActions.open = false;
  }

  let optionsTaskId = null, optionsExpected = null, optionsChecklist = [];
  let optionsTaskSnapshot = null;
  let optionsCompleted = false;
  const optionsProject = document.querySelector("#options-project");
  const optionsNewProject = document.querySelector("#options-new-project");
  function updateOptionsNewProject() {
    const creating = optionsProject.value === "new";
    optionsNewProject.setCustomValidity("");
    document.querySelector("#options-new-project-row").hidden = !creating;
    optionsNewProject.disabled = !creating;
    optionsNewProject.required = creating;
  }

  function createTaskOptionsButton(task) {
    const button = document.createElement("button");
    button.type = "button"; button.className = "task-open";
    button.textContent = task.title; button.dataset.taskId = task.id;
    const type = { lecture: "Vorlesung", tutorial: "Tutorium" }[task.taskType];
    if (type) {
      const badge = document.createElement("small"); badge.className = "task-type"; badge.textContent = type;
      button.prepend(badge, " ");
    }
    if (task.repeatRule) button.title = "Wiederkehrend · " + (task.repeatRule.total === null ? "unbegrenzt" : `${task.repeatRule.index + 1} von ${task.repeatRule.total}`);
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => openTaskOptions(task.id));
    return button;
  }
  function bindTaskOptionsRow(row, task) {
    const tools=row.querySelector('.task-actions')||row.querySelector('.week-task-title,.task-completion-heading');
    cx.task(row,task,tools);
    row.addEventListener("click", event => {
      if (!event.target.closest("button, input, label, a, select, textarea")) openTaskOptions(task.id);
    });
  }
  function openTaskOptions(id) {
    if (!app.loaded || !app.canChangeFile() || app.hasPendingDraft()) return;
    const task = app.readTask(id);
    if (!task || task.deletedAt) return;
    if (!taskDetails.valid(task)) {
      app.showFileError(new Error("Diese Aufgabe enthält noch nicht unterstützte Anmerkungen oder Unteraufgaben. Die Daten bleiben erhalten.")); return;
    }
    optionsTaskId = id; optionsExpected = taskDetails.values(task);
    document.querySelector('#options-more').open = false;
    document.querySelector("#options-type").value = optionsExpected.taskType;
    fillRepeatControls("options", optionsExpected.repeatRule);
    optionsExpected.completed = taskCompletion.isDone(task);
    document.querySelector("#options-status").value = optionsExpected.completed ? "done" : "open";
    if (app.hasDocument) optionsExpected.projectId = task.projectId || "";
    else optionsExpected.project = task.project || "";
    const projects = app.taskScope.projectOptions(id).filter(([key]) => key !== "name:");
    const remote = app.taskScope.remote(id);
    const shared = remote ? remote.space.doc.sharedProjectId : app.sharedProjectId;
    if (shared) {
      optionsProject.replaceChildren(new Option(projects.find(([key]) => key === 'id:' + shared)?.[1] || task.project, "id:" + shared));
    } else {
      optionsProject.replaceChildren(new Option("Ohne Projekt", ""),
        ...projects.map(([key, name]) => new Option(name, key)), new Option("Neues Projekt …", "new"));
    }
    optionsProject.value = task.projectId || task.project ? views.home.projectKey(task) : "";
    optionsNewProject.value = "";
    updateOptionsNewProject();
    optionsTaskSnapshot = JSON.stringify(task);
    optionsChecklist = structuredClone(optionsExpected.checklist);
    optionsCompleted = task.completed || task.status === "done";
    document.querySelector("#options-progress-mode").value = optionsExpected.progressMode;
    document.querySelector("#options-progress").value = optionsExpected.progress;
    const title = document.querySelector("#options-title");
    title.maxLength = app.hasDocument ? 1000 : 300;
    title.value = optionsExpected.title; title.setCustomValidity("");
    const estimate = document.querySelector("#options-estimate");
    estimate.value = optionsExpected.estimate || "";
    estimate.readOnly = task.estimate != null && optionsExpected.estimate === undefined;
    estimate.placeholder = estimate.readOnly ? "Altes Format bleibt erhalten" : "z. B. 45";
    document.querySelector("#options-planned").value = optionsExpected.plannedDate;
    document.querySelector("#options-due").value = optionsExpected.dueDate;
    document.querySelector("#options-notes").value = optionsExpected.description;
    document.getElementById("nb-task").onclick = () => views.notes.forTask(id, document.getElementById("options-notes").value);
    document.querySelector("#options-error").hidden = true;
    document.querySelector("#options-storage-note").textContent = app.taskScope.active()
      ? 'Tracker: ' + app.taskScope.titleFor(id) + (remote ? " · Online speichern" : " · " + app.editingStorageMessage()) : app.editingStorageMessage();
    document.querySelector("#options-timer").textContent = optionsCompleted ? "Speichern & Zeiten ansehen" : "Speichern & Zeit erfassen";
    renderOptionsChecklist();
    fitTaskEditorViewport();
    if (!optionsDialog.open) optionsDialog.showModal();
    beginEditor("options");
    if (window.matchMedia("(pointer: coarse)").matches) {
      const heading = document.querySelector("#task-options-title"); heading.tabIndex = -1; heading.focus({ preventScroll: true });
    } else title.focus();
    optionsDialog.querySelector('.editor-content').scrollTop = 0;
  }
  function openChecklist(id) {
    openTaskOptions(id);
    if (optionsDialog.open) document.querySelector("#options-add-subtask").focus();
  }

  function changeStep(id,kind,pos) {
    if(editorSessions.get('options')?.pending||app.saving)return;
    const index=optionsChecklist.findIndex(s=>s.id===id);
    if(index<0)return;
    if(kind==='insert'){
      if(optionsChecklist.length>=1000)throw Error('Höchstens 1000 Unteraufgaben.');
      optionsChecklist.splice(pos,0,{id:crypto.randomUUID(),text:'',done:false});
    }else if(kind==='move')optionsChecklist.splice(pos,0,...optionsChecklist.splice(index,1));
    else if(kind==='remove')optionsChecklist.splice(index,1);
    else pos=index;
    renderOptionsChecklist();persistEditor('options');
    const inputs=document.querySelectorAll('#options-subtasks input[type=text]');
    const input=inputs[Math.min(pos,inputs.length-1)];input?.focus();if(kind==='focus')input?.select();
  }
  function step(id,stepId,kind,pos) {
    openTaskOptions(id);
    if(optionsDialog.open&&optionsTaskId===id)changeStep(stepId,kind,pos);
  }
  function renderOptionsChecklist() {
    const rows = optionsChecklist.map((item, index) => {
      const row = document.createElement("li"); row.className = "options-subtask";
      row.classList.toggle("is-done", item.done);
      const done = document.createElement("input"); done.type = "checkbox"; done.checked = item.done;
      done.setAttribute("aria-label", "Unteraufgabe " + (index + 1) + " erledigt");
      const duration = subtaskDuration(item);
      done.addEventListener("change", () => {
        const position = checklistWorkPosition(app.readTask(optionsTaskId)?.timeTracking);
        setChecklistDone(optionsChecklist, item, done.checked, position);
        row.classList.toggle("is-done", item.done);
        row.querySelector(".subtask-duration").replaceWith(subtaskDuration(item));
        updateOptionsProgress();
      });
      const text = document.createElement("input"); text.type = "text"; text.value = item.text;
      text.required = true; text.maxLength = 2000; text.placeholder = "Was ist zu tun?";
      text.setAttribute("aria-label", "Unteraufgabe " + (index + 1));
      text.addEventListener("input", () => { item.text = text.value; text.setCustomValidity(""); });
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "icon-button";
      remove.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
      remove.setAttribute("aria-label", "Unteraufgabe " + (index + 1) + " entfernen");
      remove.addEventListener("click", () => {
        optionsChecklist.splice(index, 1); renderOptionsChecklist();
        const next = document.querySelectorAll("#options-subtasks input[type=text]")[Math.min(index, optionsChecklist.length - 1)];
        (next || document.querySelector("#options-add-subtask")).focus();
      });
      row.append(done, text, remove, duration);
      cx.bind(row,()=>cx.subtask(item,optionsChecklist,(kind,pos)=>changeStep(item.id,kind,pos),async()=>{
        if(editorDirty('options'))throw Error('Bitte die Aufgabe vor der Umwandlung speichern.');
        if(await cx.convert(optionsTaskId,item)){finishEditor('options');optionsDialog.close();}
      }));
      const more=cx.more(row,item.text||'Unteraufgabe');remove.before(more);return row;
    });
    document.querySelector("#options-subtasks").replaceChildren(...rows);
    updateOptionsProgress();
    document.querySelector("#options-add-subtask").disabled = optionsChecklist.length >= 1000;
  }
  function closeTaskOptions() { if (!app.saving) requestEditorClose("options"); }

  async function saveTaskOptions(openTimer = false) {
    if (editorSessions.get("options")?.pending) return;
    if (!app.canChangeFile() || app.hasPendingDraft()) return;
    const title = document.querySelector("#options-title");
    title.setCustomValidity(title.value.trim() ? "" : "Bitte einen Titel eingeben.");
    optionsNewProject.setCustomValidity(optionsProject.value === "new" && !optionsNewProject.value.trim()
      ? "Bitte einen Projektnamen eingeben." : "");
    document.querySelectorAll("#options-subtasks input[type=text]").forEach(input => input.setCustomValidity(input.value.trim() ? "" : "Bitte eine Unteraufgabe eingeben oder die leere Zeile entfernen."));
    if (!optionsForm.reportValidity()) return;
    const details = { completed: document.querySelector("#options-status").value === "done", title: title.value.trim(), dueDate: document.querySelector("#options-due").value,
      plannedDate: document.querySelector("#options-planned").value, description: document.querySelector("#options-notes").value,
      checklist: optionsChecklist.map(item => ({ ...item, text: item.text.trim() })),
      progress: Number(document.querySelector("#options-progress").value), progressMode: document.querySelector("#options-progress-mode").value };
    const estimate = document.querySelector("#options-estimate");
    if (!estimate.readOnly && (estimate.value || optionsExpected.estimate !== undefined)) details.estimate = Number(estimate.value);
    const project = optionsProject.value;
    if (project === "new") details.project = optionsNewProject.value.trim();
    else if (app.hasDocument) details.projectId = project.slice(3);
    else details.project = project.slice(5);
    const errorOutput = document.querySelector("#options-error"); errorOutput.hidden = true;
    try {
      details.taskType = document.querySelector("#options-type").value;
      details.repeatRule = readRepeatControls("options", optionsExpected.repeatRule);
    } catch (error) { errorOutput.textContent = error.message; errorOutput.hidden = false; return; }
    app.beginTaskSave(); app.updateFileStatus();
    const controls = [...optionsForm.querySelectorAll("button, input, textarea, select")];
    controls.forEach(control => { control.disabled = true; });
    let saved = false;
    try {
      await app.persistTaskDetails(optionsTaskId, optionsExpected, details);
      app.updateProjectOptions();
      app.refreshTasks(); finishEditor("options"); optionsDialog.close(); saved = true;
    } catch (error) {
      errorOutput.textContent = error.message || "Speichern fehlgeschlagen. Deine Eingaben bleiben erhalten."; errorOutput.hidden = false;
    } finally {
      app.endTaskSave(); controls.forEach(control => { control.disabled = false; });
      updateOptionsNewProject();
      updateOptionsProgress();
      updateRepeatControls("options");
      document.querySelector("#options-add-subtask").disabled = optionsChecklist.length >= 1000;
      app.updateFileStatus();
    }
    if (saved && openTimer) views.timer.openForTask(optionsTaskId);
    else if (saved) [...document.querySelectorAll(".task-open")].find(button => button.dataset.taskId === optionsTaskId && button.getClientRects().length)?.focus({ preventScroll: true });
  }

  async function moveEditorTaskToTrash() {
    if (!optionsDialog.open || !app.canChangeFile() || app.hasPendingDraft()) return;
    const id = optionsTaskId;
    const discardWarning = editorDirty("options") ? " Ungespeicherte Eingaben in diesem Formular werden dabei verworfen. Bereits gespeicherte Inhalte bleiben erhalten." : " Anmerkungen, Unteraufgaben und erfasste Zeiten bleiben erhalten.";
    if (!window.confirm(`„${optionsExpected.title}“ in den Papierkorb verschieben?` + discardWarning)) return;
    const errorOutput = document.querySelector("#options-error");
    errorOutput.hidden = true;
    const controls = [...optionsForm.querySelectorAll("button, input, textarea, select")];
    const previousDisabled = controls.map(control => control.disabled);
    controls.forEach(control => { control.disabled = true; });
    app.beginTaskSave();
    app.updateFileStatus();
    try {
      await app.trashTask(id, optionsTaskSnapshot);
      app.updateProjectOptions();
      app.refreshTasks();
      finishEditor("options"); optionsDialog.close();
    } catch (error) {
      errorOutput.textContent = error.message || "Die Aufgabe konnte nicht gelöscht werden.";
      errorOutput.hidden = false;
    } finally {
      app.endTaskSave();
      controls.forEach((control, index) => { control.disabled = previousDisabled[index]; });
      app.updateFileStatus();
    }
  }

  function updateOptionsProgress() {
    const modeSelect = document.querySelector("#options-progress-mode");
    modeSelect.disabled = optionsChecklist.length > 0;
    if (optionsChecklist.length) modeSelect.value = "checklist";
    const mode = modeSelect.value;
    const input = document.querySelector("#options-progress");
    input.disabled = mode === "checklist";
    const task = { title: document.querySelector("#options-title").value || "Aufgabe", completed: optionsCompleted,
      progressMode: mode, progress: Number(input.value), checklist: optionsChecklist };
    document.querySelector("#options-progress-preview").replaceChildren(views.home.createTaskProgress(task, { detailed: true }));
  }

  const editorSessions = new Map();
  let closingEditor = null;
  function editorElements(prefix) {
    return { form: document.querySelector(prefix === "options" ? "#task-options-form" : "#task-form"), dialog: document.querySelector(prefix === "options" ? "#task-options" : "#task-dialog"), notice: document.querySelector(`#${prefix}-editor-draft`) };
  }
  function editorInput(prefix) {
    const { form } = editorElements(prefix);
    return { controls: [...form.querySelectorAll("input[id], select[id], textarea[id]")].map(input => ({ id: input.id, value: input.value, checked: input.checked, label: input.tagName === "SELECT" ? input.selectedOptions[0]?.textContent : undefined })),
      ...(prefix === "options" ? { checklist: structuredClone(optionsChecklist) } : {templateSteps:structuredClone(templateSteps)}) };
  }
  function editorDirty(prefix) {
    const session = editorSessions.get(prefix);
    return !!session && editorElements(prefix).dialog.open && !trackerMerge.equal(editorInput(prefix), session.initial);
  }
  function persistEditor(prefix) {
    const session = editorSessions.get(prefix);
    if (!session || session.pending || !editorElements(prefix).dialog.open) return true;
    try {
      if (localStorage.getItem(session.key) !== session.stored) throw new Error("Concurrent draft");
      if (!editorDirty(prefix)) { localStorage.removeItem(session.key); session.stored = null; return true; }
      const text = JSON.stringify({ version: 1, input: editorInput(prefix), expected: session.expected });
      localStorage.setItem(session.key, text); session.stored = text;
      return true;
    } catch {
      const notice = editorElements(prefix).notice; notice.hidden = false;
      notice.textContent = "Der Entwurf konnte nicht gesichert werden oder wurde in einem anderen Fenster geändert. Deine Eingaben bleiben hier. Bitte speichere die Aufgabe, bevor du diese Seite verlässt.";
      return false;
    }
  }
  function finishEditor(prefix) {
    const session = editorSessions.get(prefix);
    if (session) { try { if (localStorage.getItem(session.key) === session.stored) localStorage.removeItem(session.key); } catch {} }
    editorSessions.delete(prefix);
  }
  function lockEditorDraft(prefix, locked) {
    const session = editorSessions.get(prefix), { form, notice } = editorElements(prefix);
    if (locked) {
      session.locked = [...form.querySelectorAll("input, select, textarea, button")].filter(c => !notice.contains(c) && !["options-close", "options-cancel", "close-task", "cancel-task"].includes(c.id)).map(c => [c, c.disabled]);
      session.locked.forEach(([c]) => { c.disabled = true; });
    } else { session.locked?.forEach(([c, disabled]) => { c.disabled = disabled; }); session.locked = null; }
  }
  function beginEditor(prefix) {
    const { notice } = editorElements(prefix);
    const source = app.editorDraftScope();
    const key = "tasktracker-sb-editor-v1:" + JSON.stringify([...source, prefix, prefix === "options" ? optionsTaskId : "new"]);
    const session = { key, initial: editorInput(prefix), expected: prefix === "options" ? structuredClone(optionsExpected) : null, pending: false, stored: null };
    editorSessions.set(prefix, session); notice.hidden = true; notice.replaceChildren();
    let saved;
    try { session.stored = localStorage.getItem(key); saved = JSON.parse(session.stored); } catch { return; }
    if (!saved || saved.version !== 1 || !Array.isArray(saved.input?.controls) || prefix === "options" && (!Array.isArray(saved.input.checklist) || !taskDetails.valid({ checklist: saved.input.checklist }))) return;
    session.pending = true;
    notice.hidden = false;
    const message = document.createElement("p"); message.textContent = "Für diese Aufgabe liegt ein Bearbeitungsentwurf vor. Er wurde noch nicht in die Aufgabe übernommen.";
    const restore = document.createElement("button"); restore.type = "button"; restore.className = "button"; restore.textContent = "Entwurf laden";
    const discard = document.createElement("button"); discard.type = "button"; discard.className = "button"; discard.textContent = "Entwurf verwerfen";
    restore.addEventListener("click", () => {
      if (!trackerMerge.equal(session.expected, saved.expected) && !window.confirm("Die Aufgabe wurde seit diesem Entwurf geändert. Beim Laden werden die Felder im Formular durch deine früheren Eingaben ersetzt. Prüfe insbesondere Projekt, Termine und Notizen vor dem Speichern. Entwurf trotzdem laden?")) return;
      lockEditorDraft(prefix, false);
      for (const value of saved.input.controls) {
        if (!value || typeof value.id !== "string") continue;
        const input = document.getElementById(value.id);
        if (!input || !editorElements(prefix).form.contains(input) || typeof value.value !== "string") continue;
        if (input.tagName === "SELECT" && ![...input.options].some(o => o.value === value.value)) input.add(new Option(value.label || value.value, value.value));
        input.value = value.value; if (typeof value.checked === "boolean") input.checked = value.checked;
      }
      if (prefix === "options") {
        optionsChecklist = structuredClone(saved.input.checklist); optionsCompleted = document.querySelector("#options-status").value === "done";
        renderOptionsChecklist(); updateOptionsNewProject();
      }
      if (prefix === "task") {
        templateSteps=Array.isArray(saved.input.templateSteps)&&taskDetails.valid({checklist:saved.input.templateSteps})?structuredClone(saved.input.templateSteps):[];
        updateTaskNewProject();
      }
      updateRepeatControls(prefix); session.pending = false; notice.hidden = true; persistEditor(prefix);
    });
    discard.addEventListener("click", () => { try { if (localStorage.getItem(key) !== session.stored) throw new Error(); localStorage.removeItem(key); session.stored = null; session.pending = false; lockEditorDraft(prefix, false); notice.hidden = true; } catch { message.textContent = "Entwurf wurde in einem anderen Fenster geändert oder konnte nicht entfernt werden. Bitte erneut öffnen."; } });
    notice.append(message, restore, discard);
    lockEditorDraft(prefix, true);
  }
  function requestEditorClose(prefix) {
    if (!editorDirty(prefix)) { lockEditorDraft(prefix, false); editorElements(prefix).dialog.close(); editorSessions.delete(prefix); return; }
    persistEditor(prefix); closingEditor = prefix; document.querySelector("#editor-close-dialog").showModal();
  }

  function initTaskEditor() {
    taskProject.addEventListener("change", updateTaskNewProject);
    taskNewProject.addEventListener("input", () => taskNewProject.setCustomValidity(""));
    setupRepeatControls("task");
    setupRepeatControls("options");

    document.querySelector('#new-task').addEventListener('click',()=>openNewTask(views.home.projectDefaults() || {}));
    document.querySelector("#close-task").addEventListener("click", closeTaskDialog);
    document.querySelector("#cancel-task").addEventListener("click", closeTaskDialog);
    taskDialog.addEventListener("cancel", event => { event.preventDefault(); closeTaskDialog(); });
    taskTitle.addEventListener("input", () => taskTitle.setCustomValidity(""));
    taskForm.addEventListener("submit", submitNewTask);

    window.addEventListener("resize", scheduleTaskEditorViewport);
    window.visualViewport?.addEventListener("resize", scheduleTaskEditorViewport);
    window.visualViewport?.addEventListener("scroll", scheduleTaskEditorViewport);
    optionsActions.addEventListener("toggle", () => { optionsActionsPanel.inert = !optionsActions.open; });
    optionsDialog.addEventListener("keydown", event => {
      if (event.key === "Escape" && optionsActions.open) {
        event.preventDefault(); event.stopPropagation(); closeOptionsActions(true);
      }
    });
    optionsActions.addEventListener("click", event => { if (event.target.closest("button")) closeOptionsActions(true); });
    optionsDialog.addEventListener("pointerdown", event => { if (!optionsActions.contains(event.target)) closeOptionsActions(); });
    optionsDialog.addEventListener("close", () => closeOptionsActions());
    optionsForm.addEventListener('invalid', event => {
      const details = event.target.closest('details');
      if (details) {
        details.open = true;
        event.target.closest('details > [inert]')?.removeAttribute('inert');
      }
    }, true);

    optionsProject.addEventListener("change", updateOptionsNewProject);
    optionsNewProject.addEventListener("input", () => optionsNewProject.setCustomValidity(""));
    document.querySelector("#options-close").addEventListener("click", closeTaskOptions);
    document.querySelector("#options-cancel").addEventListener("click", closeTaskOptions);
    optionsDialog.addEventListener("cancel", e => { e.preventDefault(); closeTaskOptions(); });
    document.querySelector("#options-title").addEventListener("input", e => e.target.setCustomValidity(""));
    document.querySelector("#options-status").addEventListener("change", event => {
      optionsCompleted = event.target.value === "done";
      document.querySelector("#options-timer").textContent = optionsCompleted ? "Speichern & Zeiten ansehen" : "Speichern & Zeit erfassen";
      updateOptionsProgress();
    });
    document.querySelector("#options-add-subtask").addEventListener("click", () => {
      if (optionsChecklist.length >= 1000) return;
      optionsChecklist.push({ id: crypto.randomUUID(), text: "", done: false }); renderOptionsChecklist();
      document.querySelectorAll("#options-subtasks input[type=text]").item(optionsChecklist.length - 1).focus();
    });
    optionsForm.addEventListener("submit", event => { event.preventDefault(); saveTaskOptions(); });
    document.querySelector("#options-timer").addEventListener("click", () => saveTaskOptions(true));
    document.querySelector("#options-delete").addEventListener("click", moveEditorTaskToTrash);
    document.querySelector("#options-progress-mode").addEventListener("change", updateOptionsProgress);
    document.querySelector("#options-progress").addEventListener("input", updateOptionsProgress);

    for (const prefix of ["task", "options"]) {
      const { form } = editorElements(prefix);
      for (const type of ["input", "change", "click"]) form.addEventListener(type, () => { setTimeout(() => persistEditor(prefix), 0); });
    }
    document.querySelector("#editor-continue").addEventListener("click", () => document.querySelector("#editor-close-dialog").close());
    document.querySelector("#editor-discard").addEventListener("click", () => {
      if (!closingEditor) return;
      finishEditor(closingEditor); editorElements(closingEditor).dialog.close(); document.querySelector("#editor-close-dialog").close();
    });
    document.querySelector("#editor-keep").addEventListener("click", () => {
      if (!closingEditor || !persistEditor(closingEditor)) return;
      editorElements(closingEditor).dialog.close(); editorSessions.delete(closingEditor); document.querySelector("#editor-close-dialog").close();
    });
    window.addEventListener("beforeunload", () => { persistEditor("task"); persistEditor("options"); });
  }

  return Object.freeze({
    init: initTaskEditor, openTask: openTaskOptions, openChecklist,
    newTask:openNewTask, step,
    createTaskButton: createTaskOptionsButton, bindTaskRow: bindTaskOptionsRow,
    updateProjectOptions: updateTaskProjectOptions,
    isOpen: () => taskDialog.open || optionsDialog.open,
    hasUnsavedInput: () => editorDirty("task") || editorDirty("options"),
    persistDrafts: () => persistEditor("task") && persistEditor("options")
  });
}

"use strict";

function createHomeView(app, views) {
  let selectedProjectKey = "";
  const filterForm = document.querySelector("#task-filters");
  const homeGrid = document.querySelector(".home-grid");
  const homeSections = [...homeGrid.children];
  const homeColumns = [document.createElement("div"), document.createElement("div")];
  let homeColumnArrangement = "";
  function updateHomeColumns() {
    if (!homeGrid.getClientRects().length) return;
    const wide = getComputedStyle(homeGrid).gridTemplateColumns.split(" ").length === 2;
    const visible = homeSections.filter(section => !section.hidden);
    const arrangement = JSON.stringify([wide, ...visible.map(section => section.getAttribute("aria-labelledby"))]);
    if (arrangement === homeColumnArrangement) return;
    homeColumnArrangement = arrangement;
    if (wide) {
      homeColumns.forEach((column, index) => column.replaceChildren(...visible.filter((_, position) => position % 2 === index)));
      homeColumns[0].append(...homeSections.filter(section => section.hidden));
      homeGrid.replaceChildren(...homeColumns);
    } else homeGrid.replaceChildren(...homeSections);
  }

  const filterSearch = document.querySelector("#filter-search");
  const filterStatus = document.querySelector("#filter-status");
  const viewStatusFilters = { home: "open", week: "all" };
  const filterDue = document.querySelector("#filter-due");
  const filterPlanned = document.querySelector("#filter-planned");
  const filterToggle = document.querySelector("#filter-toggle");
  const searchToggle = document.querySelector("#search-toggle");
  const filterOptions = document.querySelector("#filter-options");
  const searchField = document.querySelector("#filter-search-field");
  const compactFilters = window.matchMedia("(max-width: 760px)");

  function updateFilterInteractivity() {
    const headingFilters = app.view === "home" || app.view === "week";
    filterOptions.inert = (headingFilters || compactFilters.matches) && !filterForm.classList.contains("filters-expanded");
    searchField.inert = headingFilters && !filterForm.classList.contains("search-expanded");
  }

  function updateSearchToggle() {
    const expanded = filterForm.classList.contains("search-expanded");
    const query = filterSearch.value.trim();
    searchToggle.setAttribute("aria-expanded", String(expanded));
    searchToggle.classList.toggle("has-query", !!query);
    const label = (expanded ? "Suche schließen" : "Suche öffnen") + (query ? ` (aktiv: ${query})` : "");
    searchToggle.setAttribute("aria-label", label); searchToggle.title = label;
    updateFilterInteractivity();
  }
  const filterSection = filterForm.closest(".filters");
  const filterPosition = document.createComment("Aufgabenfilter");

  function updateTaskFiltersForView() {
    if (["home", "week"].includes(app.view)) document.querySelector(".heading-controls").insertBefore(filterSection, document.querySelector("#new-task"));
    else filterPosition.after(filterSection);
    filterStatus.value = viewStatusFilters[app.view] || "open";
    for (const input of [filterStatus, filterDue, filterPlanned]) input.closest("label").hidden = app.view === "trash";
    filterSection.hidden = ["time", "settings", "today", "stats", "notes", "project"].includes(app.view);
    updateFilterInteractivity();
  }

  function projectKey(task) {
    return task.projectId ? `id:${task.projectId}` : `name:${(task.project || "").trim()}`;
  }

  function projectSortOrder() {
    return new Map(app.projectOrder().map((key, index) => [key, index]));
  }

  function compareProjectEntries([aKey, a], [bKey, b], order) {
    if (aKey === bKey) return 0;
    const difference = (order.get(aKey) ?? Infinity) - (order.get(bKey) ?? Infinity);
    if (difference && !Number.isNaN(difference)) return difference;
    if (aKey === "name:") return 1;
    if (bKey === "name:") return -1;
    return a.localeCompare(b, "de");
  }

  function projectMenuEntries() {
    const order = projectSortOrder();
    const projects = new Map([...app.projectLabels()].map(([id, name]) => [`id:${id}`, name]));
    for (const task of app.localTasks) {
      const key = projectKey(task);
      if (!projects.has(key)) projects.set(key, (task.project || "").trim() || "Ohne Projekt");
    }
    return [...projects].sort((a, b) => compareProjectEntries(a, b, order));
  }

  let projectPage;
  function openProjectPage(key) {
    const scope = app.trackerGroups().find(group => group.active)?.scope;
    if (app.view === 'project' && history.state?.key === key && history.state.scope === scope) return;
    history.pushState({key, scope}, '', '#projekt');
    updateView();
    document.querySelector('.page').scrollTop = 0;
  }

  function refreshProject() {
    const {key, scope} = history.state || {};
    const tracker = app.trackerGroups().find(group => group.active);
    const name = app.view === 'project' && app.loaded && key && tracker?.scope === scope
      ? projectMenuEntries().find(([id]) => id === key)?.[1] : '';
    if (projectPage && (!name || projectPage.key !== key || projectPage.scope !== scope || projectPage.name !== name)) {
      projectPage.stop();
      projectPage = null;
    }
    if (app.view !== 'project') return;
    const title = name || (app.loaded ? 'Projekt nicht verfügbar' : 'Projekt');
    const heading = document.querySelector('#welcome-title');
    if (heading.textContent !== title) heading.textContent = title;
    document.title = title + ' · tasktracker';
    document.querySelector('#new-task').hidden = !name;
    if (!name) return;
    if (!projectPage) {
      projectPage = createProjectPage(key, name, tracker);
      heading.focus({preventScroll:true, focusVisible:false});
    }
    projectPage.render();
  }

  function createProjectPage(key, name, tracker) {
    const page = document.createElement('section');
    page.id = 'project-overview';
    page.setAttribute('aria-labelledby','welcome-title');
    document.querySelector('.welcome').after(page);
    const content = page.attachShadow({mode:'open'});
    content.innerHTML = `
      <style>
        :host {display:block;container-type:inline-size;overflow-wrap:anywhere}
        * {box-sizing:border-box}
        .layout {display:grid;grid-template-columns:minmax(0,1.65fr) minmax(320px,1fr);gap:20px;align-items:start}
        aside {display:grid;gap:20px;min-width:0}
        section {background:var(--surface);border:1px solid var(--border);border-radius:18px;min-width:0}
        header,.line,.metric,summary {display:flex;align-items:center;gap:12px}
        header {padding:18px 22px;min-height:72px}
        h2 {margin:0;font-size:18px;letter-spacing:-.4px;font-weight:650;flex:1}
        svg {width:21px;height:21px;color:var(--accent);flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
        button,summary {font:inherit;color:inherit;cursor:pointer;background:none;border:0;text-align:left}
        button:hover,summary:hover {background:var(--hover)}
        button:focus-visible,summary:focus-visible {outline:2px solid var(--accent);outline-offset:-3px}
        header button {font-size:14px;font-weight:600;color:var(--accent);border-radius:10px;padding:8px 12px;background:var(--accent-soft)}
        .line {width:100%;padding:14px 22px;border-top:1px solid var(--border);font-weight:500;min-height:54px}
        .line:last-child {border-radius:0 0 17px 17px}
        .line span {flex:1;min-width:0}
        small,summary,p,.metric {font-size:14px;color:var(--muted)}
        small {font-variant-numeric:tabular-nums;white-space:nowrap}
        .metric {justify-content:space-between;margin:0 22px 10px}
        strong {color:var(--accent);font-weight:650;font-variant-numeric:tabular-nums}
        .track {background:var(--surface-alt);height:7px;border-radius:6px;overflow:hidden;margin:0 22px 22px}
        .track div {height:100%;background:var(--accent);border-radius:inherit}
        .dot {width:16px;height:16px;border:1.6px solid var(--control-border);border-radius:50%;flex:none}
        #done .line {color:var(--muted)}
        #done .dot {background:var(--accent-soft);border-color:transparent;color:var(--accent);font-size:12px;display:grid;place-content:center}
        summary {border-top:1px solid var(--border);padding:15px 22px;font-weight:600}
        summary::before {content:'›';font-size:19px;line-height:1}
        details[open] summary::before {transform:rotate(90deg)}
        p {margin:0;padding:0 22px 20px}
        #times .line {font-size:14px;font-weight:400}
        #times small {color:var(--text);font-weight:600}
        @container (max-width:740px) {
          .layout,aside {grid-template-columns:minmax(0,1fr);gap:14px}
          header,.line,summary {padding:14px 16px;gap:9px}
          header {min-height:62px}
          h2 {font-size:16px}
          .line {font-size:15px}
          .metric,.track {margin-inline:16px}
          p {padding:0 16px 16px}
          header button {padding:8px}
        }
      </style>
      <div class="layout">
        <section>
          <header><svg viewBox="0 0 24 24"><path d="M3 6l2 2 4-5M12 6h9M3 16l2 2 4-5M12 16h9"/></svg><h2>Aufgaben</h2></header>
          <div class="metric"><span id="progress"></span><strong id="percent"></strong></div>
          <div class="track"><div></div></div>
          <div id="todo"></div>
          <details><summary></summary><div id="done"></div></details>
        </section>
        <aside>
          <section><header><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><h2>Zeiten</h2><strong></strong></header><div id="times"></div></section>
          <section><header><svg viewBox="0 0 24 24"><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8M9 15l1-4 9-9 3 3-9 9z"/></svg><h2>Notizen</h2><button>+ Notiz</button></header><div id="notes"></div></section>
          <section><header><svg viewBox="0 0 24 24"><path d="M5 2h9l5 5v15H5zM14 2v6h5M9 12h6M9 16h6"/></svg><h2>Dokumente</h2><button>+ Textdokument</button></header><div id="docs"></div></section>
        </aside>
      </div>`;
    const get = selector => content.querySelector(selector);
    const [write, type] = content.querySelectorAll('button');
    function empty(list, message) {
      if (list.childElementCount) return;
      const hint = document.createElement('p');
      hint.textContent = message;
      list.append(hint);
    }
    function row(list, title, detail, action) {
      const button = document.createElement('button');
      button.className = 'line';
      if (list.id === 'todo' || list.id === 'done') {
        const dot = document.createElement('i');
        dot.className = 'dot';
        dot.setAttribute('aria-hidden','true');
        if (list.id === 'done') dot.textContent = '✓';
        button.append(dot);
      }
      const label = document.createElement('span');
      label.textContent = title;
      button.append(label);
      if (detail) {
        const info = document.createElement('small');
        info.textContent = detail;
        button.append(info);
      }
      button.onclick = action;
      list.append(button);
    }
    function render() {
      const tasks = app.localTasks.filter(task => !task.deletedAt && projectKey(task) === key);
      const date = task => task.dueDate || task.plannedDate || '';
      tasks.sort((a,b) => (date(a)||'9999').localeCompare(date(b)||'9999'));
      const todo = get('#todo'), done = get('#done'), times = get('#times');
      for (const list of [todo, done, times]) list.replaceChildren();
      let total = 0;
      for (const task of tasks) {
        const edit = () => views.editor.openTask(task.id);
        const day = date(task);
        row(task.completed ? done : todo, task.title, day && day.split('-').reverse().join('.'), edit);
        const ms = task.timeTracking ? views.timer.recordedWork(task.timeTracking) : 0;
        if (ms > 0) {
          total += ms;
          row(times, task.title, views.timer.formatTime(ms), edit);
        }
      }
      const count = done.childElementCount;
      const percent = tasks.length ? Math.round(100 * count / tasks.length) + '%' : '0%';
      get('#progress').textContent = count + ' von ' + tasks.length + ' erledigt';
      get('#percent').textContent = percent;
      get('.track div').style.width = percent;
      get('details').hidden = !count;
      get('summary').textContent = 'Erledigt (' + count + ')';
      get('aside strong').textContent = views.timer.formatTime(total);
      empty(todo, 'Keine offenen Aufgaben');
      empty(times, 'Keine Zeit erfasst');
    }
    const unsubscribe = views.notes.projectLibrary(key, name, write, type, items => {
      const notes = get('#notes'), docs = get('#docs');
      notes.replaceChildren();
      docs.replaceChildren();
      for (const item of items) row(item.text ? docs : notes, item.title, '', item.open);
      empty(notes, 'Noch keine Notizen');
      empty(docs, 'Noch keine Dokumente');
    });
    return {key, scope:tracker.scope, name, space:tracker.id, render, stop() {
      unsubscribe();
      page.remove();
    }};
  }

  let lastTrackerScope;
  // Favorites refer to the original project and never change the tracker's order.
  const pinKey = (group,key) => "tasktracker-nav-pin:" + JSON.stringify([group.scope,key]);
  const sessionPins = new Map();
  function pinned(group,key) {
    const id = pinKey(group,key);
    if (sessionPins.has(id)) return sessionPins.get(id);
    try { return localStorage.getItem(id) === "1"; } catch { return false; }
  }
  function savePin(group,key,enabled) {
    const id = pinKey(group,key);
    sessionPins.set(id,enabled);
    try { if (enabled) localStorage.setItem(id,"1"); else localStorage.removeItem(id); } catch {}
  }
  function togglePin(group,key) {
    const enabled = !pinned(group,key);
    savePin(group,key,enabled);
    renderProjectMenu();
    const button = [...document.querySelectorAll(enabled ? ".nav-pin" : "#project-menu [data-project-key]")].find(node =>
      node.tagName === "BUTTON" && node.dataset.projectKey === key && node.closest("[data-tracker]")?.dataset.tracker === group.id);
    button?.focus({focusVisible:false});
  }
  function badge(node,count) {
    node.hidden = !count;
    node.textContent = count > 99 ? "99+" : String(count || "");
    node.title = count === 1 ? "1 offene Aufgabe" : count + " offene Aufgaben";
  }
  function updateNavCounts(now) {
    const today = app.localDateKey(now);
    let due = 0;
    for (const t of app.tasks) {
      if (!t.deletedAt && !t.completed && (t.plannedDate === today || t.dueDate === today)) due++;
    }
    const daily = document.getElementById("nav-today-count");
    badge(daily, due);
    daily.parentElement.setAttribute("aria-label", due ? "Heute, " + daily.title : "Heute");
    const counts = new Map();
    function collect(id,tasks) {
      const byProject = new Map();
      for (const t of tasks) {
        if (t.completed || t.deletedAt) continue;
        const key = projectKey(t);
        byProject.set(key, (byProject.get(key) || 0) + 1);
      }
      counts.set(id,byProject);
    }
    const current = document.querySelector("#project-menu .is-current");
    if (current) collect(current.dataset.tracker, app.localTasks);
    for (const source of app.taskScope.sources()) if (!source.current) collect(source.id,source.tasks);
    document.querySelectorAll(".nav-project-count").forEach(node => {
      const button = node.parentElement;
      const n = counts.get(button.closest("[data-tracker]").dataset.tracker)?.get(button.dataset.projectKey);
      badge(node,n);
      button.setAttribute("aria-label", button.title + (n ? ", " + node.title : ""));
    });
  }
  function addNavCount(button) {
    const counter = document.createElement("span");
    counter.className = "nav-count nav-project-count";
    counter.hidden = true;
    button.append(counter);
  }
  function renderProjectMenu() {
    const groups = app.trackerGroups();
    const current = groups.find(group => group.active);
    if (lastTrackerScope !== current?.scope) selectedProjectKey = "";
    lastTrackerScope = current?.scope;
    const entries = projectMenuEntries();
    if (!entries.some(([key]) => key === selectedProjectKey)) selectedProjectKey = "";
    const menu = document.getElementById('project-menu');
    const pins = document.getElementById("nav-pins");
    const favorites = [];
    const scroll = menu.closest('.menu-content');
    const top = scroll.scrollTop;
    const focused = menu.contains(document.activeElement) ? document.activeElement.getAttribute('aria-controls') : null;

    async function select(key) {
      if (key) {
        await app.closeMobileMenu();
        const project = projectMenuEntries().find(([id]) => id === key);
        if (project) openProjectPage(key);
        return;
      }
      app.taskScope.chooseOne();
      if (app.view === "notes") { app.closeMobileMenu(); views.notes.forProject(key, projectMenuEntries().find(([id]) => id === key)?.[1]); return; }
      if (app.view === "stats") { views.stats.selectProject(key); app.closeMobileMenu(); return; }
      selectedProjectKey = projectMenuEntries().some(([id]) => id === key) ? key : "";
      if (["today", "time", "settings", "trash", "project"].includes(app.view)) location.hash = "#aufgaben";
      app.refreshTasks();
      updateProjectSelection();
      app.closeMobileMenu();
    }
    function entry(group, key, name, childName) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = group.active ? "project-menu-button" : "inactive-project";
      button.dataset.projectKey = key;
      button.textContent = childName || name;
      button.title = name;
      button.setAttribute('aria-label', name);
      button.dataset.fullLabel = name;
      if (key) addNavCount(button);
      button.addEventListener("click", () => {
        if (group.active) select(key);
        else app.switchSidebarTracker(group, key, select);
      });
      const row = document.createElement("div");
      row.className = "tracker-item";
      if (group.active && key) {
        row.classList.add('project-menu-row');
        row.dataset.projectKey = key;
        const grip = document.createElement("button"); grip.type = "button"; grip.className = "project-drag-handle";
        grip.textContent = "⠿";
        grip.setAttribute("aria-label", name + " verschieben");
        grip.title = "Ziehen oder mit den Pfeiltasten verschieben";
        grip.disabled = !app.canChangeFile() || app.hasPendingDraft();
        bindProjectDrag(grip, row, key);

        row.append(grip);
      }
      row.append(button);
      if (key) {
        cx.bind(button,()=>cx.projectMenu(key,group));
        cx.more(button,name,row);
        if (pinned(group,key)) {
          const pin = document.createElement("button");
          pin.type = "button";
          pin.className = "menu-link nav-pin";
          pin.dataset.projectKey = key;
          pin.dataset.tracker = group.id;
          pin.title = groups.length > 1 ? name + " · " + group.title : name;
          const label = document.createElement("span");
          label.textContent = name;
          if (groups.length > 1) {
            const tracker = document.createElement("small");
            tracker.textContent = group.title;
            label.append(tracker);
          }
          pin.append(cx.icon("star"), label);
          addNavCount(pin);
          pin.onclick = () => button.click();
          cx.bind(pin,()=>cx.projectMenu(key,group));
          const item = document.createElement("div");
          item.className = "nav-pin-row";
          item.append(pin);
          cx.more(pin,name,item);
          favorites.push(item);
        }
      }
      return row;
    }

    const sections = groups.map((group,index) => {
      const section = document.createElement('section');
      section.className = 'tracker-group';
      section.dataset.tracker = group.id;
      section.classList.toggle('is-current', group.active);
      const head = document.createElement('div');
      head.className = 'tracker-heading';
      const body = document.createElement('div');
      body.className = 'tracker-branches';
      body.id = 'tracker-branches-' + index;
      const title = document.createElement('button');
      title.type = 'button';
      title.className = 'tracker-title';
      title.textContent = group.title;
      title.setAttribute('aria-label', group.title + ' öffnen · ' + group.label);
      if (group.active) title.setAttribute('aria-current', 'true');
      title.addEventListener('click', () => group.active ? select("") : app.switchSidebarTracker(group, "", select));
      const kind = document.createElement('small');
      kind.textContent = group.label;
      title.append(kind);
      head.append(disclosure(group.scope, '', group.title, body),title);
      cx.bind(title,()=>cx.tracker(group));cx.more(title,group.title,head);
      section.append(head,body);
      const rows = group.active ? entries : group.projects.map(p => ['id:' + p.id, p.name]);
      const byId = new Map(group.projects.map(p => ['id:' + p.id,p]));
      const children = new Map();
      for (const [key,label] of rows) {
        const parent = byId.get(key)?.parentId;
        const branch = parent && byId.has('id:' + parent) ? 'id:' + parent : '';
        if (!children.has(branch)) children.set(branch,[]);
        children.get(branch).push([key,label]);
      }
      body.append(entry(group,'','Alle Projekte'));
      let next = 0;
      const visited = new Set();
      function appendBranch(parent, container) {
        for (const [key,label] of children.get(parent) || []) {
          if (visited.has(key)) continue;
          visited.add(key);
          const row = entry(group,key,label,byId.get(key)?.name);
          container.append(row);
          if (!children.has(key)) continue;
          const branch = document.createElement('div');
          branch.className = 'project-branch';
          branch.id = body.id + '-' + ++next;
          row.prepend(disclosure(group.scope,key,label,branch));
          container.append(branch);
          appendBranch(key,branch);
        }
      }
      appendBranch('',body);
      return section;
    });
    pins.replaceChildren(...favorites);
    pins.parentElement.hidden = favorites.length === 0;
    menu.replaceChildren(...sections);
    updateNavCounts(new Date());
    if (focused) menu.querySelector('[aria-controls="' + CSS.escape(focused) + '"]')?.focus({ preventScroll: true });
    scroll.scrollTop = top;
    updateProjectSelection();
  }

  function bindProjectMenu(element,key,week) {
    if(!key)return;
    element.dataset.projectKey=key;
    cx.bind(element,()=>cx.projectMenu(key,undefined,week),element.tagName==='TH');
  }
  async function changeProject(key, label, remove) {
    if (!app.canChangeFile() || app.hasPendingDraft() || app.taskScope.active()) return;
    if (!projectMenuEntries().some(([id, title]) => id === key && title === label)) return;
    if (fileDocument?.sharedProjectId || (remove && cloudLink && cloudSpaces?.some(s=>s.owner_id===cloudLink.owner&&s.shared_key===key.slice(3)))) throw Error('Verknüpftes Projekt kann nicht gelöscht werden.');
    const current = key.startsWith("id:") ? fileDocument.projects.find(p => p.id === key.slice(3)).name : key.slice(5);
    let name = "";
    if (remove) {
      if (!confirm("Projekt „" + label + "“ löschen? Die Aufgaben bleiben unter „Ohne Projekt“ erhalten.")) return;
    } else {
      name = prompt("Projektname", current)?.trim();
      if (!name || name === current) return;
      if (name.length > 300 || projectMenuEntries().some(([id, title]) => id !== key && title === name)) {
        alert("Bitte wähle einen eindeutigen Projektnamen mit maximal 300 Zeichen.");
        return;
      }
    }
    const replacement = remove ? "" : fileDocument ? key : "name:" + name;
    const order = app.projectOrder().map(item => item === key ? replacement : item).filter(Boolean);
    app.beginTaskSave();
    try {
      if (fileDocument) {
        const next = structuredClone(fileDocument);
        const id = key.slice(3);
        const project = next.projects.find(item => item.id === id);
        next.updatedAt = new Date().toISOString();
        if (remove) {
          next.projects = next.projects.filter(item => item !== project);
          for (const child of next.projects) {
            if (child.parentId === id) child.parentId = project.parentId || "";
          }
          for (const task of next.tasks) {
            if (task.projectId === id) {
              task.projectId = "";
              task.updatedAt = next.updatedAt;
            }
          }
        } else {
          project.name = name;
          project.updatedAt = next.updatedAt;
        }
        next.projectOrder = order;
        trackerFiles.validate(next);
        await saveWorkingDraft(next);
        fileDocument = next;
        tasks = trackerFiles.toTasks(next);
        fileDirty = true;
        fileMessage = "";
      } else {
        const styles = browserProjectStyles.filter(style => !remove || style.name !== current)
          .map(style => style.name === current ? { ...style, name } : style);
        await saveBrowserProject(current, name, order, styles);
        browserProjectOrder = order;
        browserProjectStyles = styles;
        tasks = await taskStorage.load();
      }
      completionUndo = null;
      document.querySelector("#completion-feedback").hidden = true;
      const group = app.trackerGroups().find(g => g.active);
      if (group && replacement !== key && pinned(group,key)) {
        savePin(group,key,false);
        if (replacement) savePin(group,replacement,true);
      }
      if (selectedProjectKey === key) selectedProjectKey = replacement;
      updateProjectOptions();
      app.refreshTasks();
    } catch (error) {
      app.showFileError(error);
    } finally {
      app.endTaskSave();
      app.updateFileStatus();
    }
  }

  async function saveBrowserProject(current, name, order, styles) {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("tasktracker-sb-v1", 2);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(["tasks", "recovery"], "readwrite");
        const store = tx.objectStore("tasks");
        const recovery = tx.objectStore("recovery");
        const rows = store.getAll();
        const oldOrder = recovery.get("project-order");
        const oldStyles = recovery.get("project-styles");
        oldStyles.onsuccess = () => {
          const members = list => list.filter(task => projectKey(task) === "name:" + current).map(task => task.id).sort();
          if (JSON.stringify(members(rows.result)) !== JSON.stringify(members(tasks)) ||
              JSON.stringify(oldOrder.result || []) !== JSON.stringify(browserProjectOrder) ||
              JSON.stringify(oldStyles.result || []) !== JSON.stringify(browserProjectStyles) ||
              (name && rows.result.some(task => projectKey(task) === "name:" + name))) {
            tx.abort();
            return;
          }
          for (const task of rows.result) {
            if (projectKey(task) === "name:" + current) store.put({ ...task, project: name });
          }
          recovery.put(order, "project-order");
          recovery.put(styles, "project-styles");
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || new Error("Projekte wurden parallel geändert. Bitte neu laden."));
      });
    } finally {
      db.close();
    }
  }

  async function reorderProject(source, target, after = false) {
    if (!app.canChangeFile() || app.hasPendingDraft() || source === target) return;
    const keys = projectMenuEntries().map(([key]) => key);
    if (!keys.includes(source) || !keys.includes(target)) return;
    const nextOrder = keys.filter(key => key !== source);
    nextOrder.splice(nextOrder.indexOf(target) + Number(after), 0, source);
    if (JSON.stringify(keys) === JSON.stringify(nextOrder)) return;
    app.beginTaskSave(); app.updateFileStatus();
    try {
      await app.persistProjectOrder(nextOrder);
    } catch (error) { app.showFileError(error); }
    finally {
      app.endTaskSave();
      renderProjectMenu(); app.refreshTasks(); app.updateFileStatus();
      [...document.querySelectorAll(".project-menu-row")].find(row => row.dataset.projectKey === source)?.querySelector(".project-drag-handle").focus({ preventScroll: true });
    }
  }

  function bindProjectDrag(grip, row, key) {
    let drag = null;
    const clear = () => {
      row.classList.remove("is-dragging");
      document.querySelectorAll(".project-drop-before, .project-drop-after").forEach(el => el.classList.remove("project-drop-before", "project-drop-after"));
    };
    grip.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !app.canChangeFile() || app.hasPendingDraft()) return;
      drag = { x: event.clientX, y: event.clientY, target: null, after: false };
      grip.setPointerCapture(event.pointerId);
    });
    grip.addEventListener("pointermove", event => {
      if (!drag || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
      clear(); row.classList.add("is-dragging");
      const area = row.closest(".menu-content");
      const content = getComputedStyle(area).overflowY === "visible" ? area.parentElement : area;
      const bounds = content.getBoundingClientRect();
      if (event.clientY < bounds.top + 36) content.scrollTop -= 12;
      if (event.clientY > bounds.bottom - 36) content.scrollTop += 12;
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest(".project-menu-row");
      drag.target = target && target !== row ? target.dataset.projectKey : null;
      if (drag.target) {
        const rect = target.getBoundingClientRect(); drag.after = event.clientY > rect.top + rect.height / 2;
        target.classList.add(drag.after ? "project-drop-after" : "project-drop-before");
      }
    });
    grip.addEventListener("pointerup", event => {
      const completed = drag; drag = null; clear();
      if (grip.hasPointerCapture(event.pointerId)) grip.releasePointerCapture(event.pointerId);
      if (completed?.target) reorderProject(key, completed.target, completed.after);
    });
    grip.addEventListener("pointercancel", () => { drag = null; clear(); });
    grip.addEventListener("keydown", event => {
      if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const keys = projectMenuEntries().map(([key]) => key);
      const target = keys[keys.indexOf(key) + (event.key === "ArrowUp" ? -1 : 1)];
      if (target) reorderProject(key, target, event.key === "ArrowDown");
    });
  }

  function updateProjectSelection() {
    let selectedName = "";
    document.querySelectorAll(".project-menu-button").forEach(button => {
      const selected = app.view === 'project' ? button.dataset.projectKey === history.state?.key :
        !app.taskScope.active() && button.dataset.projectKey === (app.view === "stats" ? views.stats.project() : selectedProjectKey);
      button.setAttribute("aria-pressed", String(selected));
      if (selected) selectedName = button.dataset.fullLabel;
    });
    const current = document.querySelector("#project-menu .is-current");
    document.querySelectorAll(".nav-pin").forEach(pin => {
      pin.setAttribute("aria-pressed", String(app.view === "project" && current?.dataset.tracker === pin.dataset.tracker && pin.dataset.projectKey === history.state?.key));
    });
    const status = document.querySelector("#project-filter-status");
    status.hidden = !selectedProjectKey;
    status.textContent = selectedProjectKey ? `Projekt: ${selectedName}` : "";
  }

  const homeProjectPreviewKey = "tasktracker-sb-v1-home-project-preview";
  const homePreviewOptions = [0, 1, 2, 3, 5, 10];
  let homeProjectPreview = 1;
  try {
    const saved = localStorage.getItem(homeProjectPreviewKey);
    if (saved !== null && homePreviewOptions.includes(Number(saved))) homeProjectPreview = Number(saved);
  } catch {}
  const homePreviewSelect = document.querySelector("#home-project-preview");
  const expandedHomeProjects = new Set();
  const quickSubtaskExpansion = new Set();
  let quickSubtaskTouchUntil = 0;
  function updateHomeProjectPreview(group, expanded) {
    group.querySelector(".home-project-toggle").setAttribute("aria-expanded", String(expanded));
    const list = group.querySelector(".home-project-tasks");
    list.classList.toggle("project-tasks-panel", homeProjectPreview === 0);
    list.hidden = !expanded && homeProjectPreview === 0;
    list.inert = list.hidden;
    const extra = list.querySelector(".project-task-extra");
    if (extra) {
      extra.hidden = !expanded;
      extra.inert = !expanded;
    }
  }

  function groupHomeTasks(items, now = new Date()) {
    const today = app.localDateKey(now);
    const groups = { today: [], overdue: [], upcoming: [], undated: [] };
    for (const task of items) {
      if (!task || task.deletedAt || task.completed || typeof task.title !== "string" || !task.title.trim()) continue;
      const effectiveDate = task.dueDate || task.plannedDate;
      if (!effectiveDate) { groups.undated.push(task); continue; }
      if (typeof effectiveDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) continue;
      const date = new Date(`${effectiveDate}T12:00:00`);
      if (!Number.isFinite(date.getTime()) || app.localDateKey(date) !== effectiveDate) continue;
      // Show each task once; today's planned work takes precedence.
      const group = task.plannedDate === today || task.dueDate === today
        ? "today" : effectiveDate < today ? "overdue" : "upcoming";
      groups[group].push(task);
    }
    for (const list of Object.values(groups)) {
      list.sort((a, b) => (a.dueDate || a.plannedDate || "").localeCompare(b.dueDate || b.plannedDate || "") || a.title.localeCompare(b.title, "de"));
    }
    return groups;
  }

  function filterHomeTasks(items, filters, now = new Date()) {
    const today = app.localDateKey(now);
    const lastDay = new Date(now);
    lastDay.setDate(lastDay.getDate() + 6);
    const weekEnd = app.localDateKey(lastDay);
    const query = filters.search.trim().toLocaleLowerCase("de");
    function matchesDate(value, selection) {
      if (selection === "all") return true;
      if (selection === "none") return !value;
      if (!value) return false;
      if (selection === "past") return value < today;
      if (selection === "today") return value === today;
      if (selection === "week") return value >= today && value <= weekEnd;
      return false;
    }
    return items.filter(task =>
      (!filters.project || projectKey(task) === filters.project) &&
      task.title.toLocaleLowerCase("de").includes(query) &&
      matchesDate(task.dueDate, filters.due) &&
      matchesDate(task.plannedDate, filters.planned));
  }

  function createCompletionCheckbox(task) {
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox"; checkbox.className = "task-complete";
    checkbox.checked = !!task.completed; checkbox.dataset.taskId = task.id;
    checkbox.disabled = !app.canChangeFile() || app.hasPendingDraft();
    checkbox.setAttribute("aria-label", `„${task.title}“ ${task.completed ? "wieder öffnen" : "als erledigt markieren"}`);
    checkbox.addEventListener("change", () => app.completeTask(task.id, checkbox));
    return checkbox;
  }
  function completionTimestamp(task) {
    return typeof task.completedAt === "string" && Number.isFinite(Date.parse(task.completedAt)) ? Date.parse(task.completedAt) : null;
  }
  function renderCompletedTasks(now) {
    const query = filterSearch.value.trim().toLocaleLowerCase("de");
    const all = app.tasks.filter(task => task.completed && !task.deletedAt);
    const dated = filterHomeTasks(all, { search: "", project: selectedProjectKey, due: filterDue.value, planned: filterPlanned.value }, now);
    const visible = dated.filter(task =>
      [task.title, task.description || "", ...(task.checklist || []).map(item => item?.text || "")].some(text =>
        typeof text === "string" && text.toLocaleLowerCase("de").includes(query)));
    visible.sort((a, b) => (completionTimestamp(b) ?? -Infinity) - (completionTimestamp(a) ?? -Infinity) || a.title.localeCompare(b.title, "de"));
    document.querySelector("#completed-list").replaceChildren(...visible.map(task => {
      const row = document.createElement("li"); row.className = "task-row";
      const summary = document.createElement("div"); summary.className = "task-summary";
      const heading = document.createElement("div"); heading.className = "task-completion-heading";
      const title = views.editor.createTaskButton(task); title.classList.add("task-title");
      heading.append(createCompletionCheckbox(task), title);
      const project = document.createElement("span"); project.className = "task-date"; project.textContent = task.project || "Ohne Projekt";
      summary.append(heading, project);
      const details = document.createElement("div"); details.className = "task-dates";
      const completed = document.createElement("span"); completed.className = "task-date";
      const timestamp = completionTimestamp(task);
      completed.textContent = timestamp === null ? "Abschlussdatum unbekannt" : "Erledigt: " + new Date(timestamp).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
      const total = document.createElement("span"); total.className = "task-date";
      total.textContent = "Arbeitszeit: " + views.timer.formatTime(task.timeTracking?.totalMs || 0);
      details.append(completed, total);
      const time = document.createElement("button"); time.type = "button"; time.className = "button task-time-button"; time.textContent = "Zeiten ansehen";
      time.addEventListener("click", () => { views.timer.openForTask(task.id); document.querySelector(".time-details").open = true; });
      row.append(summary, details, time); views.editor.bindTaskRow(row, task); return row;
    }));
    document.querySelector("#completed-count").textContent = String(visible.length);
    document.querySelector("#completed-empty").hidden = visible.length > 0;
    document.querySelector("#completed-empty p").textContent = !app.loaded ? "Aufgaben konnten noch nicht geladen werden." : all.length ? "Keine erledigten Aufgaben passen zu diesen Filtern." : "Noch keine erledigten Aufgaben.";
    return { visible: visible.length, total: all.length };
  }

  // Keep the list in place while saving so the next tap still hits the intended task.
  const todayQueue = new Map();

  async function saveTodayQueue() {
    app.beginTaskSave();
    try {
      app.updateFileStatus();
      for (const [id, entry] of todayQueue) {
        try {
          if (!trackerMerge.equal(app.readTask(id), entry.snapshot)) {
            throw new Error("Die Aufgabe wurde inzwischen geändert. Bitte erneut einplanen.");
          }
          await app.persistPlannedDate(id, entry.snapshot, entry.date);
        } catch (error) {
          app.showFileError(new Error("„" + entry.title + "“ konnte nicht für heute eingeplant werden. " + error.message));
        }
        todayQueue.delete(id);
      }
    } finally {
      todayQueue.clear();
      app.endTaskSave();
      app.refreshTasks();
      app.updateFileStatus();
    }
  }

  function createPlanTodayButton(task) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button plan-today";
    button.dataset.taskId = task.id;
    const planned = task.plannedDate === app.localDateKey(new Date());
    button.textContent = "Heute";
    button.title = planned ? "„" + task.title + "“ ist für heute geplant" : "„" + task.title + "“ für heute planen";
    button.setAttribute("aria-label", button.title);
    button.disabled = planned;
    if (planned) button.classList.add("is-planned");
    if (todayQueue.has(task.id)) markPlanning(button);
    button.addEventListener("click", () => {
      if (todayQueue.has(task.id)) return;
      if ((!app.canChangeFile() && !todayQueue.size) || app.hasPendingDraft() || app.savingSubtasks) {
        app.showFileError(new Error("Bitte zuerst die laufende Bearbeitung abschließen."));
        return;
      }
      const raw = app.readTask(task.id);
      if (!raw || raw.deletedAt || task.completed) return;
      todayQueue.set(task.id, { title: task.title, snapshot: structuredClone(raw), date: app.localDateKey(new Date()) });
      markPlanning(button);
      if (todayQueue.size === 1) saveTodayQueue();
    });
    return button;
  }

  function markPlanning(button) {
    button.disabled = true;
    button.classList.add("is-planning");
    button.setAttribute("aria-busy", "true");
    button.setAttribute("aria-label", "Für heute ausgewählt, wird gespeichert");
  }

  function createTaskActions(task) {
    const actions = document.createElement("div");
    actions.className = "task-actions";
    const timeButton = views.timer.createTaskButton(task);
    timeButton.title = timeButton.getAttribute("aria-label");
    timeButton.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6M12 2v3M18.5 6.5 20 5"/></svg>';
    actions.append(createPlanTodayButton(task), timeButton);
    return actions;
  }

  function renderHomeTasks(items, now = new Date()) {
    const allGroups = groupHomeTasks(items, now);
    const filters = getFilters();
    const active = !!filters.search.trim() || filters.due !== "all" || filters.planned !== "all" || !!filters.project;
    const groups = Object.fromEntries(Object.entries(allGroups).map(([name, list]) => [name, filterHomeTasks(list, filters, now)]));
    const total = Object.values(allGroups).reduce((sum, list) => sum + list.length, 0);
    const visible = Object.values(groups).reduce((sum, list) => sum + list.length, 0);
    const dateFormat = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
    for (const [name, list] of Object.entries(groups)) {
      const container = document.querySelector(`#${name}-list`);
      const projects = new Map();
      for (const task of list) {
        const key = projectKey(task);
        if (!projects.has(key)) projects.set(key, { name: (task.project || "").trim() || "Ohne Projekt", tasks: [] });
        projects.get(key).tasks.push(task);
      }
      const order = projectSortOrder();
      const projectGroups = [...projects].sort(([aKey, a], [bKey, b]) => compareProjectEntries([aKey, a.name], [bKey, b.name], order));
      const makeRow = task => {
        const row = document.createElement("li");
        row.className = "task-row";
        const title = views.editor.createTaskButton(task);
        title.classList.add("task-title");
        const dates = document.createElement("div");
        dates.className = "task-dates";
        const appendDate = (label, value, className) => {
          const date = document.createElement("time");
          date.className = className;
          date.dateTime = value;
          const formatted = value === app.localDateKey(now) ? "Heute" : dateFormat.format(new Date(`${value}T12:00:00`));
          date.textContent = `${label}: ${formatted}`;
          dates.append(date);
        };
        if (task.plannedDate) appendDate("Geplant", task.plannedDate, "task-date task-planned-date");
        const overdue = task.dueDate < app.localDateKey(now);
        if (task.dueDate) appendDate(overdue ? "Frist überschritten" : "Frist", task.dueDate,
          `task-date task-due-date${overdue ? " task-date-overdue" : ""}`);
        const summary = document.createElement("div"); summary.className = "task-summary";
        const heading = document.createElement("div"); heading.className = "task-completion-heading";
        heading.append(createCompletionCheckbox(task), title);
        summary.append(heading);
        const plannedToday = task.plannedDate === app.localDateKey(now);
        if (plannedToday) summary.append(dates);
        else if (dates.childElementCount) row.classList.add("has-dates");
        row.classList.add('task-card');
        row.classList.toggle('is-overdue', views.week.isTaskOverdue(task, app.localDateKey(now)));
        row.append(summary);
        if (!plannedToday && dates.childElementCount) row.append(dates);
        row.append(createTaskActions(task), createTaskCardExtras(task));
        views.editor.bindTaskRow(row, task);
        return row;
      };
      container.replaceChildren(...projectGroups.map(([key, project], index) => {
        const group = document.createElement("li"); group.className = "home-project-group"; group.dataset.projectKey = key;
        const heading = document.createElement("h3"); heading.className = "home-project-heading"; heading.id = `${name}-project-${index}`;
        const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "home-project-toggle";
        toggle.setAttribute("aria-controls", `${name}-project-tasks-${index}`);
        const label = document.createElement("span"); label.textContent = project.name;
        const count = document.createElement("span"); count.className = "task-count"; count.textContent = String(project.tasks.length);
        const chevron = document.createElement("span"); chevron.className = "home-project-chevron"; chevron.textContent = "›"; chevron.setAttribute("aria-hidden", "true");
        bindProjectMenu(toggle, key);
        toggle.append(label, createProjectProgress(key, project.name), count, chevron); heading.append(toggle);
        const projectList = document.createElement("ul"); projectList.className = "task-list home-project-tasks";
        projectList.id = `${name}-project-tasks-${index}`;
        projectList.setAttribute("aria-labelledby", heading.id);
        const rows = project.tasks.map(makeRow);
        if (homeProjectPreview > 0 && rows.length > homeProjectPreview) {
          const extra = document.createElement("li"); extra.className = "project-task-extra";
          const extraList = document.createElement("ul"); extraList.className = "task-list home-project-extra-list";
          extraList.setAttribute("aria-label", "Weitere Aufgaben");
          extraList.append(...rows.slice(homeProjectPreview));
          extra.append(extraList);
          projectList.append(...rows.slice(0, homeProjectPreview), extra);
        } else projectList.append(...rows);
        group.append(heading, projectList);
        const expansionKey = JSON.stringify([app.documentKey(), name, key]);
        updateHomeProjectPreview(group, expandedHomeProjects.has(expansionKey));
        let resize;
        toggle.addEventListener("click", () => {
          group.classList.add("animate-project-preview");
          const expanded = !expandedHomeProjects.has(expansionKey);
          if (expanded) expandedHomeProjects.add(expansionKey); else expandedHomeProjects.delete(expansionKey);
          const from = group.getBoundingClientRect().height;
          resize?.cancel();
          updateHomeProjectPreview(group, expanded);
          // Match the card fade, including when a second click reverses the motion.
          const panel = projectList.querySelector(".project-task-extra") || projectList;
          const transitions = panel.getAnimations();
          const fade = transitions.find(animation => animation.transitionProperty === "opacity");
          if (!fade) {
            group.classList.remove("animate-project-preview");
            return;
          }
          let to = group.getBoundingClientRect().height;
          if (!expanded) {
            // Closing rows still participate in layout until their display transition ends.
            const last = projectList.lastElementChild;
            const kept = panel === projectList ? null : panel.previousElementSibling;
            to -= kept
              ? last.offsetTop + last.offsetHeight - kept.offsetTop - kept.offsetHeight
              : projectList.offsetHeight;
          }
          const { duration, easing } = fade.effect.getTiming();
          resize = group.animate({
            height: [from + "px", to + "px"], overflow: ["clip", "clip"]
          }, { duration, easing, fill: "forwards" });
          // A reversed fade can finish before display switches to none. Keep the final
          // height until both transitions finish, then let the content size itself again.
          const motion = resize;
          Promise.allSettled([motion, ...transitions].map(animation => animation.finished))
            .then(() => {
              motion.cancel();
              if (resize === motion) group.classList.remove("animate-project-preview");
            });
        });
        return group;
      }));
      container.hidden = list.length === 0;
      document.querySelector(`#${name}-empty`).hidden = list.length > 0;
      document.querySelector(`#${name}-empty p`).textContent = active && allGroups[name].length > 0
        ? "Keine Aufgaben passen zu diesen Filtern."
        : name === "today" ? "Keine Aufgaben für heute."
        : name === "overdue" ? "Keine überfälligen Aufgaben."
        : name === "undated" ? "Keine Aufgaben ohne Termin." : "Keine kommenden Aufgaben.";
      document.querySelector(`#${name}-count`).textContent = active ? `${list.length} / ${allGroups[name].length}` : String(list.length);
      container.closest(".task-section").hidden = app.view !== "home" || filterStatus.value === "done" ||
        list.length === 0;
    }
    updateHomeColumns();
    return { visible, total, active };
  }

  function renderHomeView(now) {
    updateNavCounts(now);
    updateSearchToggle();
    document.querySelector("#home-empty").hidden = true;
    document.querySelector("#home-layout").hidden = app.view !== "home" || filterStatus.value === "done";
    const activeFilters = app.view === "trash" ? 0 : Number(filterStatus.value !== (app.view === "week" ? "all" : "open")) +
      Number(filterDue.value !== "all") + Number(filterPlanned.value !== "all");
    filterToggle.textContent = activeFilters ? "Filter (" + activeFilters + ")" : "Filter";
    if (app.loaded && app.view === "home") {
      const open = renderHomeTasks(app.tasks, now);
      const status = filterStatus.value;
      const done = status === "open" ? { visible: 0, total: 0 } : renderCompletedTasks(now);
      const visible = (status === "done" ? 0 : open.visible) + done.visible;
      const total = (status === "done" ? 0 : open.total) + done.total;
      document.querySelector("#filter-summary").textContent = open.active || status !== "open"
        ? `${visible} von ${total} Aufgaben angezeigt` : "";
      const empty = document.querySelector("#home-empty");
      empty.hidden = visible > 0;
      empty.textContent = !app.tasks.some(task => !task.deletedAt) ? "Noch keine Aufgaben vorhanden."
        : open.active ? "Keine Aufgaben passen zu diesen Filtern."
        : status === "done" ? "Keine erledigten Aufgaben." : status === "open" ? "Keine offenen Aufgaben." : "Keine Aufgaben.";
    }
    document.querySelector("#completed-section").hidden = app.view !== "home" || filterStatus.value === "open" || !document.querySelector("#completed-list").children.length;
  }

  function createTaskCardExtras(task, compact = false) {
    const fragment = document.createDocumentFragment();
    const raw = app.hasDocument ? app.readTask(task.id) : task;
    if (!raw || !taskDetails.valid(raw) || !Array.isArray(task.checklist) || !task.checklist.length) return createTaskProgress(task);
    const sourceRevision = app.documentRevision();
    const expected = { ...taskDetails.values(raw), completed: task.completed };
    if (app.hasDocument) expected.projectId = raw.projectId || ""; else expected.project = raw.project || "";
    const expansionKey = checklistKey(task.id);
    const details = document.createElement("details"); details.className = "quick-subtasks"; details.dataset.taskId = task.id;
    details.open = quickSubtaskExpansion.has(expansionKey);
    details.addEventListener("toggle", () => {
      if (!details.isConnected) return;
      if (details.open) quickSubtaskExpansion.add(expansionKey); else quickSubtaskExpansion.delete(expansionKey);
    });
    details.addEventListener("click", event => event.stopPropagation());
    details.addEventListener("pointerdown", () => { quickSubtaskTouchUntil = Date.now() + 600; });
    const summary = document.createElement("summary");
    const summaryLabel = document.createElement("span"); summaryLabel.className = "quick-subtask-label";
    const percentage = document.createElement("span"); percentage.className = "quick-subtask-percentage";
    const progress = document.createElement("progress"); progress.className = "quick-subtask-progress"; progress.max = 100;
    progress.setAttribute("aria-label", "Unteraufgaben-Fortschritt von „" + task.title + "“");
    const updateSummary = count => {
      const value = Math.round(count / task.checklist.length * 100);
      summaryLabel.textContent = compact ? `${count} von ${task.checklist.length} Unteraufgaben` : `Unteraufgaben ${count}/${task.checklist.length}`;
      percentage.textContent = " " + value + " %"; progress.value = value;
    };
    updateSummary(task.checklist.filter(item => item.done).length);
    summary.append(summaryLabel, percentage, progress);
    details.append(summary);
    const list = document.createElement("ul"); list.className = "quick-subtask-list";
    for (const item of task.checklist) {
      const row = document.createElement("li"), label = document.createElement("label"), checkbox = document.createElement("input");
      checkbox.type = "checkbox"; checkbox.className = "quick-subtask-check"; checkbox.checked = item.done;
      checkbox.dataset.taskId = task.id; checkbox.dataset.subtaskId = item.id;
      checkbox.disabled = task.completed || (app.saving && !app.savingSubtasks) || app.fileBusy || app.hasPendingDraft();
      checkbox.addEventListener("change", () => {
        updateSummary(list.querySelectorAll("input:checked").length);
        app.saveQuickSubtask(task.id, item.id, checkbox.checked, expected, sourceRevision);
      });
      const text = document.createElement("span"); text.textContent = item.text;
      label.append(checkbox, text);
      if (item.subtaskTimeMs) label.append(subtaskDuration(item));
      row.append(label); list.append(row);
      cx.quickStep(row,task,item);
    }
    const edit = document.createElement("button"); edit.type = "button"; edit.className = "quick-subtask-edit";
    edit.textContent = "Bearbeiten / hinzufügen";
    edit.disabled = !app.canChangeFile() || app.hasPendingDraft();
    edit.addEventListener("click", () => {
      views.editor.openChecklist(task.id);
    });
    const content = document.createElement("div");
    content.append(list, edit);
    details.append(content); fragment.append(details); return fragment;
  }

  function createProjectProgress(key, name) {
    const projectTasks = app.tasks.filter(task => !task.deletedAt && projectKey(task) === key);
    const value = taskProgress.aggregate(projectTasks);
    const group = document.createElement("span"); group.className = "project-progress"; group.dataset.projectKey = key;
    group.title = `Gesamtfortschritt · ${name || "Ohne Projekt"}: ${value} % · Alle ${projectTasks.length} Aufgaben, unabhängig von Filtern. Jede Aufgabe zählt gleich viel.`;
    const label = document.createElement("span"); label.textContent = value + " %";
    const bar = document.createElement("progress"); bar.max = 100; bar.value = value;
    bar.setAttribute("aria-label", "Gesamtfortschritt von „" + (name || "Ohne Projekt") + "“");
    group.append(label, bar); return group;
  }
  function createTaskProgress(task, { detailed = false } = {}) {
    const value = taskProgress.value(task), mode = taskProgress.mode(task);
    const group = document.createElement("div"); group.className = "task-progress";
    const label = document.createElement("span"); label.className = "task-progress-label";
    const list = Array.isArray(task.checklist) ? task.checklist : [];
    const steps = list.length > 0;
    if (!detailed && (task.completed || task.status === 'done' || (!steps && value === 0))) return document.createDocumentFragment();
    label.textContent = steps ? list.filter(item => item?.done === true).length + '/' + list.length + ' Schritte · ' + value + ' %' : value + ' %';
    if (!detailed && (steps || value === 100)) { group.classList.add('is-text-only'); group.append(label); return group; }
    const bar = document.createElement("progress"); bar.max = 100; bar.value = value;
    bar.setAttribute("aria-label", "Fortschritt von „" + task.title + "“");
    group.append(label, bar); return group;
  }

  function getFilters() {
    return { search: filterSearch.value, due: filterDue.value, planned: filterPlanned.value, project: selectedProjectKey, status: filterStatus.value };
  }

  function resetFilters() {
    filterForm.reset();
    selectedProjectKey = "";
  }

  function checklistKey(id) {
    return JSON.stringify([app.view, app.documentKey(), id]);
  }

  function initHomeView() {
    homeColumns.forEach(column => { column.className = "home-column"; });
    let observedHomeWidth;
    const homeLayoutObserver = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (width === observedHomeWidth) return;
      observedHomeWidth = width;
      updateHomeColumns();
    });
    homeLayoutObserver.observe(document.querySelector("#home-layout"));

    filterStatus.value = viewStatusFilters[app.view] || "open";
    searchToggle.addEventListener("click", () => {
      const expanded = filterForm.classList.toggle("search-expanded");
      updateSearchToggle();
      if (expanded) filterSearch.focus();
    });
    filterSearch.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !["home", "week"].includes(app.view)) return;
      event.preventDefault();
      filterForm.classList.remove("search-expanded");
      updateSearchToggle(); searchToggle.focus();
    });
    filterSection.before(filterPosition);
    compactFilters.addEventListener("change", updateFilterInteractivity);
    filterToggle.addEventListener("click", () => {
      const expanded = filterForm.classList.toggle("filters-expanded");
      filterToggle.setAttribute("aria-expanded", String(expanded));
      updateFilterInteractivity();
    });

    function showPreviewCount() {
      document.querySelector('#preview-value').textContent = homePreviewSelect.selectedOptions[0].textContent;
    }
    homePreviewSelect.value = String(homeProjectPreview);
    showPreviewCount();
    homePreviewSelect.addEventListener("change", () => {
      const value = Number(homePreviewSelect.value);
      if (!homePreviewOptions.includes(value)) return;
      homeProjectPreview = value;
      showPreviewCount();
      let message = "Auswahl gespeichert.";
      try { localStorage.setItem(homeProjectPreviewKey, String(value)); }
      catch { message = "Auswahl gilt für diese Sitzung; dauerhaftes Speichern ist nicht möglich."; }
      document.querySelector("#home-preview-status").textContent = message;
      app.refreshTasks();
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) app.refreshTasks();
    });
    filterForm.addEventListener("submit", event => event.preventDefault());
    filterStatus.addEventListener("change", () => {
      if (app.view === "home" || app.view === "week") viewStatusFilters[app.view] = filterStatus.value;
    });
    filterForm.addEventListener("input", app.refreshTasks);
    filterForm.addEventListener("change", app.refreshTasks);
    document.querySelector("#reset-filters").addEventListener("click", () => {
      resetFilters();
      filterStatus.value = app.view === "week" ? "all" : "open";
      if (app.view === "home" || app.view === "week") viewStatusFilters[app.view] = filterStatus.value;
      updateProjectSelection();
      app.refreshTasks();
    });
  }

  return Object.freeze({
    init: initHomeView, render: renderHomeView, updateFiltersForView: updateTaskFiltersForView,
    getFilters, resetFilters, updateProjectSelection, clearProjectFilter: () => { selectedProjectKey = ""; },
    showCompletedOnStart: () => { viewStatusFilters.home = "done"; },
    projectKey, projectSortOrder, compareProjectEntries, projectMenuEntries, renderProjectMenu, pinned, togglePin, refreshProject, projectDefaults: () => projectPage && {key:projectPage.key, space:projectPage.space}, reorderProject,
    only: key=>{resetFilters();selectedProjectKey=key;updateProjectSelection();},
    change:(key,remove)=>{const name=projectMenuEntries().find(([k])=>k===key)?.[1];if(name)return changeProject(key,name,remove);},
    groupHomeTasks, createTaskActions, createPlanTodayButton, createCompletionCheckbox, completionTimestamp, filterTasks: filterHomeTasks, createTaskCardExtras, createProjectProgress, bindProjectMenu, createTaskProgress,
    expandChecklist: id => quickSubtaskExpansion.add(checklistKey(id)),
    checklistRefreshDelay: () => Math.max(0, quickSubtaskTouchUntil - Date.now()),
    isProjectDragging: () => !!document.querySelector(".project-menu-row.is-dragging")
  });
}

// The daily queue shares storage and task actions with the overview. Its order
// is a per-tracker, per-device preference, independent of projects and deadlines.
function createTodayView(app, views) {
  const get = id => document.getElementById("day-" + id);
  const day = document.querySelector("#day");
  const controls = get("controls"), query = get("query"), project = get("project"), kind = get("kind");
  const narrow = matchMedia("(width < 1000px)");
  const dateFormat = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  const calendar = '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>';
  const clock = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>';
  const stopwatch = '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6M12 2v3M18 7l2-2"/>';
  const play = '<path fill="currentColor" d="M6 4v16l13-8z"/>';
  const pause = '<path stroke-width="4" d="M8 5v14M16 5v14"/>';
  const swap = '<path d="M3 7h17l-4-4M21 17H4l4 4"/>';
  let scope, date, preferred = [], queue = [], drag, running, runningClock, amounts;

  function element(tag, className, label) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (label != null) node.textContent = label;
    return node;
  }
  function icon(paths) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = paths; // Static SVG definitions only.
    return svg;
  }
  function button(css, label, action) {
    const node = element("button", css);
    node.type = "button";
    node.title = label;
    node.setAttribute("aria-label", label);
    node.addEventListener("click", action);
    return node;
  }

  function positionTools() {
    if (narrow.matches) document.querySelector(".header-inner").append(get("tools"));
    else document.querySelector("#new-task").before(get("tools"));
  }
  function updateView() {
    const visible = app.view === "today";
    day.hidden = get("tools").hidden = get("date").hidden = !visible;
    if (visible) positionTools();
    else {
      endDrag();
      get("next").replaceChildren();
      day.querySelectorAll(".day-list").forEach(list => list.replaceChildren());
    }
  }
  narrow.addEventListener("change", () => { if (!day.hidden) positionTools(); });
  for (const [trigger, panel] of [[get("search"), query], [get("filter"), get("filters")]]) {
    trigger.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      trigger.setAttribute("aria-expanded", String(!panel.hidden));
      if (!panel.hidden) {
        (panel === query ? query : project).focus({ preventScroll: true });
        document.querySelector(".page").scrollTop = 0;
      }
    });
    panel.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      trigger.click(); trigger.focus();
    });
  }
  controls.addEventListener("submit", event => event.preventDefault());
  controls.addEventListener("input", app.refreshTasks);
  controls.addEventListener("reset", () => queueMicrotask(app.refreshTasks));
  get("results").querySelector("button").addEventListener("click", () => controls.reset());

  function minutes(value) {
    const hours = Math.floor(value / 60), mins = value % 60;
    return hours && mins ? hours + " h " + mins + " min" : hours ? hours + " h" : mins + " min";
  }
  // Clip saved sessions and the current focus interval to the local day.
  function totals(items, now) {
    const start = new Date(now).setHours(0, 0, 0, 0);
    const overlap = (at, length) => Math.max(0, Math.min(+now, at + length) - Math.max(start, at));
    let spent = 0, remaining = 0, planned = 0, missing = 0, pending = 0, currentBudget = 0;
    const ids = new Set(items.map(task => task.id));
    for (const task of app.timeTargets()) {
      const entries = task.timeTracking?.entries || [];
      const logged = entries.reduce((sum, entry) => sum + overlap(entry.at, entry.durationMs), 0);
      spent += logged;
      if (!ids.has(task.id)) continue;
      const { estimate } = taskEstimate(task);
      if (!estimate) { missing++; continue; }
      planned += estimate;
      if (!task.completed) {
        pending++;
        const budget = Math.max(0, estimate * 60000 - logged);
        remaining += budget;
        if (task === running) currentBudget = budget;
      }
    }
    get("plan").textContent = planned || !missing ? minutes(planned) : "–";
    get("missing").hidden = !missing;
    get("missing").textContent = missing + (missing === 1 ? " Aufgabe" : " Aufgaben") + " ohne Zeitschätzung";
    get("spent").title = "Heute erfasste Arbeitszeit einschließlich freier Zeiterfassung";
    get("left").title = "Restzeit offener Aufgaben mit Schätzung abzüglich der heute dafür erfassten Zeit";
    amounts = { start, spent, remaining, currentBudget, unknown: !pending && items.some(t => !t.completed) };
    tick();
  }
  function tick() {
    if (!amounts || day.hidden) return;
    const state = running?.timeTracking;
    let live = 0;
    if (state?.startedAt != null) {
      const elapsed = taskTime.elapsed(state);
      if (runningClock) {
        const time = views.timer.formatTime(state.mode === "pomodoro" ? taskTime.limit(state) - elapsed : elapsed);
        if (time !== runningClock.textContent) runningClock.textContent = time;
      }
      if (state.mode === "standard" || state.phase === "focus") {
        live = Math.max(0, elapsed - state.elapsedMs - Math.max(0, amounts.start - state.startedAt));
      }
    }
    const spent = minutes(Math.floor((amounts.spent + live) / 60000));
    const left = amounts.unknown ? "–" : minutes(Math.ceil((amounts.remaining - Math.min(amounts.currentBudget, live)) / 60000));
    if (get("spent").textContent !== spent) get("spent").textContent = spent;
    if (get("left").textContent !== left) get("left").textContent = left;
  }

  function saveOrder(ids) {
    preferred = ids;
    try { localStorage.setItem(scope, JSON.stringify({ date, ids })); } catch { /* Session only. */ }
    app.refreshTasks();
  }
  function promote(id) {
    saveOrder([id, ...queue.map(t => t.id).filter(key => key !== id)]);
    get("next").querySelector(".task-open")?.focus({ preventScroll: true });
  }
  function move(id, target) {
    const ids = queue.map(t => t.id);
    const from = ids.indexOf(id), to = ids.indexOf(target);
    if (from < 0 || to < 0 || from === to || (running && target === running.id)) return;
    ids.splice(from, 1);
    ids.splice(to, 0, id);
    saveOrder(ids);
  }
  function endDrag(commit = false) {
    if (!drag) return;
    const { id, target, row, hover, delay } = drag;
    clearTimeout(delay);
    row.classList.remove("day-dragging");
    hover?.classList.remove("day-target");
    drag = null;
    if (commit && target) move(id, target);
  }
  function bindOrder(row, task, title) {
    row.dataset.dayId = task.id;
    const grip=cx.button('„'+task.title+'“ verschieben','grip');
    grip.classList.add('cx-grip');grip.setAttribute('aria-keyshortcuts','ArrowUp ArrowDown');
    title.before(grip);title.title='Aktionen per Rechtsklick oder langem Drücken';
    grip.addEventListener('keydown',event=>{
      if(!['ArrowUp','ArrowDown'].includes(event.key))return;
      event.preventDefault();
      move(task.id,queue[queue.indexOf(task)+(event.key==='ArrowUp'?-1:1)]?.id);
      [...day.querySelectorAll('.cx-grip')].find(b=>b.closest('[data-day-id]')?.dataset.dayId===task.id)?.focus();
    });
    title.addEventListener("keydown", event => {
      if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const index = queue.indexOf(task) + (event.key === "ArrowUp" ? -1 : 1);
      move(task.id, queue[index]?.id);
      [...day.querySelectorAll(".task-open")].find(node => node.dataset.taskId === task.id)?.focus();
    });
    const begin = (x, y, delay) => {
      endDrag();
      drag = { row, id: task.id, x, y };
      drag.delay = setTimeout(() => {
        drag.active = true;
        row.classList.add("day-dragging");
      }, delay);
    };
    const track = (x, y, event) => {
      if (drag?.row !== row) return;
      if (!drag.active) {
        if (Math.hypot(x - drag.x, y - drag.y) > 9) endDrag();
        return;
      }
      if (event.cancelable) event.preventDefault();
      const hover = document.elementFromPoint(x, y)?.closest("[data-day-id]");
      drag.hover?.classList.remove("day-target");
      drag.hover = hover;
      drag.target = hover?.dataset.dayId;
      if (hover !== row) hover?.classList.add("day-target");
    };
    grip.addEventListener('pointerdown',e=>{
      if(e.button!==0||!e.isPrimary)return;
      e.preventDefault();begin(e.clientX,e.clientY,0);grip.setPointerCapture(e.pointerId);
    });
    grip.addEventListener('pointermove',e=>{if(drag?.row===row)track(e.clientX,e.clientY,e);});
    grip.addEventListener('pointerup',()=>endDrag(true));
    for(const ev of ['pointercancel','lostpointercapture'])grip.addEventListener(ev,()=>{if(drag?.row===row)endDrag();});
  }

  function timerButton(task, primary) {
    const active = task === running;
    const state = task.timeTracking;
    const action = active ? "Pause" : state?.elapsedMs ? "Fortsetzen" :
      state?.mode === "pomodoro" && state.phase !== "focus" ? "Pause starten" : "Timer starten";
    const timer = button("day-timer " + (primary ? "button button-primary" : "icon-button"), action + " · " + task.title, async () => {
      if (running && !active) { views.timer.openForTask(running.id); return; }
      if (!app.canChangeFile() || app.hasPendingDraft()) return;
      try {
        const saved = await app.changeTime(active ? "pause" : "start", task.id, state?.mode || "standard");
        if (!saved) return;
        views.timer.selectTask(task.id);
        // Saving replaces task objects in both IndexedDB and file mode.
        if (!active && queue.some(item => item.id === task.id)) promote(task.id);
      } catch (error) { app.showFileError(error); }
    });
    timer.disabled = !app.canChangeFile() || app.hasPendingDraft();
    timer.append(icon(active ? pause : primary ? play : stopwatch));
    if (primary) timer.append(action);
    if (running && !active) {
      timer.title = "Laufenden Timer öffnen · " + running.title;
      timer.setAttribute("aria-label", timer.title);
      if (primary) timer.replaceChildren(icon(stopwatch), "Zum Timer");
    }
    return timer;
  }

  function focusCard(task, items, now) {
    const card = get("next");
    card.replaceChildren();
    card.hidden = !task;
    delete card.dataset.dayId;
    if (!task) return;
    const header = element("div", "day-focus-header");
    header.append(element("strong", "", task === running ? "Läuft" : "Als Nächstes"),
      element("span", "", "·  " + (task.project || "Ohne Projekt")));
    if (items.length > 1 && !running) {
      const field = element("label", "day-swap");
      field.title = "Nächste Aufgabe wählen";
      const choice = element("select");
      choice.setAttribute("aria-label", field.title);
      for (const item of items) choice.add(new Option(item.title + (item.project ? " · " + item.project : ""), item.id));
      choice.addEventListener("change", () => promote(choice.value));
      field.append(icon(swap), choice); header.append(field);
    }
    const heading = element("div", "day-focus-title");
    const title = views.editor.createTaskButton(task);
    heading.append(views.home.createCompletionCheckbox(task), title);
    const meta = element("div", "day-meta");
    if (task.checklist?.length) meta.append(views.home.createTaskCardExtras(task, true));
    else if (task.progress) meta.append(views.home.createTaskProgress(task));
    const duration = element("span", "day-duration");
    duration.append(icon(clock), task.estimate ? task.estimate + " min" : "Ohne Schätzung");
    meta.append(duration);
    const bottom = element("div", "day-actions");
    const deadline = element("span", "day-deadline");
    if (task.dueDate) {
      const due = new Date(task.dueDate + "T12:00:00");
      const nextWeek = new Date(now); nextWeek.setDate(now.getDate() + 7);
      const short = due.toLocaleDateString("de-DE");
      const label = task.dueDate < date ? "Frist überschritten · " + short : task.dueDate === date ? "Heute fällig" :
        due < nextWeek ? "Fällig am " + due.toLocaleDateString("de-DE", { weekday: "long" }) : "Fällig am " + short;
      deadline.classList.toggle("day-late", task.dueDate < date);
      deadline.append(icon(calendar), label);
    } else deadline.append(icon(calendar), "Heute geplant");
    if (task === running) {
      runningClock = element("button", "day-clock");
      runningClock.type = "button";
      runningClock.setAttribute("aria-label", "Zeiterfassung öffnen");
      runningClock.addEventListener("click", () => views.timer.openForTask(task.id));
      const phase = task.timeTracking.mode === "pomodoro" ? (task.timeTracking.phase === "focus" ? "Fokus" : "Pause") : "Arbeitszeit";
      runningClock.title = phase + " · Zeiterfassung öffnen";
      deadline.replaceChildren(phase, runningClock);
    }
    bottom.append(deadline, timerButton(task, true));
    const info = element("div", "day-focus-info");
    info.append(header, heading, meta);
    card.append(info, bottom);
    if (!running) bindOrder(card, task, title);
    cx.task(card,task,header);
  }

  function listRow(task, group) {
    const row = element("li");
    const title = views.editor.createTaskButton(task);
    const projectName = task.project || "Ohne Projekt";
    const detail = group === "overdue" ? projectName + " · " + new Date((task.dueDate || task.plannedDate) + "T12:00:00").toLocaleDateString("de-DE") : projectName;
    title.append(element("span", "day-row-project", detail));
    if(task.estimate)title.lastElementChild.append(element('span','cx-time',' · '+task.estimate+' min'));
    row.append(views.home.createCompletionCheckbox(task), title);
    if (task.estimate) row.append(element("span", "day-row-time", task.estimate + " min"));
    if (group === "overdue") row.append(views.home.createPlanTodayButton(task));
    if (!task.completed) row.append(timerButton(task, false));
    if (group === "more") bindOrder(row, task, title);
    cx.task(row,task,row);
    return row;
  }

  function render(now) {
    get("date").dateTime = app.localDateKey(now);
    get("date").textContent = dateFormat.format(now);
    get("loading").hidden = app.loaded;
    get("content").hidden = !app.loaded;
    if (!app.loaded) return;
    endDrag();
    const key = "tasktracker-sb-v1-day:" + JSON.stringify(app.editorDraftScope());
    if (scope !== key || date !== get("date").dateTime) {
      if (scope !== key) {
        query.value = project.value = kind.value = "";
        get("done").open = get("overdue").open = false;
      }
      scope = key; date = get("date").dateTime;
      preferred = [];
      try {
        const saved = JSON.parse(localStorage.getItem(scope));
        if (saved?.date === date && Array.isArray(saved.ids)) preferred = saved.ids;
      } catch { /* Optional display preference. */ }
    }
    const selected = project.value;
    const entries = app.taskScope.active() ? [...app.taskScope.labels].map(([key,title]) => ['id:' + key,title]) : views.home.projectMenuEntries();
    project.replaceChildren(new Option("Alle Projekte", ""), ...entries.map(([id, name]) => new Option(name, id)));
    if ([...project.options].some(option => option.value === selected)) project.value = selected;
    const search = query.value.trim().toLocaleLowerCase("de");
    const filtering = !!(search || project.value || kind.value);
    const matches = t => (!project.value || views.home.projectKey(t) === project.value) &&
      (!search || (t.title + " " + (t.project || "")).toLocaleLowerCase("de").includes(search)) &&
      (!kind.value || (kind.value === "missing" ? !t.estimate : t[kind.value + "Date"] === date));
    get("results").hidden = !filtering;
    get("search").classList.toggle("active", !!search);
    get("filter").classList.toggle("active", !!(project.value || kind.value));
    const groups = views.home.groupHomeTasks(app.tasks, now);
    const done = app.tasks.filter(task => {
      if (!task.completed || task.deletedAt) return false;
      const timestamp = views.home.completionTimestamp(task);
      return timestamp === null ? task.dueDate === date || task.plannedDate === date : app.localDateKey(new Date(timestamp)) === date;
    }).sort((a, b) => (views.home.completionTimestamp(b) || 0) - (views.home.completionTimestamp(a) || 0));
    running = app.timeTargets().find(t => !t.completed && t.timeTracking?.startedAt != null);
    runningClock = null;
    const ranks = new Map(preferred.map((id, index) => [id, index]));
    const rank = t => t === running ? -1 : ranks.get(t.id) ?? preferred.length;
    queue = groups.today.sort((a, b) => rank(a) - rank(b));
    const all = [...queue, ...done], percent = all.length ? Math.round(100 * done.length / all.length) : 0;
    get("count").textContent = done.length + " von " + all.length + (all.length === 1 ? " Aufgabe" : " Aufgaben") + " erledigt";
    get("percent").textContent = percent + " %";
    get("bar").value = percent;
    const open = queue.filter(matches), finished = done.filter(matches);
    get("results").querySelector("span").textContent = (open.length + finished.length) + " von " + all.length + " Tagesaufgaben";
    const otherTimer = get("running");
    otherTimer.hidden = !running || running === open[0];
    if (!otherTimer.hidden) {
      const show = otherTimer.querySelector("button");
      show.textContent = "Timer läuft · " + running.title + " →";
      show.onclick = () => views.timer.openForTask(running.id);
    }
    focusCard(open[0], open, now);
    totals(all, now);
    const lateToday = open.some(task => task.dueDate && task.dueDate < date);
    for (const [name, items] of [["more", open.slice(1)], ["overdue", groups.overdue.filter(matches)], ["done", finished]]) {
      const section = get(name);
      section.hidden = !items.length;
      const label = section.querySelector("span");
      label.textContent = String(items.length);
      if (name === "overdue") {
        const noun = items.length === 1 ? "überfällige Aufgabe" : "überfällige Aufgaben";
        label.textContent += (lateToday ? " weitere " : " ") + noun;
      }
      section.querySelector("ul").replaceChildren(...items.map(task => listRow(task, name)));
    }
    get("empty").hidden = !!open.length;
    get("empty").querySelector("strong").textContent = filtering ? "Keine passenden offenen Tagesaufgaben." :
      done.length ? "Alles für heute erledigt." : "Für heute ist noch nichts geplant.";
  }
  return { promote, count:()=>queue.length,inQueue:id=>queue.some(t=>t.id===id),isFirst:id=>queue[0]?.id===id,
      last:id=>saveOrder([...queue.map(t=>t.id).filter(k=>k!==id),id]),render, updateView, tick, project: () => project.value, isDragging: () => !!drag };
}

"use strict";

const githubPagesHosting = document.documentElement.dataset.hosting === "github-pages" || location.hostname.toLowerCase().endsWith(".github.io");
document.querySelector("#pi-sync-controls").hidden = false;
document.querySelector("#github-hosting-note").hidden = !githubPagesHosting;

// Appearance is a browser preference, separate from tracker documents and tasks.
const colorThemeNames = { blue: "Blau", green: "Grün", purple: "Violett", sand: "Sand", dark: "Dunkel", system: "Systemeinstellung" };
const colorThemeKey = "tasktracker-sb-v1-color-theme";
const themeLogoSources = {"blue":"data:image/png;base64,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","green":"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAYAAADDPmHLAAALsElEQVR4AexdDWxVVx3/n1faIYhrBSZsqG3VqMEl6gKSzRmnkzUtVjCDsolRM7aIsA3bAluIsGzWIbSViW5E2KZm0VUWZR1tMraokWiUZmriMFky2wbZBnOs25RN+/GO53dfb7l9913Ovffdr3ff/4XTe+855//1+/163/04DRniT1kjwAIoa/qJWAAsgDJHoMzL5zMAC6DMESjz8vkMwAIocwTKtHyz7NjOALWbV1bXtzc11bU3fauurfFR1Y7XtzWdUsfn6tqasqrJlLUsajNqbGs8XoeaVe3AAFiYhES9jVQAtXesrK1rb9xS19r0O1ExNiIlHSFJdxOJFtWWSKLL1PEsIhKUvo9AbUaNJJYQala1AwNgAUyADTCiCD+RCAAqr2trelyMjQ2RFLsVvVdHWGNphBJ0NbABRsAKmEWReKgCQBFQNlSuimlWjf+5Q6AZmAE7YOjOxN+sUASA01id+o5DEfzb7o8Yw0qdFYAhsASmRl/APwIXgEp2vRgfO0H4jiP+BIOAaAGmwDYYf+e9BCqA+rbGB4jEAZKECzniT4AIGJiKAzmMg/MbiABwG1PX2vikJPH14FJjT4UQAMbAGpgXGtf15Y8XLYDaLY0LRMXoURJieb5zPg4JAYU1MAf2xUYoSgBQochSLxHua4k/kSIglgB7cFBM2KIEIDKjPcTkU3wfJQKDA/8Z+BaAcTGiTkX+Q7NlIAgoDgwufDrzJQDcjuBixGdMNgsYAXABTvy49SwA44GEEPf5CcY2ISKgODG48RjCswDE2Oguvs/3iHIU09VzAoMbj7E8CSD3XFqoN3ceo/D0iBAQLTmO7OGcejwJQGZpm5Mj7k8GAl45ci0AQ1nq5UQyyuQsHBFQHBlcOU6YPuBaAOqt1C3TTfkoqQh44cqVACavLvl9flIZt+fVPMmZfSSvx5UAxPjo6jw7Pkw4Am45cyUAyorPJ7xeTi8fAZecaQVgvGxQFxb5/vk44QgozgzuNGlqBZCZMXaVxgcPJxQBcKdLTSsASfRxnZMox993ySKqnjUnypAlG8sNd1oBkJSLk4JAa8M6emrrfhq46xH66if5pkTLiwvu9AIgqtcGimBC88c+TZuuXWtEqshU0Pbm9fTBhbXGMf9wREDLnVYAgsSlju4jGviQInrXmtumRavIZKjh8iun9fHBdATccKcVgBRUM91ttEdzZs6mgzftpJmVVbbAjw08bevjjvMIuOFOKwD16vdt511Gu5cRgu7/yp10afV8W+CHjj1OL4y8bOvnDgsCkrTc6QVAJCimT2vDl+mqD3zUFv344LN07xMP2vq5w4aAljs3ArB5LaZj7turCd/n966+lWpmv8PR1ecWL6NvfHaNbfz066/Qhp98hyayWdtYoY67v7iB/tZxiAY7jySiIRfkRCF/3LqPVAAVmQw9tmkPrVm6nFo+cR0d+eb36d3vfJct1/r5i+h7N7bb+ieyE3TLw9+mkXNv2MYKdQDodVc20eyLtGfCQuah9CEX5ITcQgng0WmkAgDp7523cCrFhdXzqGfjbrqs5pKpvlkXzaSH1u8kbKc6J3fuPLSPnj31/OSRfrPqis/oJ8U0Iym5RSqAQlgvuHguHVJnBVME+9Zto/fMPS8S0+bRPz1JfNVvohHcNlIB/OL4U3Ty7Eu27HMi2E0d12+iaz68xDb+15PP0c5fPmDr13X86plf66bENp6U3CIVwPjEOH1p/3Y6/fpZG/ALLp5HNyxrsPWf/c9rtOHHHTSmbG2Dmo4dSjSP/KGPzv3vLc3M6IaRC3JCbtFFdY4UqQCQBu7d1/xwa0ERYNzaslLSxp/uojNvvGrt9rQPoC/fvprq21ckoiEX5OSpiBAnZ0L07ej61KtnaPUPtmhF0NF7gHDP7+iIB4pGIBYBIGucCdbev83xt7v3L7+lh4/1Yio3Dwh4nRqbAJDoybOn6fp97bYzwXMvDdPWHv7rM4rgE6sAUB/OBPg6+MfLp3BIz5/5J33t4F00Oj5mHPOPcBGIXQAoDyJo6NxIK7pvo8buW9UZ4RV0c4sAgUQIAHXiMe/fXxwk3CrimFs0CCRGANGUy1HyEWAB5CNSZscsgDIjPL9cFkA+IiV67Dft2AWw8opr6PblN2ob5vktku2cEYhNAPPn1FDv5r3UfUOblnwIBPMwH3bO5fCIVwRiE8D25pvoI4ve7ylfzIedJyOefEEEYhPAtYuXTSV239Gfka6Zk612Zh9v/SMQmwBmVc2cylpHPsbNyVY7s4+3/hGITQD+U/ZmicWXWInLq4IL45ZqAYB8rMDFStzC5Uffi1yQE3KLPro9YqoFsKoMVgXbKfXWk2oBeIOiPGenWgBJWXlbSFpJyS3VAsDiS6zAxUrcQiTE0YdckBNyiyN+fsxUCwDFAmisxOVVwUDD3mITwJuj/53KBo96dc2cbLUz+3jrH4HYBPD0iT9OZa0jH+PmZKud2cdb/wjEJoCO3gc9/aEnSsQfhsIO+9yCQSA2Afzr3yPUvHcztf68S/seAI+CMQ/zYRdM6aXtJajsYxOAWcDhZ37jSgCYZ9rwNjgEYhdAcKWwJz8IsAD8oJYiGxZAisj0UwoLwA9qKbJhAaSITD+lxC6Albwq2A9vgdnEJgCs7sUqX6z2xZM+XcM8zIddYNWXoKOgU45NAFjdi1W+XgrCfNh5seG5F0YgNgFYV/fiSZ+umWVY7cw+3vpHIDYBWFf36sjHuFmi1c7s461/BGITgP+UvVli8WWYq4LhGzG8ZZWc2akWAIjBClysxA0LcvhGDMQKK0aYflMtgFURrgqOMlaQgki1AIIEKq2+Ui2AKFfehh0rLAGmWgBYEIoVuFiJGxaA8I0YiBVWjDD9ploAAA7EhLkqGL4RA7FKsbkRgAyjMOvqXt1jYIybOVjtzD7eOiKg5U4vAEFvObovYsC6uhcE65oZympn9vHWAQEX3GkFICSNOLgvqhure7HK14sTzIedF5tynuuGO60AJMkXwwARq3uxyherffGoV9cwD/NhF0Y+afTphjutABQwg6qF9g+rfXXkYxzzQksivY613OkFIMSJ9OKT/MqKytAFd1oBCKI/F5UEG8eGgBvutALIjlf+PrYKOHBRCLjhTiuA4b2HXyNJx4rKhI2jR0BxZnCniawVgGGfkU8YW/5ROgi45MyVAOSMqkOlUzlnCgTccuZKAMO7Dg8rp/xfeCkQSuRf7yRn2nRdCQBehKAfYcst+Qh44cq1AAY7+/r4YjA68n1HUhd/BlcuHbgWAPyJDH0XW27JRcArR54EkFOW7Elu+eWemezJceQeB08CgFtZWXUHCXoT+9wShIDixODGY0qeBWBcXUp5u8c4PD1sBBQnBjce43gWAPwPdfUfFCT3Y59b/AiAC3DiJxNfAkCgwa7+DSTlUexzixEBxYHBhc8UfAsA8WS2qoVIDmCfWxwIyIEcB/5jFyUAvGyQGWpmEfgnIN/S/bEiX2EPDtzb2GcWJQC4G97Tf1pOVC3nrwOgEVFTp31gDuyLjVi0AJAAVDjU3X8dLkZwzC08BIAxsAbmQUQJRABmIrmLEXkzPycwEQlwq+7z1VftzTmMg/MbqACQFm5H5IzKxSpZfmIIQAJpsgeYAttA3FmcBC4A+MYDCZXsWvVWagW/QAIiPpt6sQMMgSUw9enlgmahCMCMiOfSQ919n0IRqo/XEygQXP7rBWbADhi6tPE1LVQBmBmhiKGuvi/Iyso6EnIrnxVMZCxb9dsObIARsAJmltHQdiMRgJk9TmNDnf17oGw5UVkDlasLxh256wU5IIheUMd40aT9o0bTZwltJWozajQenqm3qoJ2AANgAUyADTCKsqZIBWAtDLcxg519fUOdfffgO061pYNdfYvU8Wz1G5BRTaSsZVCbUWNX/9Khrv616vgeYAAsrNhEuR+bAKIskmM5I8ACcMamLEZYAGVBs3ORLABnbMpihAVQFjQ7F8kCcMamLEZYADHTHHf4/wMAAP//x5iU3gAAAAZJREFUAwCcPBlbCzwI4gAAAABJRU5ErkJggg==","purple":"data:image/png;base64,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","sand":"data:image/png;base64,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","dark":"data:image/png;base64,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"};
const systemColorScheme = window.matchMedia("(prefers-color-scheme: dark)");
function applyColorTheme(value, persist = false) {
  const theme = Object.hasOwn(colorThemeNames, value) ? value : "blue";
  const effective = theme === "system" ? (systemColorScheme.matches ? "dark" : "blue") : theme;
  document.documentElement.dataset.colorPreference = theme;
  document.documentElement.dataset.colorTheme = effective;
  updateThemeLogo();
  document.querySelectorAll('input[name="color-theme"]').forEach(input => { input.checked = input.value === theme; });
  document.querySelector('#theme-value').textContent = theme === 'system' ? 'System' : colorThemeNames[theme];
  let message = "Aktives Theme: " + colorThemeNames[theme] + (theme === "system" ? " (" + (effective === "dark" ? "Dunkel" : "Hell") + ")" : "");
  if (persist) {
    try { localStorage.setItem(colorThemeKey, theme); }
    catch { message += " · Die Auswahl konnte nicht dauerhaft gespeichert werden."; }
  }
  const output = document.querySelector("#theme-status");
  if (output) output.textContent = message;
}
function updateThemeLogo() {
  const source = themeLogoSources[document.documentElement.dataset.colorTheme] || themeLogoSources.blue;
  const logo = document.querySelector(".brand-logo");
  const favicon = document.querySelector('link[rel="icon"]');
  if (logo && logo.getAttribute("src") !== source) logo.setAttribute("src", source);
  if (favicon && favicon.getAttribute("href") !== source) favicon.setAttribute("href", source);
}

systemColorScheme.addEventListener("change", () => {
  if (document.documentElement.dataset.colorPreference === "system") applyColorTheme("system");
});
let savedColorTheme = "blue";
try { savedColorTheme = localStorage.getItem(colorThemeKey) || "blue"; } catch {}
applyColorTheme(savedColorTheme);
document.querySelectorAll('input[name="color-theme"]').forEach(input => {
  input.addEventListener("change", () => { if (input.checked) applyColorTheme(input.value, true); });
});

const menuDurationKey = "tasktracker-sb-v1-menu-duration";
const menuDurationInput = document.querySelector("#menu-animation-duration");
const menuDurationValue = document.querySelector("#menu-animation-value");
const menuDurationStatus = document.querySelector("#menu-animation-status");

function applyMenuDuration(persist = false) {
  const duration = menuDurationInput.valueAsNumber;
  const root = document.documentElement;
  root.style.setProperty("--menu-duration", duration + "ms");
  root.toggleAttribute("data-fast-menu-motion", duration > 0 && duration <= 220);
  menuDurationValue.value = duration ? duration + " ms" : "Aus";
  document.querySelector('#animation-value').textContent = menuDurationValue.value;
  menuDurationInput.setAttribute("aria-valuetext", duration ? duration + " Millisekunden" : "Aus");
  if (persist) {
    menuDurationStatus.hidden = true;
    try { localStorage.setItem(menuDurationKey, String(duration)); }
    catch {
      menuDurationStatus.textContent = "Die Einstellung konnte nicht gespeichert werden und gilt für diese Sitzung.";
      menuDurationStatus.hidden = false;
    }
  }
}

try {
  const saved = localStorage.getItem(menuDurationKey);
  if (saved !== null && /^\d+$/.test(saved)) {
    const duration = Number(saved);
    if (duration >= Number(menuDurationInput.min) && duration <= Number(menuDurationInput.max) && duration % Number(menuDurationInput.step) === 0) {
      menuDurationInput.value = String(duration);
    }
  }
} catch {}
applyMenuDuration();
menuDurationInput.addEventListener("input", () => applyMenuDuration(true));
document.querySelector("#menu-animation-reset").addEventListener("click", () => {
  menuDurationInput.value = menuDurationInput.defaultValue;
  applyMenuDuration(true);
});


const menu = document.querySelector("#side-menu");
const menuToggle = document.querySelector(".menu-toggle");
const menuClose = document.querySelector(".menu-close");
const mobileLayout = window.matchMedia("(width < 1000px)");
const collapseNav = document.getElementById("nav-collapse");
function setCompactNav(compact) {
  menu.classList.toggle("is-compact", compact);
  collapseNav.setAttribute("aria-expanded", String(!compact));
  collapseNav.title = compact ? "Seitenmenü ausklappen" : "Seitenmenü einklappen";
  collapseNav.setAttribute("aria-label", collapseNav.title);
}
try { setCompactNav(localStorage.getItem("tasktracker-nav-compact") === "1"); } catch {}
collapseNav.onclick = () => {
  setCompactNav(!menu.classList.contains("is-compact"));
  try { localStorage.setItem("tasktracker-nav-compact", menu.classList.contains("is-compact") ? "1" : "0"); } catch {}
};
document.getElementById("nav-projects").onclick = () => {
  collapseNav.click();
  const first = menu.querySelector("#nav-pins button, #scope-all:not([hidden]), .tracker-title");
  (first || collapseNav).focus();
};
document.getElementById("nav-create").onclick = async () => {
  await closeMobileMenu();
  document.getElementById("new-task").click();
};
document.getElementById("nav-add-project").onclick = async () => {
  await closeMobileMenu();
  if (!document.getElementById("new-task").disabled) {
    try { views.editor.newTask({key:"new", space:cloudLink?.fileId}); }
    catch (error) { cx.say(error.message); }
  }
};
document.getElementById("nav-search").onclick = async () => {
  await closeMobileMenu();
  if (activeView !== "home") {
    await new Promise(resolve => {
      window.addEventListener("hashchange", resolve, {once:true});
      location.hash = "aufgaben";
    });
    if (activeView !== "home") return;
  }
  const toggle = document.getElementById("search-toggle");
  if (toggle.getAttribute("aria-expanded") !== "true") toggle.click();
  document.getElementById("filter-search").focus();
};

async function closeMobileMenu() {
  if (!mobileLayout.matches || !menu.open || menu.inert) return;
  menu.inert = true;
  menuToggle.setAttribute("aria-expanded", "false");
  // Without overlay transitions, close() removes the dialog before it can fade out.
  if (!CSS.supports("overlay: auto")) {
    const fade = menu.getAnimations().find(animation => animation.transitionProperty === "opacity");
    if (fade) await fade.finished.catch(() => {});
    if (!mobileLayout.matches || !menu.open || !menu.inert) return;
  }
  menu.close();
  menuToggle.focus({ preventScroll: true });
}

document.querySelector("#mobile-new-task").addEventListener("click", () => document.querySelector("#new-task").click());

menuToggle.addEventListener("click", () => {
  if (!mobileLayout.matches || menu.open) return;
  menu.inert = false;
  menu.showModal();
  menuToggle.setAttribute("aria-expanded", "true");
  menuClose.focus({ preventScroll: true });
});

menuClose.addEventListener("click", closeMobileMenu);
menu.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeMobileMenu();
});

// Only a click that both begins and ends outside the panel closes it.
function isOutsideMenu(event) {
  const bounds = menu.getBoundingClientRect();
  return event.clientX < bounds.left || event.clientX > bounds.right ||
    event.clientY < bounds.top || event.clientY > bounds.bottom;
}
let pointerStartedOutside = false;
menu.addEventListener("pointerdown", (event) => {
  pointerStartedOutside = event.target === menu && isOutsideMenu(event);
});
menu.addEventListener("pointercancel", () => { pointerStartedOutside = false; });
menu.addEventListener("click", (event) => {
  if (pointerStartedOutside && event.target === menu && isOutsideMenu(event)) closeMobileMenu();
  pointerStartedOutside = false;
});

function updateMenuLayout() {
  const focusWasInMenu = menu.contains(document.activeElement);
  const focusWasOnToggle = document.activeElement === menuToggle;
  if (menu.open) menu.close();
  menu.inert = mobileLayout.matches;
  menuToggle.setAttribute("aria-expanded", "false");
  pointerStartedOutside = false;
  if (!mobileLayout.matches) {
    // The desktop sidebar is part of the layout, not a newly opened dialog.
    // Setting open directly avoids show() moving focus on initial page load.
    menu.setAttribute("open", "");
    if (focusWasInMenu || focusWasOnToggle) menu.querySelector("a").focus({ preventScroll: true });
  } else if (focusWasInMenu) {
    menuToggle.focus({ preventScroll: true });
  }
}

mobileLayout.addEventListener("change", updateMenuLayout);
updateMenuLayout();

// A closing disclosure can still be painted while its controls are inactive.
document.addEventListener("toggle", event => {
  const details = event.target;
  if (details.tagName !== "DETAILS" || details.classList.contains("editor-actions-menu")) return;
  const summary = details.querySelector(":scope > summary");
  if (!details.open && details.contains(document.activeElement) && !summary?.contains(document.activeElement)) {
    summary?.focus({ preventScroll: true });
  }
  for (const child of details.children) {
    if (child !== summary) child.inert = !details.open;
  }
}, true);

let tasks = [];
let browserFreeTime;
let browserProjectOrder = [];
let browserProjectStyles = [];
let tasksLoaded = false;
let fileDocument = null;
let fileHandle = null;
let fileBaseline = null;
let fileAutoSaveTimer = null;
let fileAutoSaveBlocked = false;
let resumeApprovedDraft = false;
let fileName = "";
let fileDirty = false;
let fileBusy = true;
let savingTask = false;
let trackerFolder = null;
let recentTracker = null;
let piRevision = null;
let piConnection = null;
let piConnectionMessage = "";
let cloudSpaces = null;
let invitationTarget = null;
let peopleSearchVersion = 0, membershipVersion = 0;
let selectedShareProject = '';
const cloudElement = id => document.getElementById('cloud-' + id);
let cloudLink = null, cloudReady = false, cloudBusy = false, cloudSyncBusy = false;
let cloudConflict = false, cloudMessage = '', cloudNextSync = 0;
let piBaseDocument = null;
let piSaveTimer = null;
let piSaveBlockedRevision = null;
let piSaveRetryAt = 0;
let pendingFileDraft = null;
let fileMessage = "";
let completionUndo = null;
function routeView() {
  switch (location.hash) {
    case "#projekt": if (history.state?.key) return "project"; return "today";
    case "#papierkorb": return "trash";
    case "#nutzer": return "users";
    case "#einstellungen": return "settings";
    case "#notizen": return "notes";
    case "#statistik": return "stats";
    case "#zeiterfassung": return "time";
    case "#woche": return "week";
    case "#aufgaben": case "#start": case "#erledigt": return "home";
    default: return "today";
  }
}
let activeView = routeView();

const documentRevisions = new WeakMap();
function documentRevision() {
  if (!fileDocument) return null;
  if (!documentRevisions.has(fileDocument)) documentRevisions.set(fileDocument, Symbol());
  return documentRevisions.get(fileDocument);
}

function displayTaskRecord(id) {
  const other = taskScope.remote(id);
  return other ? other.space.doc.tasks.find(t => t.id === other.rawId) : readTask(id);
}
function readTask(id) {
  return (fileDocument ? fileDocument.tasks : tasks).find(task => task.id === id);
}

// Cross-tracker view: presentation keys never enter a tracker document or export.
// The active tracker keeps its normal offline and merge path. Other trackers use
// their own revision-checked writes, without replacing the open working copy.
function createTaskScope() {
  const notice = document.getElementById('scope-notice');
  const target = document.getElementById('task-destination');
  const records = new Map();
  const allToggle = document.getElementById('scope-all');
  allToggle.addEventListener('click', () => { toggle(true); closeMobileMenu(); });
  let context = '', enabled = false, generation = 0, pending = false;
  let previousTasks, projected = [], labels = new Map(), origins = new Map(), signature = '';
  let nextPoll = 0, loaded = false, issues = 0;
  let accountKey = '';
  const sessionKey = () => trackerCloud.session && cloudLink && cloudLink.accountId === trackerCloud.session.accountId &&
    trackerCloud.config?.clientId === cloudLink.clientId ? JSON.stringify([cloudLink.clientId,cloudLink.accountId]) : '';
  const active = () => enabled && !!accountKey && accountKey === sessionKey();
  function preference(value) {
    try { localStorage.setItem('tracker-scope-v1:' + accountKey, value ? 'all' : 'single'); } catch {}
  }
  function invalidate() { previousTasks = null; }
  function reset() {
    generation++; pending = loaded = false; nextPoll = issues = 0;
    records.clear(); origins.clear(); projected = []; labels.clear(); signature = ''; invalidate();
    notice.hidden = true;
  }
  function controls() {
    const key = sessionKey();
    if (key !== accountKey) {
      reset();
      accountKey = key;
      enabled = !!key;
      try { if (key) enabled = localStorage.getItem('tracker-scope-v1:' + key) !== 'single'; } catch {}
    }
    const spaces = key ? cloudSpaces || [] : [];
    const available = spaces.length > 1 && spaces.some(space => space.id === cloudLink.fileId);
    if (!available && enabled && cloudSpaces) { enabled = false; reset(); }
    const id = key ? cloudLink.fileId : '';
    if (context !== id) {
      // A late response from the previous space must never become a write target.
      reset(); context = id;
    }
    allToggle.hidden = !available;
    allToggle.setAttribute('aria-pressed',String(active()));
    allToggle.disabled = !canChangeFile() || trackerDraftPending();
    const options = JSON.stringify(spaces.map(space => [space.id,space.title,space.owner_id,space.personal]));
    if (signature !== options) {
      signature = options;
      invalidate(); nextPoll = 0;
    }
    document.body.classList.toggle('all-trackers', active());

    if (active() && !pending && !loaded && tasksLoaded && Date.now() >= nextPoll) queueMicrotask(refresh);
    if (active()) status();
    if (!active()) notice.hidden = true;
    document.getElementById('scope-retry').hidden = !active() || !issues;
  }
  function toggle(value, switched = false) {
    if (!sessionKey() || (!switched && (!canChangeFile() || trackerDraftPending() || views.editor.isOpen()))) return;
    if (value && !cloudSpaces?.some(s => s.id !== cloudLink.fileId)) return;
    enabled = value; preference(enabled); reset();
    views.home.clearProjectFilter();
    document.getElementById('day-project').value = '';
    controls(); updateProjectOptions(); refreshHomeTasks(); updateFileStatus();
  }
  function chooseOne(switched = false) { if (active()) toggle(false,switched); }
  function status() {
    notice.hidden = !active() || (!issues && loaded);
    document.getElementById('scope-retry').hidden = !issues;
    notice.textContent = issues ? 'Unvollständige Ansicht · ' + issues + ' Tracker nicht verfügbar. ' :
      'Aufgaben aus allen Trackern werden geladen …';
  }

  async function refresh() {
    if (!active() || pending || !canChangeFile() || cloudBusy || views.editor.isOpen() || document.hidden ||
        views.home.checklistRefreshDelay() || views.week.isDragging() || views.today.isDragging()) return;
    const token = generation, actor = trackerCloud.session, opened = cloudLink.fileId;
    const valid = () => token === generation && actor === trackerCloud.session && active() && cloudLink.fileId === opened;
    pending = true;
    nextPoll = Date.now() + 15000;
    let changed = false;
    try {
      const spaces = loaded ? await trackerCloud.spaces() : cloudSpaces;
      if (!valid()) return;
      if (!spaces.some(space => space.id === opened)) {
        records.clear(); invalidate(); cloudNextSync = 0; issues = 1; loaded = true;
        installCloudSpaces(spaces); controls(); refreshHomeTasks(); return;
      }
      const next = new Map();
      let missing = 0;
      const queue = spaces.filter(space => space.id !== opened);
      async function loadSpace() {
        while (queue.length && valid()) {
          const space = queue.shift();
          const cached = records.get(space.id);
          try {
            if (cached && cached.etag === '"' + space.revision + '"') {
              next.set(space.id,cached);
              continue;
            }
            const result = await trackerCloud.get(space.id);
            if (!valid()) return;
            if (result.id !== space.id) throw Error('Tracker-Zuordnung hat sich geändert.');
            next.set(space.id, { ...result, tasks: trackerFiles.toTasks(result.document) });
          } catch { missing++; }
        }
      }
      await Promise.all([loadSpace(),loadSpace(),loadSpace()]);
      if (!valid()) return;
      if (!canChangeFile() || views.editor.isOpen() || views.home.isProjectDragging() || views.week.isDragging() || views.today.isDragging() ||
          views.home.checklistRefreshDelay()) { nextPoll = Date.now() + 1000; return; }
      const listChanged = !trackerMerge.equal(spaces, cloudSpaces);
      changed = !loaded || listChanged || records.size !== next.size || [...next].some(([id,item]) => records.get(id) !== item);
      records.clear();
      for (const [id,item] of next) records.set(id,item);
      if (listChanged) installCloudSpaces(spaces);
      issues = missing; loaded = true;
    } catch {
      if (!valid()) return;
      records.clear(); changed = true; loaded = true; issues = Math.max(1,(cloudSpaces?.length || 1)-1);
    } finally {
      if (token === generation) {
        pending = false;
        if (changed) {
          invalidate(); controls(); updateProjectOptions(); refreshHomeTasks(); updateFileStatus();
        }
        status();
      }
    }
  }
  function poll() {
    if (active() && !document.hidden && Date.now() >= nextPoll) refresh();
  }
  function retry() { nextPoll = 0; poll(); }
  setInterval(poll, 1500);
  window.addEventListener('online',retry);
  document.addEventListener('visibilitychange',retry);
  document.getElementById('scope-retry').addEventListener('click',retry);
  window.addEventListener('pageshow', event => { if (event.persisted) retry(); });
  function uniqueLabel(space) {
    return space.title + (cloudSpaces.filter(s => s.title === space.title).length > 1 ? ' · ' + space.id.slice(-6) : '');
  }
  function sources() {
    if (!active()) return [];
    return (cloudSpaces || []).flatMap(space => {
      const current = space.id === cloudLink.fileId;
      const cached = records.get(space.id);
      if (!current && !cached) return [];
      const doc = current ? fileDocument : cached.document;
      return [{ id: space.id, owner: space.owner_id, title: space.title, current, doc, etag: current ? cloudLink.etag : cached.etag,
        tasks: current ? tasks : cached.tasks }];
    });
  }
  function projectTasks() {
    if (!active()) return tasks;
    if (previousTasks === tasks) return projected;
    const spaces = sources();
    const skip = new Set();
    // A linked project's own workspace mirrors the owner's original project.
    // Never collapse coincident IDs from unrelated trackers or different owners.
    for (const child of spaces) {
      const key = child.doc.sharedProjectId;
      if (!key) continue;
      const parents = spaces.filter(parent => parent.owner === child.owner && !parent.doc.sharedProjectId &&
        parent.doc.projects.some(p => p.id === key));
      if (parents.length !== 1) continue;
      const root = parents[0], preferred = child.current ? child : root, other = child.current ? root : child;
      const ids = new Set(preferred.tasks.filter(t => t.projectId === key).map(t => t.id));
      for (const t of other.tasks) if (t.projectId === key && ids.has(t.id)) skip.add(t);
    }
    const items = [], byId = new Map(), byProject = new Map();
    const reserved = new Set(tasks.map(task => task.id));
    for (const space of spaces) {
      const name = uniqueLabel(space);
      space.label = name;
      for (const task of space.tasks) {
        if (skip.has(task)) continue;
        let id = task.id;
        if (!space.current) {
          id = 'tt:' + JSON.stringify([space.id,task.id]);
          while (reserved.has(id)) id = ':' + id;
          reserved.add(id);
        }
        const projectId = space.current && task.projectId ? task.projectId : JSON.stringify([space.id, task.projectId || '',task.project || '']);
        const project = name + ' · ' + (task.project || 'Ohne Projekt');
        byProject.set(projectId,project);
        byId.set(id,{ space, rawId: task.id, task });
        items.push({ ...task, id, projectId, project });
      }
      if (!space.current && space.doc.freeTimeTracking?.startedAt != null) {
        let id = 'free:' + space.id;
        while (reserved.has(id)) id = ':' + id;
        reserved.add(id);
        byId.set(id,{ space, rawId: '', task: { id, title: 'Ohne Aufgabe · ' + name, project: name, timeTracking: space.doc.freeTimeTracking } });
      }
    }
    previousTasks = tasks; projected = items; labels = byProject; origins = byId;
    return items;
  }
  function source(id) {
    if (!active() || !id) return;
    projectTasks();
    return origins.get(id);
  }
  function remote(id) {
    const ref = source(id);
    return ref && !ref.space.current ? ref : null;
  }
  function targetSpace(id) {
    if (!id || id === cloudLink?.fileId) return null;
    const space = sources().find(space => space.id === id);
    if (!space) throw Error('Dieser Tracker steht nicht mehr zur Verfügung.');
    return space;
  }
  function projectOptions(id) {
    const foreign = remote(id);
    if (!foreign) return views.home.projectMenuEntries();
    return [...trackerFiles.projectLabels(foreign.space.doc)].map(([key,title]) => ['id:' + key,title]);
  }
  function titleFor(id) {
    return source(id)?.space.label || cloudLink?.title || '';
  }
  function freeTimers() { return sources().map(space => [uniqueLabel(space), space.doc.freeTimeTracking]); }
  function timerTasks() {
    const list = projectTasks().filter(t => !t.deletedAt);
    if (active()) for (const entry of origins.values()) if (entry.rawId === '') list.push(entry.task);
    return list;
  }
  function fillProjects() {
    const destination = targetSpace(target.value);
    const doc = destination?.doc || fileDocument;
    const choices = [...trackerFiles.projectLabels(doc)].map(([key,label]) => new Option(label,'id:' + key));
    const input = document.getElementById('task-project');
    if (!doc.sharedProjectId) choices.unshift(new Option('Ohne Projekt',''));
    if (!doc.sharedProjectId) choices.push(new Option('Neues Projekt …','new'));
    input.replaceChildren(...choices);
    input.value = doc.sharedProjectId ? 'id:' + doc.sharedProjectId : '';
    input.dispatchEvent(new Event('change'));
    document.getElementById('task-storage-note').textContent = 'Wird in „' + target.selectedOptions[0].textContent + '“ gespeichert.';
  }
  function prepareNewTask() {
    target.parentElement.hidden = !active();
    target.replaceChildren();
    if (!active()) {
      if (fileDocument) views.editor.updateProjectOptions(views.home.projectMenuEntries());
      return;
    }
    projectTasks();
    const list = sources();
    const chosen = activeView === 'today' ? document.getElementById('day-project').value : '';
    const preferred = projected.find(t => !t.deletedAt && 'id:' + t.projectId === chosen);
    target.replaceChildren(...list.map(space => new Option(uniqueLabel(space),space.id)));
    target.value = source(preferred?.id)?.space.id || cloudLink.fileId;
    fillProjects();
    if (preferred) {
      const id = source(preferred.id)?.task.projectId;
      if (id) document.getElementById('task-project').value = 'id:' + id;
    }
  }
  target.addEventListener('change', fillProjects);

  async function save(space, next) {
    if (!active() || space.id === cloudLink.fileId || records.get(space.id)?.document !== space.doc) {
      throw Error('Der Tracker hat sich geändert. Bitte die Ansicht aktualisieren.');
    }
    if (!navigator.onLine) throw Error('Offline. Bitte stelle die Verbindung wieder her oder öffne den Tracker einzeln.');
    const actor = trackerCloud.session;
    const existing = await taskStorage.loadCloudCache(cloudScope(space.id));
    if (existing?.working && !trackerMerge.equal(existing.working,existing.base)) {
      throw Error('„' + space.title + '“ hat lokale Änderungen. Bitte diesen Tracker zuerst synchronisieren.');
    }
    if (!active() || actor !== trackerCloud.session || records.get(space.id)?.document !== space.doc) throw Error('Bitte neu laden.');
    trackerMerge.validate(next);
    const nextTasks = trackerFiles.toTasks(next);
    let response;
    try {
      response = await trackerCloud.put(space.id,next,space.etag);
    } catch (error) {
      nextPoll = 0;
      if (error.conflict) throw Error('„' + space.title + '“ wurde inzwischen geändert. Bitte die Ansicht aktualisieren und erneut versuchen.');
      throw error;
    }
    if (actor !== trackerCloud.session || !active() || response.id !== space.id) throw Error('Speicherstand für das bisherige Konto bitte prüfen.');
    records.set(space.id,{ ...response, tasks: nextTasks });
    if (completionUndo?.document === space.doc) completionUndo.document = response.document;
    invalidate(); nextPoll = 0;
    return response.document;
  }
  function find(id) { return source(id)?.task || tasks.find(task => task.id === id); }
  return { active, controls, find, refresh, retry, chooseOne, toggle, source, remote, save, projectOptions, titleFor,
    sources,uniqueLabel,
    targetSpace, prepareNewTask, freeTimers, timerTasks, projectTasks, get labels() { projectTasks(); return labels; } };
}

const taskScope = createTaskScope();

// Views own their UI state and use these readers and commands for shared tracker data.
const viewApp = Object.freeze({
  get tasks() { return taskScope.projectTasks(); },
  get localTasks() { return tasks; },
  taskScope,
  get hasDocument() { return !!fileDocument; },
  projectOrder: () => fileDocument ? fileDocument.projectOrder || [] : browserProjectOrder,
  trackerGroups, switchSidebarTracker,
  get sharedProjectId() { return cloudLink && fileDocument?.sharedProjectId; },
  projectLabels: () => fileDocument ? trackerFiles.projectLabels(fileDocument) : new Map(),
  documentRevision, readTask: displayTaskRecord,
  get view() { return activeView; },
  get loaded() { return tasksLoaded; },
  get saving() { return savingTask; },
  get fileBusy() { return fileBusy; },
  get savingSubtasks() { return quickSubtaskSaving; },
  documentKey: () => fileDocument?.id || fileDocument?.name || "browser",
  editorDraftScope: () => cloudLink ? ["cloud", cloudLink.scope] : fileDocument ? ["file", fileDocument.id || fileName] : ["browser"],
  repeatSemester: () => fileDocument ? fileDocument.semester : currentSemester(),
  beginTaskSave: () => { savingTask = true; },
  endTaskSave: () => { savingTask = false; },
  canChangeFile, hasPendingDraft: trackerDraftPending, currentSemester, openSemesterDialog,
  freeTimers: () => taskScope.active() ? taskScope.freeTimers() :
    [["", fileDocument ? fileDocument.freeTimeTracking : browserFreeTime]],
  editingStorageMessage, localDateKey, timeTargets, changeTime,
  refreshTasks: refreshHomeTasks, closeMobileMenu, updateView, updateFileStatus, showFileError,
  updateProjectOptions, persistNewTask, persistTaskDetails, trashTask: trashTaskFromEditor,
  persistProjectOrder, persistPlannedDate, saveQuickSubtask, completeTask: completeTaskFromCard
});
// Daily activity derives from recorded work and actual completions, never from planned dates.
function createStatisticsView(app, views) {
  const get = name => document.getElementById("stats-" + name);
  const project = get("project"), period = get("period");
  const dayFormat = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const monthFormat = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" });
  const pageSize = 14;
  let limit = pageSize, scope, refresh;
  get("breakdown").open = matchMedia("(min-width: 1050px)").matches;

  function element(tag, style, text) {
    const node = document.createElement(tag);
    if (style) node.className = style;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function duration(ms) {
    if (!ms) return "0 min";
    if (ms < 60000) return "< 1 min";
    const minutes = Math.round(ms / 60000), hours = Math.floor(minutes / 60);
    return hours ? hours + " h" + (minutes % 60 ? " " + minutes % 60 + " min" : "") : minutes + " min";
  }
  function dateOnly(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value;
  }

  // Split at local midnight, including days with a daylight-saving transition.
  function splitWork(start, ms, add) {
    if (!(ms > 0)) return;
    const end = start + ms;
    // Keep an implausibly long or unrepresentable imported interval out of the calendar.
    if (!Number.isFinite(new Date(end).getTime()) || !Number.isFinite(new Date(start).getTime()) || ms > 3660 * 86400000) {
      add("").ms += ms;
      return;
    }
    while (start < end) {
      const day = new Date(start);
      const next = new Date(start);
      next.setHours(24, 0, 0, 0);
      const until = next > start ? Math.min(+next, end) : end;
      add(app.localDateKey(day)).ms += until - start;
      start = until;
    }
  }

  function collect(now) {
    const days = new Map();
    const projects = new Map(app.taskScope?.active() ? [] : views.home.projectMenuEntries());
    let running = false;
    function record(task, key, name, timer) {
      projects.set(key, name);
      function row(day) {
        if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) day = "";
        if (!days.has(day)) days.set(day, new Map());
        const groups = days.get(day);
        if (!groups.has(key)) groups.set(key, new Map());
        const rows = groups.get(key);
        if (!rows.has(task)) rows.set(task, { task, ms: 0, done: false, steps: [] });
        return rows.get(task);
      }
      if (task?.completed) {
        const at = views.home.completionTimestamp(task);
        const day = dateOnly(task.completedAt) ? task.completedAt : at === null ? "" : app.localDateKey(new Date(at));
        row(day).done = true;
      }
      for (const step of task?.checklist || []) {
        if (step?.done === true && typeof step.text === "string") row(dateOnly(step.subtaskDoneOn) ? step.subtaskDoneOn : "").steps.push(step.text);
      }
      if (!timer) return;
      let recorded = 0;
      for (const entry of timer.entries) {
        splitWork(entry.at, entry.durationMs, row);
        recorded += entry.durationMs;
      }
      if (timer.totalMs > recorded) row("").ms += timer.totalMs - recorded;
      if (timer.startedAt !== null && (timer.mode === "standard" || timer.phase === "focus")) {
        running = true;
        splitWork(timer.startedAt, taskTime.elapsed(timer, +now) - timer.elapsedMs, row);
      }
    }
    for (const task of app.tasks) {
      if (!task.deletedAt) record(task, views.home.projectKey(task), task.project?.trim() || "Ohne Projekt", task.timeTracking);
    }
    for (const [label, timer] of app.freeTimers()) {
      if (timer) record(null, "free:" + label, label ? label + " · Freier Timer" : "Freier Timer", timer);
    }
    return { days, projects, running };
  }

  function options(select, choices, value) {
    const key = JSON.stringify(choices);
    if (select.dataset.choices !== key) {
      select.replaceChildren(...choices.map(([id, name]) => new Option(name, id)));
      select.dataset.choices = key;
    }
    select.value = value;
    if (select.selectedIndex < 0) select.selectedIndex = 0;
  }
  function showDay(day, groups, names, today) {
    const section = element("section", "stats-day");
    const total = groups.reduce((sum, group) => sum + group.ms, 0);
    if (day) {
      const header = element("h2");
      const date = element("time", "", (day === today ? "Heute · " : "") + dayFormat.format(new Date(day + "T12:00")));
      date.dateTime = day;
      header.append(date);
      if (total) header.append(element("span", "stats-duration", duration(total)));
      section.append(header);
    }
    for (const { key, rows, ms } of groups) {
      const group = element("div", "stats-group");
      const heading = element("h3");
      heading.append(element("span", "", names.get(key)));
      if (ms && groups.length > 1 && rows.length > 1) heading.append(element("span", "stats-duration", duration(ms)));
      group.append(heading);
      const list = element("ul");
      for (const row of rows) {
        const item = element("li");
        const line = element("div", "stats-line");
        line.append(row.task ? views.editor.createTaskButton(row.task) : element("span", "", "Ohne Aufgabe"));
          if(row.task)cx.task(line,row.task);
        const meta = element("span", "stats-meta");
        if (row.done) meta.append(element("span", "stats-finished", "Erledigt"));
        if (row.ms && (!day || rows.length > 1 || groups.length > 1)) meta.append(element("span", "stats-duration", duration(row.ms)));
        if (meta.childElementCount) line.append(meta);
        item.append(line);
        if (row.steps.length) {
          const steps = element("ul", "stats-step-list");
          steps.setAttribute("aria-label", "Erledigte Unteraufgaben");
          for (const text of row.steps) steps.append(element("li", "", text));
          item.append(steps);
        }
        list.append(item);
      }
      group.append(list);
      section.append(group);
    }
    return section;
  }

  function showBreakdown(totals, names, count) {
    const bars = [];
    for (const [key, data] of [...totals].sort((a, b) => b[1].days - a[1].days || b[1].ms - a[1].ms)) {
      if (!data.days) continue;
      const button = element("button", "stats-bar");
      button.type = "button";
      button.title = "Nach diesem Projekt filtern";
      button.append(element("span", "", names.get(key)), element("strong", "", data.days + (data.days === 1 ? " Tag" : " Tage")));
      const track = element("span", "stats-track");
      track.style.setProperty("--share", data.days / count * 100 + "%");
      button.append(track);
      button.addEventListener("click", () => { selectProject(key); project.focus({ preventScroll: true }); });
      cx.stats(button,key,names.get(key));
      bars.push(button);
    }
    get("bars").replaceChildren(...bars);
    get("breakdown").hidden = bars.length < 2;
  }

  // Lay out calendar dates as whole days, independent of DST and timer duration.
  const wide = matchMedia("(min-width: 1120px)");
  const dateRange = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const weekdays = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  const dayMs = 86400000;
  let minutes = false, anchor = "", picked = null;

  function resetMap() {
    anchor = "";
    picked = null;
  }
  function showMap(calendar, names, today, range, since, through) {
    const grid = get("grid"), panel = get("selection");
    get("map").hidden = !calendar.size;
    if (!calendar.size) {
      resetMap();
      panel.hidden = true;
      grid.replaceChildren();
      get("picked").replaceChildren();
      return;
    }
    const width = wide.matches && range !== "7" ? 14 : 7;
    const month = range && !since ? range : "";
    const last = calendar.keys().next().value;
    let end = Date.parse(through);
    if (month && !today.startsWith(month)) {
      const monthEnd = new Date(month + "-01");
      end = monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
    }
    end = Math.max(end, Date.parse(last));
    const start = since ? Date.parse(since) : month ? Date.parse(month + "-01") : -Infinity;
    const block = day => Math.floor((end - Date.parse(day)) / (width * dayMs));
    // Calendar keys arrive newest first. Skip windows without activity.
    const windows = new Map();
    for (const day of calendar.keys()) if (!windows.has(block(day))) windows.set(block(day), day);
    const pages = [...windows.keys()];
    const index = Math.max(0, pages.indexOf(block(picked?.day || anchor)));
    const until = end - pages[index] * width * dayMs;
    const from = Math.max(start, until - (width - 1) * dayMs);
    const dates = [];
    for (let at = from; at <= until; at += dayMs) dates.push(new Date(at));
    const label = dateRange.formatRange ? dateRange.formatRange(new Date(from), new Date(until))
      : dateRange.format(from) + " – " + dateRange.format(until);
    if (get("dates").textContent !== label) get("dates").textContent = label;
    for (const [id, offset] of [["prev", 1], ["next", -1]]) {
      const nav = get(id), target = windows.get(pages[index + offset]);
      nav.disabled = !target;
      nav.onclick = () => {
        anchor = target;
        picked = null;
        render();
        if (nav.disabled) get(id === "prev" ? "next" : "prev").focus({ preventScroll: true });
      };
    }
    for (const [id, mode] of [["count", false], ["minutes", true]]) {
      get(id).setAttribute("aria-pressed", String(mode === minutes));
    }

    const head = element("thead"), body = element("tbody"), top = element("tr");
    const corner = element("th", "activity-name", "Projekt");
    corner.scope = "col";
    top.append(corner);
    head.append(top);
    const rows = new Map();
    for (const date of dates) {
      const day = date.toISOString().slice(0, 10);
      const th = element("th");
      th.scope = "col";
      const stamp = element("time", "", weekdays[date.getUTCDay()]);
      stamp.dateTime = day;
      stamp.append(element("strong", "", date.getUTCDate()));
      if (day === today) stamp.setAttribute("aria-current", "date");
      th.append(stamp);
      top.append(th);
      for (const group of calendar.get(day) || []) {
        if (!rows.has(group.key)) rows.set(group.key, new Map());
        rows.get(group.key).set(day, group);
      }
    }
    const focus = grid.contains(document.activeElement) ? document.activeElement.dataset.cell : "";
    let selected, restore, special = false;
    for (const [key, values] of [...rows].sort(([a], [b]) => names.get(a).localeCompare(names.get(b), "de"))) {
      const tr = element("tr");
      const name = element("th", "activity-name", names.get(key));
      name.scope = "row";
      tr.append(name);
      for (const date of dates) {
        const day = date.toISOString().slice(0, 10), group = values.get(day);
        const td = element("td");
        tr.append(td);
        if (!group) {
          td.append(element("span", "activity-blank"));
          continue;
        }
        const count = group.rows.filter(row => row.task).length;
        const amount = minutes ? group.ms : count;
        const label = minutes ? (amount < 60000 ? "<1" : Math.round(amount / 60000)) : count;
        const button = element("button", "activity-cell", amount ? label : "•");
        if (!amount) special = true;
        button.type = "button";
        button.dataset.cell = JSON.stringify([key, day]);
        button.dataset.level = minutes ? Math.min(4, 1 + Math.floor(amount / 1800000)) : Math.max(1, Math.min(4, count));
        const active = picked?.key === key && picked.day === day;
        button.setAttribute("aria-pressed", String(active));
        button.setAttribute("aria-controls", "stats-selection");
        const summary = [names.get(key), dateRange.format(date), count ? count + (count === 1 ? " Aufgabe" : " Aufgaben") : "",
          group.ms ? duration(group.ms) : "Keine Zeit erfasst"].filter(Boolean).join(" · ");
        button.setAttribute("aria-label", summary);
        button.title = [summary, ...group.rows.slice(0, 4).map(row => row.task?.title)].filter(Boolean).join("\n");
        cx.stats(button,key,summary,day);
        button.addEventListener("click", () => {
          picked = active ? null : { key, day };
          anchor = day;
          render();
          if (picked) panel.scrollIntoView({ block: "nearest" });
        });
        if (active) selected = group;
        if (button.dataset.cell === focus) restore = button;
        td.append(button);
      }
      body.append(tr);
    }
    grid.style.setProperty("--columns", dates.length);
    grid.replaceChildren(head, body);
    restore?.focus({ preventScroll: true });
    get("guide").textContent = (minutes ? "Arbeitsminuten" : "Bearbeitete Aufgaben") + " pro Tag. Feld für Details auswählen." +
      (special ? (minutes ? " • Ohne erfasste Zeit" : " • Freier Timer") : "");
    if (!selected) picked = null;
    panel.hidden = !selected;
    get("picked").replaceChildren(...(selected ? [showDay(picked.day, [selected], names, today)] : []));
  }
  for (const id of ["count", "minutes"]) get(id).addEventListener("click", () => {
    minutes = id === "minutes";
    render();
  });
  function closeSelection() {
    picked = null;
    get("grid").querySelector('[aria-pressed="true"]')?.focus();
    render();
  }
  get("close").addEventListener("click", closeSelection);
  get("map").addEventListener("keydown", event => {
    if (event.key === "Escape" && picked) closeSelection();
  });
  wide.addEventListener("change", () => { if (app.view === "stats") render(); });

  function render(now = new Date(), chosen) {
    clearTimeout(refresh);
    if (app.view !== "stats" || !app.loaded) return;
    const currentScope = JSON.stringify([app.editorDraftScope(), app.taskScope?.active()]);
    if (currentScope !== scope) {
      scope = currentScope;
      project.value = period.value = "";
      resetMap();
      limit = pageSize;
      get("undated").open = false;
    }
    const { days, projects, running } = collect(now);
    const sorted = [...days.keys()].sort().reverse();
    const months = [...new Set(sorted.filter(Boolean).map(day => day.slice(0, 7)))];
    options(period, [["", "Gesamter Zeitraum"], ["7", "Letzte 7 Tage"], ["30", "Letzte 30 Tage"], ["semester", "Semester"],
      ...months.map(month => [month, monthFormat.format(new Date(month + "-01T12:00"))])], period.value);
    const byName = (a, b) => projects.get(a).localeCompare(projects.get(b), "de");
    options(project, [["", "Alle Projekte"], ...[...projects.keys()].sort(byName).map(key => [key, projects.get(key)])],
      chosen ?? project.value);
    views.home.updateProjectSelection();
    const today = app.localDateKey(now), range = period.value;
    const semester = range === "semester" ? views.week.semesterPeriod() : null;
    const missingSemester = range === "semester" && !semester;
    const since = semester ? app.localDateKey(semester.start) : range === "7" || range === "30"
      ? app.localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - Number(range) + 1)) : "";
    const through = semester ? app.localDateKey(semester.end) : today;
    get("semester").hidden = range !== "semester";
    let caption = missingSemester ? "Noch kein Semester eingerichtet." : "";
    if (semester) {
      const format = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" });
      caption = semester.title + " · " + format.format(semester.start) + " – " + format.format(semester.end);
    }
    if (get("term").textContent !== caption) {
      get("term").textContent = caption;
      resetMap();
    }
    const totals = new Map(), history = [], calendar = new Map();
    let time = 0, done = 0, steps = 0, count = 0, legacy = null;
    const focused = document.activeElement;
    const restoreTask = get("list").contains(focused) || get("legacy").contains(focused)
      ? [focused.dataset.taskId, focused.closest(".stats-day")?.querySelector("time")?.dateTime] : null;
    for (const day of sorted) {
      if (missingSemester || (since ? day < since || day > through : !day.startsWith(range))) continue;
      const entries = days.get(day), groups = [];
      for (const key of [...entries.keys()].sort(byName)) {
        if (project.value && project.value !== key) continue;
        const rows = [...entries.get(key).values()].sort((a, b) => (a.task?.title || "").localeCompare(b.task?.title || "", "de"));
        let ms = 0;
        for (const row of rows) {
          ms += row.ms;
          if (row.done) done++;
          steps += row.steps.length;
        }
        time += ms;
        groups.push({ key, rows, ms });
        if (day) {
          if (!totals.has(key)) totals.set(key, { days: 0, ms: 0 });
          const sum = totals.get(key);
          sum.days++;
          sum.ms += ms;
        }
      }
      if (!groups.length) continue;
      if (!day) legacy = showDay("", groups, projects, today);
      else {
        calendar.set(day, groups);
        if (++count <= limit) history.push(showDay(day, groups, projects, today));
      }
    }
    const empty = !count && !legacy;
    get("empty").hidden = missingSemester || count > 0;
    get("empty").textContent = !count && legacy ? "Für das Diagramm fehlen noch Einträge mit Datum. Ältere Abschlüsse findest du unter „Ohne Datum“." : range || project.value ? "Keine Aktivitäten für diese Auswahl." :
      "Noch keine Aktivitäten. Starte einen Timer oder hake eine Aufgabe oder Unteraufgabe ab.";
    get("content").hidden = empty;
    get("days").textContent = count;
    get("time").textContent = duration(time);
    get("done").textContent = done;
    get("steps").textContent = steps;
    showMap(calendar, projects, today, range, since, through);
    showBreakdown(totals, projects, count);
    get("list").replaceChildren(...history);
    get("more").hidden = count <= limit;
    get("undated").hidden = !legacy;
    get("legacy").replaceChildren(...(legacy ? [legacy] : []));
    if (restoreTask) {
      const match = [...get("content").querySelectorAll(".task-open")].find(button =>
        button.dataset.taskId === restoreTask[0] && button.closest(".stats-day").querySelector("time")?.dateTime === restoreTask[1]);
      match?.focus({ preventScroll: true });
    }
    if (running) refresh = setTimeout(() => render(), 30000);
  }
  function selectProject(key) {
    limit = pageSize;
    resetMap();
    render(new Date(), key);
    document.querySelector(".page").scrollTop = 0;
  }
  project.addEventListener("change", () => selectProject(project.value));
  period.addEventListener("change", () => {
    selectProject(project.value);
    if (period.value === "semester" && !app.currentSemester()) app.openSemesterDialog();
  });
  get("edit-semester").addEventListener("click", app.openSemesterDialog);
  get("more").addEventListener("click", () => { limit += pageSize; render(); });
  function leave() {
    clearTimeout(refresh);
    resetMap();
    for (const id of ["list", "legacy", "bars", "grid", "picked"]) get(id).replaceChildren();
    views.home.updateProjectSelection();
  }
  return { render, selectProject, leave, project: () => project.value };
}

const views = {};
const cx=createContextActions();
views.home = createHomeView(viewApp, views);
views.week = createWeekView(viewApp, views);
views.timer = createTimerView(viewApp, views);
views.editor = createTaskEditor(viewApp, views);
views.today = createTodayView(viewApp, views);
views.stats = createStatisticsView(viewApp, views);
views.notes = createNotebook();
Object.freeze(views);
views.week.init();
const semesterKey = "tasktracker-sb-v1-semester";
let localSemester = null;
try {
  const saved = JSON.parse(localStorage.getItem(semesterKey));
  if (validSemester(saved)) localSemester = saved;
} catch {}
function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function renderTrashTasks() {
  const { search, project } = views.home.getFilters();
  const query = search.trim().toLocaleLowerCase("de");
  const all = taskScope.projectTasks().filter(task => task.deletedAt);
  const visible = all.filter(task => (!project || views.home.projectKey(task) === project) &&
    [task.title, task.description, ...(task.checklist || []).map(item => item?.text)].some(value => typeof value === "string" && value.toLocaleLowerCase("de").includes(query)));
  visible.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt) || a.title.localeCompare(b.title, "de"));
  document.querySelector("#trash-list").replaceChildren(...visible.map(task => {
    const original = fileDocument ? displayTaskRecord(task.id) : task;
    const expected = JSON.stringify(original);
    const row = document.createElement("li"); row.className = "trash-row";
    const title = document.createElement("h3"); title.textContent = task.title;
    const metadata = document.createElement("p"); metadata.className = "task-date";
    metadata.textContent = (task.project || "Ohne Projekt") + " · " + (task.completed ? "Erledigt" : "Offen") + " · Gelöscht: " + new Date(task.deletedAt).toLocaleString("de-DE");
    const details = document.createElement("details");
    const summary = document.createElement("summary"); summary.textContent = "Inhalt und Zeiten ansehen";
    const notes = document.createElement("p"); notes.className = "trash-notes";
    notes.textContent = typeof task.description === "string" && task.description ? task.description : "Keine Anmerkungen.";
    const checklist = document.createElement("ul");
    for (const item of task.checklist || []) {
      const li = document.createElement("li"); li.textContent = (item?.done ? "✓ " : "○ ") + (typeof item?.text === "string" ? item.text : "Unteraufgabe ohne Text"); checklist.append(li);
    }
    const dates = document.createElement("p");
    dates.textContent = "Bearbeitungsdatum: " + (task.plannedDate || "Ohne Datum") + " · Frist: " + (task.dueDate || "Ohne Frist");
    const time = document.createElement("p"); time.textContent = "Erfasste Arbeitszeit: " + views.timer.formatTime(task.timeTracking?.totalMs || 0);
    const history = document.createElement("ul"); history.className = "trash-history";
    for (const entry of task.timeTracking?.entries || []) {
      const li = document.createElement("li"); li.textContent = new Date(entry.at).toLocaleString("de-DE") + " · " + views.timer.formatTime(entry.durationMs); history.append(li);
    }
    const content = document.createElement("div");
    content.append(notes, checklist, dates, time, history);
    details.append(summary, content);
    const actions = document.createElement("div"); actions.className = "trash-actions";
    for (const [action, label] of [["restore", "Wiederherstellen"], ["purge", "Endgültig löschen"]]) {
      const button = document.createElement("button"); button.type = "button";
      button.className = "button trash-action" + (action === "purge" ? " trash-purge" : "");
      button.textContent = label; button.disabled = !canChangeFile() || trackerDraftPending();
      button.addEventListener("click", () => changeTrashTask(task.id, expected, action)); actions.append(button);
    }
    cx.bind(row,()=>[task.title,[
      ['Inhalt und Zeiten ansehen',()=>{details.open=true;details.scrollIntoView({block:'nearest'});},'list'],
      ['Wiederherstellen',()=>changeTrashTask(task.id,expected,'restore'),'back'],
      ['Endgültig löschen …',()=>changeTrashTask(task.id,expected,'purge'),'trash']]],true);
    row.append(title, metadata, details, actions); return row;
  }));
  document.querySelector("#trash-count").textContent = String(visible.length);
  document.querySelector("#trash-empty").hidden = visible.length > 0;
  document.querySelector("#trash-empty p").textContent = all.length ? "Keine gelöschten Aufgaben passen zu diesen Filtern." : "Der Papierkorb ist leer.";
  document.querySelector("#filter-summary").textContent = `${visible.length} von ${all.length} gelöschten Aufgaben angezeigt`;
}

async function changeTrashTask(id, expected, action) {
  if (!canChangeFile() || trackerDraftPending() || !tasksLoaded) return;
  const task = taskScope.find(id);
  if (!task?.deletedAt) return;
  if (action === "purge" && !window.confirm(`„${task.title}“ endgültig löschen? Anmerkungen, Unteraufgaben und erfasste Zeiten werden ebenfalls entfernt. Diese Aktion kann im Tracker nicht rückgängig gemacht werden.`)) return;
  savingTask = true; updateFileStatus();
  try {
    const other = taskScope.remote(id);
    if (other) {
      await taskScope.save(other.space, trackerFiles.deleteTask(other.space.doc, other.rawId, expected, action));
    } else if (fileDocument) {
      const next = trackerFiles.deleteTask(fileDocument, id, expected, action);
      await saveWorkingDraft(next);
      fileDocument = next; tasks = trackerFiles.toTasks(next); fileDirty = true; fileMessage = "";
    } else {
      const saved = await taskStorage.deleteTask(id, expected, action);
      tasks = saved ? tasks.map(item => item.id === id ? saved : item) : tasks.filter(item => item.id !== id);
    }
    completionUndo = null; document.querySelector("#completion-feedback").hidden = true;
    document.querySelector("#trash-feedback").textContent = `„${task.title}“ ${action === "restore" ? "wiederhergestellt" : "endgültig gelöscht"}.`;
    updateProjectOptions(); refreshHomeTasks();
    document.querySelector("#welcome-title").focus({ preventScroll: true });
  } catch (error) { showFileError(error); }
  finally { savingTask = false; updateFileStatus(); }
}

const quickSubtaskQueue = [];
const quickSubtaskRevisions = new WeakMap();
let quickSubtaskSaving = false;

// Refresh date groups after midnight, including when returning from standby.
let homeRefreshTimer;
function refreshHomeTasks() {
  views.home.refreshProject();
  views.notes.refresh();
  taskScope.controls();
  clearTimeout(homeRefreshTimer);
  const delay = views.home.checklistRefreshDelay();
  if (delay) {
    homeRefreshTimer = setTimeout(refreshHomeTasks, Math.max(50, delay));
    return;
  }
  const now = new Date();
  views.home.render(now);
  if (activeView === "today") views.today.render(now);
  if (activeView === "stats") views.stats.render(now);
  if (tasksLoaded) {
    if (activeView === "trash") renderTrashTasks();
    views.timer.render();
    if (activeView === "week") { views.week.updateRange(); views.week.render(now); }
  }
  cx.sync();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  homeRefreshTimer = setTimeout(refreshHomeTasks, midnight.getTime() - now.getTime() + 100);
}

views.home.init();
refreshHomeTasks();

async function loadTasks() {
  try {
    await restoreTrackerSession();
    browserProjectOrder = await taskStorage.loadProjectOrder();
    browserProjectStyles = await taskStorage.loadProjectStyles();
    if (!fileDocument) [tasks, browserFreeTime] = await Promise.all([taskStorage.load(), taskStorage.loadFreeTime()]);
    tasksLoaded = true;
    if (location.hash.startsWith('#einladung=')) {
      history.replaceState(null, '', '#einstellungen');
      updateView();
      if (!trackerCloud.session) registrationMode(true);
    }
    if (trackerCloud.hosted && !location.hash && !fileDocument && !pendingFileDraft && !tasks.length) {
      history.replaceState(null, '', '#einstellungen');
      updateView();
    }
    updateProjectOptions();
    refreshHomeTasks();
  } catch (error) {
    document.querySelector("#week-empty").textContent = "Aufgaben konnten nicht geladen werden. Bitte die Seite erneut öffnen.";
    document.querySelector("#day-loading").textContent = "Aufgaben konnten nicht geladen werden. Bitte die Seite erneut öffnen.";
    document.querySelector("#stats-empty").textContent = document.querySelector("#day-loading").textContent;
    // Do not report an empty collection when stored data could not be read.
    for (const name of ["today", "overdue", "upcoming", "undated"]) {
      document.querySelector(`#${name}-empty`).hidden = false;
      document.querySelector(`#${name}-empty p`).textContent = "Aufgaben konnten nicht geladen werden. Bitte die Seite erneut öffnen.";
      document.querySelector(`#${name}-count`).textContent = "–";
    }
  } finally {
    setFileBusy(false);
    if (cloudLink && trackerCloud.session) { cloudNextSync = 0; syncCloudTracker(); }
  }
}

async function persistPlannedDate(id, snapshot, plannedDate) {
  if (fileDocument) {
    const other = taskScope.remote(id);
    if (other) return taskScope.save(other.space,trackerFiles.updatePlannedDate(other.space.doc,other.rawId,snapshot,plannedDate));
    const next = trackerFiles.updatePlannedDate(fileDocument, id, snapshot, plannedDate);
    await saveWorkingDraft(next);
    fileDocument = next; tasks = trackerFiles.toTasks(next); fileDirty = true; fileMessage = '';
  } else {
    const saved = await taskStorage.updatePlannedDate(id, snapshot, plannedDate);
    tasks = tasks.map(item => item.id === id ? saved : item);
  }
  completionUndo = null; document.querySelector("#completion-feedback").hidden = true;
}

function updateProjectOptions() {
  views.editor.updateProjectOptions(views.home.projectMenuEntries());
  views.home.renderProjectMenu();
}

async function persistProjectOrder(nextOrder) {
  if (fileDocument) {
    const next = structuredClone(fileDocument); next.projectOrder = nextOrder; next.updatedAt = new Date().toISOString();
    trackerFiles.validate(next);
    await saveWorkingDraft(next);
    if (completionUndo?.document === fileDocument) completionUndo.document = next;
    fileDocument = next; fileDirty = true;
  } else {
    await taskStorage.saveProjectOrder(browserProjectOrder, nextOrder);
    browserProjectOrder = nextOrder;
  }
}

function updateView() {
  if (location.hash === "#erledigt") {
    views.home.showCompletedOnStart();
    history.replaceState(null, "", "#start");
  }
  const previous = activeView;
  activeView = routeView();
  if (activeView === "users" && previous !== "users") {
    selectedShareProject = previous === "today" ? views.today.project() : views.home.getFilters().project;
  }
  if (previous !== activeView || activeView === "project") document.querySelector(".page").scrollTop = 0;
  document.body.classList.toggle("is-today", activeView === "today");
  views.today.updateView();
  document.querySelector(".welcome").classList.toggle("is-home-heading", ["home", "week"].includes(activeView));
  document.querySelector(".page").classList.toggle("is-week-view", activeView === "week");
  document.querySelector(".page").classList.toggle("is-home-view", activeView === "home");
  document.body.classList.toggle("is-home-page", activeView === "home");
  views.home.updateFiltersForView();
  if (previous === "project" || activeView === "project") views.home.updateProjectSelection();
  document.querySelectorAll(".task-section").forEach(section => { section.hidden = activeView !== "home"; });
  document.querySelector("#trash-view").hidden = activeView !== "trash";
  document.querySelector("#week-view").hidden = activeView !== "week";
  document.querySelector("#time-view").hidden = activeView !== "time";
  document.querySelector("#stats-view").hidden = activeView !== "stats";
  if (previous === "stats" && previous !== activeView) views.stats.leave();
  const settings = document.querySelector("#settings-view");
  const users = activeView === "users";
  settings.hidden = !users && activeView !== "settings";
  settings.classList.toggle("users-view", users);
  settings.setAttribute("aria-label", users ? "Nutzer" : "Einstellungen");
  if (users || previous === "users") {
    if (previous !== activeView) {
      cloudElement('sharing').open = false;
      cloudElement('person').value = '';
    }
    showProjectControls();
  }
  if (!settings.hidden && previous !== activeView) refreshInbox();
  if (previous === "settings" && activeView !== "settings") {
    cloudElement('password').value = '';
    if (registering) registrationMode(false);
  }
  document.querySelector("#new-task").hidden = ["stats", "time", "settings", "users", "trash", "notes"].includes(activeView);
  document.getElementById("notes-view").hidden = activeView !== "notes";
  const title = activeView === "notes" ? "Notizen" : activeView === "stats" ? "Statistik" : activeView === "today" ? "Heute" : activeView === "trash" ? "Papierkorb" : activeView === "users" ? "Nutzer" : activeView === "settings" ? "Einstellungen" : activeView === "time" ? "Zeiterfassung" : activeView === "week" ? "Wochenansicht" : "Aufgabenübersicht";
  document.querySelector("#welcome-title").textContent = title;
  document.title = `${title} · tasktracker`;
  document.querySelectorAll("[data-view], [data-tab]").forEach(link => {
    if ((link.dataset.view || link.dataset.tab) === activeView) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  views.week.updateRange();
  refreshHomeTasks();
}

document.querySelectorAll("[data-view]").forEach(link => link.addEventListener("click", closeMobileMenu));
window.addEventListener("hashchange", updateView);
window.addEventListener("popstate", () => {
  if (activeView === "project" && routeView() === "project") updateView();
});
const semesterDialog = document.querySelector("#semester-dialog");
const semesterPauses = document.querySelector("#semester-pauses");
function currentSemester() {
  return fileDocument?.semester || localSemester;
}
function addSemesterPause(pause = {}) {
  const row = document.createElement("div");
  row.className = "semester-pause";
  for (const [field, labelText] of [["from", "Pause von"], ["to", "Pause bis"]]) {
    const label = document.createElement("label");
    label.textContent = labelText;
    const input = document.createElement("input");
    input.type = "date";
    input.required = true;
    input.value = pause[field] || "";
    label.append(input);
    row.append(label);
  }
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "button";
  remove.textContent = "Entfernen";
  remove.addEventListener("click", () => {
    row.remove();
    document.querySelector("#add-semester-pause").focus();
  });
  row.append(remove);
  semesterPauses.append(row);
  return row;
}
function openSemesterDialog() {
  if (!canChangeFile() || trackerDraftPending()) return;
  const semester = currentSemester();
  document.querySelector("#semester-type").value = semester?.type || "winter";
  document.querySelector("#semester-start").value = semester?.start || views.week.selectedWeekDate();
  document.querySelector("#semester-length").value = semester?.length || 15;
  document.querySelector("#semester-error").hidden = true;
  semesterPauses.replaceChildren();
  semester?.pauses.forEach(addSemesterPause);
  semesterDialog.showModal();
}
document.querySelector("#edit-semester").addEventListener("click", openSemesterDialog);
document.querySelector("#cancel-semester").addEventListener("click", () => { if (!savingTask) semesterDialog.close(); });
semesterDialog.addEventListener("cancel", event => { if (savingTask) event.preventDefault(); });
document.querySelector("#add-semester-pause").addEventListener("click", () => addSemesterPause().querySelector("input").focus());
document.querySelector("#semester-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (!canChangeFile() || trackerDraftPending()) return;
  const config = {
    type: document.querySelector("#semester-type").value,
    start: document.querySelector("#semester-start").value,
    length: Number(document.querySelector("#semester-length").value),
    pauses: [...semesterPauses.children].map(row => {
      const [from, to] = row.querySelectorAll("input");
      return { from: from.value, to: to.value };
    })
  };
  const error = document.querySelector("#semester-error");
  if (!validSemester(config)) {
    error.textContent = "Pausen müssen ab Semesterstart liegen und innerhalb eines Jahres enden. Prüfe auch die Reihenfolge der Daten.";
    error.hidden = false;
    return;
  }
  const controls = [...document.querySelectorAll("#semester-form input, #semester-form select, #semester-form button")];
  savingTask = true;
  controls.forEach(control => { control.disabled = true; });
  updateFileStatus();
  try {
    if (fileDocument) {
      const next = structuredClone(fileDocument);
      next.semester = config;
      next.updatedAt = new Date().toISOString();
      trackerFiles.validate(next);
      await saveWorkingDraft(next);
      if (completionUndo?.document === fileDocument) completionUndo.document = next;
      fileDocument = next;
      fileDirty = true;
      fileMessage = "";
    } else {
      localStorage.setItem(semesterKey, JSON.stringify(config));
      localSemester = config;
    }
    if (activeView === "week") views.week.enableSemesterMode();
    semesterDialog.close();
    views.week.updateRange();
    refreshHomeTasks();
  } catch {
    error.textContent = "Die Semestereinstellungen konnten nicht gespeichert werden. Deine Eingaben bleiben erhalten.";
    error.hidden = false;
  } finally {
    savingTask = false;
    controls.forEach(control => { control.disabled = false; });
    updateFileStatus();
  }
  if (!semesterDialog.open) document.querySelector(activeView === "stats" ? "#stats-edit-semester" : "#edit-semester").focus({ preventScroll: true });
});
updateView();

function saveWorkingDraft(document) {
  if (cloudLink) return persistCloudCache(document);
  return taskStorage.saveDraft({ name: fileName, document, piRevision, piBaseDocument,
    resumeApproved: resumeApprovedDraft, savedBaseline: fileBaseline });
}

// Export every part of the active tracker, including browser-only semester settings.
// Imported documents retain their original identifiers and unknown legacy fields.
function currentTrackerDocument() {
  if (fileDocument) return trackerFiles.validate(structuredClone(fileDocument));
  const document = trackerFiles.fromTasks(tasks, browserFreeTime, browserProjectOrder, browserProjectStyles);
  if (localSemester) document.semester = structuredClone(localSemester);
  return trackerFiles.validate(document);
}

async function persistNewTask(task) {
  if (taskScope.active()) {
    const destination = taskScope.targetSpace(document.getElementById('task-destination').value);
    if (destination) {
      await taskScope.save(destination, trackerFiles.append(destination.doc,task));
      return;
    }
  }
  if (fileDocument) {
    const next = trackerFiles.append(fileDocument, task);
    await saveWorkingDraft(next);
    if (completionUndo?.document === fileDocument) completionUndo.document = next;
    fileDocument = next;
    tasks = trackerFiles.toTasks(next);
    fileDirty = true;
    fileMessage = "";
    updateFileStatus();
  } else {
    await taskStorage.add(task, currentSemester());
    tasks = await taskStorage.load();
  }
}

async function persistTaskDetails(id, expected, details) {
  if (fileDocument) {
    const other = taskScope.remote(id);
    if (other) return taskScope.save(other.space, trackerFiles.updateDetails(other.space.doc,other.rawId,expected,details));
    const next = trackerFiles.updateDetails(fileDocument, id, expected, details);
    await saveWorkingDraft(next);
    if (completionUndo?.document === fileDocument) completionUndo.document = next;
    fileDocument = next; tasks = trackerFiles.toTasks(next); fileDirty = true; fileMessage = "";
  } else {
    await taskStorage.updateDetails(id, expected, details, currentSemester());
    tasks = await taskStorage.load();
  }
}

async function trashTaskFromEditor(id, snapshot) {
  if (fileDocument) {
    const other = taskScope.remote(id);
    if (other) return taskScope.save(other.space, trackerFiles.deleteTask(other.space.doc,other.rawId,snapshot));
    const next = trackerFiles.deleteTask(fileDocument, id, snapshot);
    await saveWorkingDraft(next);
    if (completionUndo?.document === fileDocument) completionUndo.document = next;
    fileDocument = next;
    tasks = trackerFiles.toTasks(next);
    fileDirty = true;
    fileMessage = "";
  } else {
    const saved = await taskStorage.deleteTask(id, snapshot);
    tasks = tasks.map(task => task.id === id ? saved : task);
  }
  if (completionUndo?.id === id) {
    completionUndo = null;
    document.querySelector("#completion-feedback").hidden = true;
  }
}

function editingStorageMessage() {
  if (cloudLink) return 'Wird auf diesem Gerät gesichert und automatisch mit Supabase abgeglichen.';
  if (piRevision) return "Wird automatisch mit dem Pi synchronisiert.";
  if (!fileDocument) return "Wird automatisch auf diesem Gerät gespeichert.";
  if (fileHandle && !fileAutoSaveBlocked) return "Wird automatisch auf diesem Gerät und in der Trackerdatei gespeichert.";
  return "Wird automatisch auf diesem Gerät gespeichert. Eine aktuelle Trackerdatei kannst du in den Einstellungen exportieren.";
}

function updateStorageGuidance() {
  const directFiles = typeof window.showSaveFilePicker === "function";
  document.querySelector("#tracker-folder-controls").hidden = !trackerFolder && typeof window.showDirectoryPicker !== "function";
  document.querySelector("#storage-explanation").textContent = cloudLink
    ? 'Du bearbeitest „' + cloudLink.title + '“ in Supabase. Ein JSON-Export erstellt eine zusätzliche lokale Sicherung.' : githubPagesHosting
    ? "Deine Änderungen werden automatisch in diesem Browser gespeichert und beim nächsten Öffnen wieder geladen. Über „Trackerdatei importieren“ übernimmst du deinen bisherigen Tracker."
    : "Öffne eine Trackerdatei, speichere deine Änderungen oder erstelle eine Kopie.";
  document.querySelector("#storage-capabilities").textContent = cloudLink
    ? 'Dein Arbeitsstand bleibt auch bei Verbindungsproblemen auf diesem Gerät gesichert.' : githubPagesHosting
    ? "Aufgaben bleiben auf diesem Gerät. Erstelle regelmäßig einen JSON-Export; das Löschen der Website-Daten entfernt auch den gespeicherten Arbeitsstand."
    : "";
  document.querySelector("#file-save-hint").textContent = cloudLink
    ? 'Ein JSON-Export verändert die Cloud-Verbindung nicht. Auf anderen Geräten denselben Tracker öffnen.' : directFiles
    ? "Eine verbundene Datei kann zusätzlich automatisch gespeichert werden. Browseraufgaben und importierte Tracker bleiben getrennt."
    : "Dieser Browser unterstützt Import und Download. Eine Datei in „Dateien“ wird dadurch nicht automatisch überschrieben; exportiere deinen aktuellen Stand zur Sicherung oder Übertragung.";
  document.querySelector("#semester-storage-note").textContent = cloudLink
    ? 'Semesterstart, Dauer und Pausen werden mit der Cloud-Kopie auf deine Geräte übertragen.' : piRevision
    ? "Semesterstart, Dauer und Pausen werden automatisch mit dem Pi synchronisiert."
    : "Semesterstart, Dauer und Pausen werden auf diesem Gerät gespeichert und beim JSON-Export mitgesichert.";
}

const persistStorageButton = document.querySelector("#persist-storage");
async function updatePersistentStorage(request = false) {
  if (!navigator.storage?.persisted || !navigator.storage?.persist) return;
  persistStorageButton.disabled = true;
  try {
    const persistent = request ? await navigator.storage.persist() : await navigator.storage.persisted();
    persistStorageButton.hidden = persistent || !githubPagesHosting;
    document.querySelector("#persistent-storage-status").textContent = persistent
      ? "Dauerhafter Gerätespeicher ist aktiv. JSON-Exporte bleiben als zusätzliche Sicherung sinnvoll."
      : request ? "Der Browser hat dauerhaften Speicher nicht zugesagt. Deine Änderungen werden weiterhin auf diesem Gerät gespeichert; sichere sie zusätzlich per JSON-Export." : "";
  } catch {
    document.querySelector("#persistent-storage-status").textContent = "Die Speichereinstellung konnte nicht geprüft werden. JSON-Export bleibt verfügbar.";
  } finally { persistStorageButton.disabled = false; }
}
persistStorageButton.addEventListener("click", () => updatePersistentStorage(true));
updatePersistentStorage();

function trackerDraftPending() {
  return !!(fileDocument && pendingFileDraft);
}

function updateFileStatus() {
  taskScope.controls();
  document.querySelector("#settings-storage-status").textContent = cloudLink
    ? cloudLink.title + (fileDirty ? ' · Änderungen lokal gesichert, Übertragung ausstehend' : ' · Supabase') : fileDocument
    ? `${fileName} · ${fileDirty ? (piRevision ? "Änderungen noch nicht auf Pi gespeichert" : "Änderungen noch nicht in Datei gespeichert") : fileMessage || "Datei geöffnet"}`
    : fileMessage || "Browseraufgaben · lokal gespeichert";
  document.querySelector("#browser-tasks").hidden = !fileDocument;
  document.querySelector("#restore-file-draft").hidden = !pendingFileDraft;
  const reopen = document.querySelector("#reopen-tracker");
  const draftPending = trackerDraftPending();
  document.querySelector("#tracker-draft-notice").hidden = !draftPending;
  document.querySelector("#notice-restore-draft").disabled = fileBusy || savingTask;
  const enableAutoSave = document.querySelector("#enable-file-autosave");
  enableAutoSave.hidden = !!cloudLink || !fileDocument || !!piRevision || (!fileHandle && typeof window.showSaveFilePicker !== "function") || (!!fileHandle && !fileAutoSaveBlocked);
  enableAutoSave.disabled = fileBusy || savingTask || draftPending;
  document.querySelectorAll(".project-drag-handle, .week-task-drag-handle").forEach(button => { button.disabled = fileBusy || savingTask || draftPending; });
  reopen.hidden = !!cloudLink || !recentTracker || !!piRevision || (!!fileDocument && !draftPending);
  reopen.textContent = draftPending ? "Gespeicherte Datei weiterverwenden" :
    recentTracker ? "Zuletzt geöffnet: " + recentTracker.name : "Letzte Trackerdatei öffnen";
  document.querySelector(".sync-status").classList.toggle("has-warning", cloudLink
    ? !!(cloudConflict || !trackerCloud.session || fileDirty) : !!(piRevision && (piSaveBlockedRevision === piRevision || piConnectionMessage)));
  document.querySelector("#sync-status-text").textContent = cloudLink ? (cloudConflict ? 'Cloud-Konflikt · Einstellungen' : !trackerCloud.session ? 'Supabase-Anmeldung prüfen' : fileDirty ? 'Übertragung ausstehend' : cloudLink.personal ? 'Supabase · Privat' : 'Geteilt · ' + cloudLink.title) : !piRevision ? (githubPagesHosting ? "Auf diesem Gerät" : "Lokaler Tracker") :
    piSaveBlockedRevision === piRevision ? "Pi-Synchronisierung angehalten" : piConnectionMessage ? "Pi-Verbindung unterbrochen" : "Pi-Tracker geöffnet";
  document.querySelector("#save-tracker").textContent = cloudLink ? 'JSON-Sicherung exportieren' : piRevision ? "Auf Pi speichern" : githubPagesHosting && !fileHandle ? "Trackerdatei exportieren" : "Datei speichern";
  document.querySelector("#open-tracker").textContent = githubPagesHosting ? "Trackerdatei importieren" : "Trackerdatei öffnen";
  document.querySelector("#copy-tracker").hidden = !!cloudLink || (githubPagesHosting && !fileDocument);
  updateStorageGuidance();
  document.querySelector("#pi-open").disabled = !canChangeFile() || location.protocol !== "https:";
  document.querySelector("#pi-initialize").disabled = !canChangeFile() || !tasksLoaded || !!pendingFileDraft || !!piRevision || location.protocol !== "https:";
  document.querySelector("#pi-initialize").hidden = !!piRevision;
  document.querySelector("#pi-connection-status").textContent = piConnectionMessage || (piRevision && piConnection ? "Verbunden: " + new URL(piConnection.endpoint).origin : "Noch kein gemeinsamer Pi-Tracker geöffnet.");
  const piSave = document.querySelector("#pi-save");
  piSave.hidden = !piRevision;
  piSave.disabled = !canChangeFile() || draftPending;
  const refreshFolder = document.querySelector("#refresh-tracker-folder");
  refreshFolder.hidden = !trackerFolder;
  refreshFolder.disabled = !canChangeFile();
  document.querySelector("#tracker-folder-files").hidden = !trackerFolder;
  for (const button of document.querySelectorAll("#tracker-file-list button")) button.disabled = !canChangeFile();
  for (const button of document.querySelectorAll("#edit-semester, #stats-edit-semester")) {
    button.disabled = !canChangeFile() || draftPending;
  }
  const chooseFolder = document.querySelector("#choose-tracker-folder");
  chooseFolder.disabled = fileBusy || savingTask || typeof window.showDirectoryPicker !== "function";
  document.querySelector("#tracker-folder-status").textContent = trackerFolder ? "Ordner: " + trackerFolder.name :
    typeof window.showDirectoryPicker === "function" ? "Kein Ordner für Trackerdateien ausgewählt." : "Dieser Browser unterstützt keine gespeicherte Ordnerauswahl.";
  for (const id of ["open-tracker", "save-tracker", "copy-tracker", "browser-tasks", "restore-file-draft", "reopen-tracker"]) {
    document.querySelector(`#${id}`).disabled = fileBusy || savingTask || (!tasksLoaded && id !== "open-tracker" && id !== "restore-file-draft");
  }
  if (draftPending) {
    document.querySelector("#save-tracker").disabled = true;
    document.querySelector("#copy-tracker").disabled = true;
  }
  const disableCreation = fileBusy || savingTask || !tasksLoaded || draftPending;
  document.querySelector("#new-task").disabled = disableCreation;
  document.querySelector("#mobile-new-task").disabled = disableCreation;
  document.getElementById("nav-create").disabled = disableCreation;
  document.getElementById("nav-add-project").disabled = disableCreation;
  document.getElementById("nav-add-project").hidden = !!fileDocument?.sharedProjectId;
  views.timer.render();
  document.querySelectorAll(".task-complete").forEach(input => {
    input.disabled = fileBusy || savingTask || !tasksLoaded || draftPending;
  });
  document.querySelectorAll(".quick-subtask-check").forEach(input => {
    const task = taskScope.find(input.dataset.taskId);
    input.disabled = fileBusy || (savingTask && !quickSubtaskSaving) || !tasksLoaded || draftPending || !task || !!task.completed || !!task.deletedAt;
  });
  document.querySelectorAll(".quick-subtask-edit").forEach(button => {
    button.disabled = fileBusy || savingTask || !tasksLoaded || draftPending;
  });
  document.querySelectorAll(".task-open, .day-timer").forEach(button => {
    button.disabled = fileBusy || savingTask || draftPending;
  });
  document.querySelectorAll(".trash-action").forEach(button => { button.disabled = !canChangeFile() || trackerDraftPending(); });
  schedulePiSave();
  scheduleFileSave();
  updateCloudUI();
}

function scheduleFileSave() {
  if (fileAutoSaveTimer !== null || !fileDocument || piRevision || !fileHandle || fileAutoSaveBlocked ||
      !fileDirty || fileBusy || savingTask || trackerDraftPending()) return;
  fileAutoSaveTimer = setTimeout(() => {
    fileAutoSaveTimer = null;
    if (fileDocument && !piRevision && fileHandle && !fileAutoSaveBlocked && fileDirty) saveTracker(false, true);
  }, 250);
}

async function completeTaskFromCard(id, checkbox, undo = false) {
  const task = taskScope.find(id);
  const other = taskScope.remote(id);
  const ownerDocument = other?.space.doc || fileDocument;
  if (savingTask || fileBusy || trackerDraftPending()) { if (checkbox) checkbox.checked = !!task?.completed; return; }
  if (!task || task.deletedAt || (undo && (!completionUndo || completionUndo.id !== id || completionUndo.document !== ownerDocument))) return;
  const completed = undo ? completionUndo.completed : checkbox.checked;
  const original = displayTaskRecord(id);
  const previous = original ? { status: original.status, progress: original.progress, completedAt: original.completedAt } : { completedAt: task.completedAt };
  const restoreState = undo ? completionUndo.previous : completed ? null
    : completionUndo?.id === id && completionUndo.document === ownerDocument && !completionUndo.completed
      ? completionUndo.previous : { status: "open", progress: 0 };
  let succeeded = false;
  savingTask = true;
  updateFileStatus();
  document.querySelectorAll(".task-complete").forEach(input => { input.disabled = true; });
  document.querySelector("#undo-completion").disabled = true;
  document.querySelector("#file-error").hidden = true;
  try {
    let savedDocument;
    if (other) {
      const next = trackerFiles.completeTask(other.space.doc, other.rawId, restoreState);
      savedDocument = await taskScope.save(other.space,next);
    } else if (fileDocument) {
      const next = trackerFiles.completeTask(fileDocument, id, restoreState);
      await saveWorkingDraft(next);
      fileDocument = next;
      tasks = trackerFiles.toTasks(next);
      fileDirty = true;
      fileMessage = "";
    } else {
      await taskStorage.setCompleted(id, completed, task.completed, undo ? completionUndo.previous : null, currentSemester());
      tasks = await taskStorage.load();
    }
    completionUndo = undo ? null : { id, previous, completed: task.completed, document: savedDocument || fileDocument };
    succeeded = true;
    document.querySelector("#completion-feedback").hidden = false;
    document.querySelector("#completion-message").textContent = undo
      ? `Statusänderung von „${task.title}“ zurückgenommen.` : `„${task.title}“ ${completed ? "erledigt" : "wieder geöffnet"}.`;
    document.querySelector("#undo-completion").hidden = undo;
  } catch (error) {
    if (checkbox) checkbox.checked = !!task.completed;
    showFileError(new Error(error.message || "Der Erledigungsstatus konnte nicht gespeichert werden. Die Aufgabe bleibt unverändert."));
  } finally {
    savingTask = false;
    document.querySelector("#undo-completion").disabled = false;
    updateFileStatus();
    refreshHomeTasks();
    if (succeeded) {
      const current = [...document.querySelectorAll(".task-complete")].find(input => input.dataset.taskId === id);
      (current && current.getClientRects().length ? current : document.querySelector("#undo-completion").hidden ? document.querySelector("#welcome-title") : document.querySelector("#undo-completion")).focus({ preventScroll: true });
    }
  }
}

document.querySelector("#undo-completion").addEventListener("click", () => {
  if (completionUndo) completeTaskFromCard(completionUndo.id, null, true);
});

function showFileError(error) {
  if (error?.name === "AbortError") return;
  closeMobileMenu();
  const output = document.querySelector("#file-error");
  output.textContent = error.message || "Die Dateiaktion konnte nicht abgeschlossen werden.";
  output.hidden = false;
}

function setFileBusy(value) {
  fileBusy = value;
  if (value) {
    closeMobileMenu();
    document.querySelector("#file-error").hidden = true;
  }
  updateFileStatus();
}

function canChangeFile() {
  return !fileBusy && !savingTask;
}

async function confirmDataSwitch() {
  if (cloudLink && fileDirty) { showFileError(new Error("Bitte vor dem Wechsel synchronisieren oder deine Änderungen als JSON sichern und abmelden.")); return false; }
  if (!fileDirty && !pendingFileDraft) return true;
  const dialog = document.querySelector("#switch-data-dialog");
  dialog.returnValue = "cancel";
  const accepted = await new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "discard"), { once: true });
    dialog.showModal();
  });
  if (!accepted) return false;
  // Called only after the replacement data has been read and validated.
  // If clearing recovery fails, retain the current in-memory document.
  await taskStorage.clearDraft();
  pendingFileDraft = null;
  fileDirty = false;
  return true;
}

async function readTrackerFile(file, handle = null, { startup = false, cached = false, piVersion = null, live = false } = {}) {
  if (file.size > 200 * 1024 * 1024) throw new Error("Die Datei ist größer als 200 MB und kann hier nicht geöffnet werden.");
  const text = await file.text();
  const savedDoc = trackerFiles.parse(text);
  let doc = savedDoc;
  let resume = false;
  const writable = handle && typeof handle.queryPermission === "function" &&
    await handle.queryPermission({ mode: "readwrite" }) === "granted";
  // A recovery copy of the already-saved document contains no unsaved changes.
  // Compare every field, including unknown legacy metadata, before removing the lock.
  if (startup && pendingFileDraft?.name === file.name && trackerMerge.equal(pendingFileDraft.document, doc)) {
    pendingFileDraft = null;
    try { await taskStorage.clearDraft(); }
    catch { /* A redundant recovery copy must not lock the loaded document. */ }
  }
  const cachedSession = cached && !piVersion && !pendingFileDraft?.piRevision &&
    (!savedDoc.id || !pendingFileDraft?.document?.id || savedDoc.id === pendingFileDraft.document.id);
  const approvedSession = pendingFileDraft?.resumeApproved === true && pendingFileDraft.savedBaseline === text;
  if (startup && pendingFileDraft?.name === file.name && (cachedSession || approvedSession)) {
    // A cached snapshot is not a newly opened file. Resume the latest local session
    // directly, including drafts from versions before continuation was recorded.
    // A real file or Pi response still requires an explicitly approved unchanged baseline.
    try {
      doc = trackerFiles.validate(structuredClone(pendingFileDraft.document));
      resume = true;
    } catch (error) { showFileError(error); }
  }
  const nextTasks = trackerFiles.toTasks(doc);
  if (!startup && !await confirmDataSwitch()) return;
  if (cloudLink) await leaveCloudTracker();
  completionUndo = null;
  document.querySelector("#completion-feedback").hidden = true;
  // All validation finishes before replacing the visible document.
  fileDocument = doc;
  resumeApprovedDraft = resume;
  if (resume) pendingFileDraft = null;
  piRevision = piVersion;
  piBaseDocument = piVersion ? structuredClone(savedDoc) : null;
  piSaveBlockedRevision = null;
  piSaveRetryAt = 0;
  fileHandle = handle;
  fileAutoSaveBlocked = !writable;
  fileBaseline = text;
  fileName = file.name;
  fileDirty = resume;
  fileMessage = resume ? "Letzter Arbeitsstand wieder geöffnet" : piVersion ? "Vom Pi geladen" : cached ? "Letzter geladener Dateistand aus dem Browser" : "Datei geöffnet";
  if (!startup && !piVersion) rememberPi(false);
  if (!piVersion && !cached && (!startup || recentTracker?.text !== text)) await rememberTracker(handle, file.name, text);
  tasks = nextTasks;
  tasksLoaded = true;
  if (!live) {
    views.home.resetFilters();
  }
  updateProjectOptions();
  refreshHomeTasks();
  updateFileStatus();
  if (!live) closeMobileMenu();
  return true;
}

const jsonPickerOptions = { types: [{ description: "Trackerdatei (JSON)", accept: { "application/json": [".json"] } }] };
document.querySelector("#open-tracker").addEventListener("click", async () => {
  if (!canChangeFile()) return;
  if (!window.showOpenFilePicker) {
    document.querySelector("#tracker-file-input").click();
    return;
  }
  setFileBusy(true);
  try {
    const [handle] = await window.showOpenFilePicker({ ...trackerPickerOptions(), multiple: false });
    await readTrackerFile(await handle.getFile(), handle);
  } catch (error) { showFileError(error); }
  finally { setFileBusy(false); }
});
document.querySelector("#tracker-file-input").addEventListener("change", async event => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file || !canChangeFile()) return;
  setFileBusy(true);
  try { await readTrackerFile(file); }
  catch (error) { showFileError(error); }
  finally { setFileBusy(false); }
});

async function saveTracker(copy = false, automatic = false) {
  if (cloudLink) copy = true;
  if (piRevision && !copy) return savePiTracker();
  if (fileBusy || savingTask || !tasksLoaded || trackerDraftPending()) return;
  setFileBusy(true);
  try {
    const documentToSave = currentTrackerDocument();
    const snapshot = JSON.stringify(documentToSave, null, 2);
    let handle = copy ? null : fileHandle;
    if (automatic && (!handle || await handle.queryPermission({ mode: "readwrite" }) !== "granted")) {
      throw new Error("Bitte einmal „Automatisches Speichern aktivieren“ wählen, um die Trackerdatei zum Schreiben freizugeben. Deine Änderungen sind als Entwurf gesichert.");
    }
    if (!handle && window.showSaveFilePicker) {
      handle = await window.showSaveFilePicker({ ...trackerPickerOptions(),
        suggestedName: copy ? "Trackerdatei-Kopie.json" : fileName || "Meine Trackerdatei.json" });
    }
    if (handle) {
      if (!automatic && handle === fileHandle && await handle.requestPermission({ mode: "readwrite" }) !== "granted") {
        throw new Error("Zum Speichern ist Schreibzugriff auf die Trackerdatei erforderlich.");
      }
      const sameFile = fileHandle && await handle.isSameEntry(fileHandle);
      if (sameFile && await (await handle.getFile()).text() !== fileBaseline) {
        throw new Error("Die Datei wurde außerhalb dieser Anwendung geändert. Sie wurde nicht überschrieben. Sichere deinen Stand über „Kopie speichern“.");
      }
      const writer = await handle.createWritable();
      try { await writer.write(snapshot); await writer.close(); }
      catch (error) { try { await writer.abort(); } catch {} throw error; }
      if (cloudLink) {
        fileMessage = 'Cloud-Tracker als lokale Kopie gespeichert';
      } else if (piRevision) {
        fileMessage = "Lokale Kopie gespeichert";
      } else if (fileDocument) {
        // A saved copy becomes the connected file, so future writes stay on that copy.
        fileHandle = handle;
        fileAutoSaveBlocked = false;
        await rememberTracker(handle, handle.name, snapshot);
        fileName = handle.name;
        fileBaseline = snapshot;
        fileDirty = false;
        resumeApprovedDraft = false;
        fileMessage = automatic ? "Automatisch in Datei gespeichert" : "In Datei gespeichert · automatisches Speichern aktiv";
        try { await taskStorage.clearDraft(); }
        catch { fileMessage += " · ältere Entwurfssicherung bleibt im Browser"; }
      } else {
        fileMessage = "Browseraufgaben als Trackerdatei gespeichert";
      }
      await refreshTrackerFolder();
    } else {
      const url = URL.createObjectURL(new Blob([snapshot], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = copy ? "Trackerdatei-Kopie.json" : fileName || "Meine Trackerdatei.json";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (cloudLink) {
        fileMessage = 'Cloud-Tracker zum Download bereitgestellt';
      } else if (piRevision) {
        fileMessage = "Lokale Kopie zum Download bereitgestellt";
      } else if (fileDocument) {
        fileDirty = false;
        fileMessage = "Download bereitgestellt · Datei gegebenenfalls manuell ersetzen";
        // Retain recovery: the browser cannot confirm that the download was saved.
      } else {
        fileMessage = "Download der Trackerdatei bereitgestellt";
      }
    }
  } catch (error) {
    if (automatic) fileAutoSaveBlocked = true;
    showFileError(error);
  }
  finally { setFileBusy(false); }
}

document.querySelector("#save-tracker").addEventListener("click", () => saveTracker());
document.querySelector("#enable-file-autosave").addEventListener("click", () => saveTracker());
document.querySelector("#copy-tracker").addEventListener("click", () => saveTracker(true));
document.querySelector("#browser-tasks").addEventListener("click", async () => {
  if (!canChangeFile()) return;
  setFileBusy(true);
  try {
    const [browserTasks, freeTime] = await Promise.all([taskStorage.load(), taskStorage.loadFreeTime()]);
    if (!await confirmDataSwitch()) return;
    if (cloudLink) await leaveCloudTracker();
    completionUndo = null;
    document.querySelector("#completion-feedback").hidden = true;
    fileDocument = null; piBaseDocument = null; piRevision = null; fileHandle = null; fileBaseline = null; fileName = ""; fileMessage = "";
    browserProjectOrder = await taskStorage.loadProjectOrder();
    browserProjectStyles = await taskStorage.loadProjectStyles();
    tasks = browserTasks;
    browserFreeTime = freeTime;
    views.home.resetFilters();
    updateProjectOptions();
    refreshHomeTasks();
    closeMobileMenu();
  } catch (error) { showFileError(error); }
  finally { setFileBusy(false); }
});
document.querySelector("#restore-file-draft").addEventListener("click", async () => {
  if (!pendingFileDraft || fileBusy || fileDirty) return;
  savingTask = true;
  updateFileStatus();
  try {
    const doc = trackerFiles.validate(pendingFileDraft.document);
    const restoredRevision = /^"[0-9a-f]{64}"$/.test(pendingFileDraft.piRevision) ? pendingFileDraft.piRevision : null;
    const restoredBase = restoredRevision && pendingFileDraft.piBaseDocument ? trackerFiles.validate(structuredClone(pendingFileDraft.piBaseDocument)) : null;
    const savedBaseline = fileName === pendingFileDraft.name ? fileBaseline :
      recentTracker?.name === pendingFileDraft.name ? recentTracker.text : null;
    await taskStorage.saveDraft({ ...pendingFileDraft, resumeApproved: true, savedBaseline });
    completionUndo = null;
    document.querySelector("#completion-feedback").hidden = true;
    fileDocument = doc;
    piRevision = restoredRevision;
    piBaseDocument = restoredBase;
    const connectedHandle = !restoredRevision && fileName === pendingFileDraft.name ? fileHandle : null;
    fileHandle = connectedHandle;
    fileBaseline = savedBaseline;
    resumeApprovedDraft = true;
    if (!connectedHandle) fileAutoSaveBlocked = true;
    fileName = pendingFileDraft.name || "Trackerdatei.json";
    tasks = trackerFiles.toTasks(doc);
    tasksLoaded = true;
    fileDirty = true;
    pendingFileDraft = null;
    views.home.resetFilters();
    updateProjectOptions();
    refreshHomeTasks();
    updateFileStatus();
    closeMobileMenu();
  } catch (error) { showFileError(error); }
  finally { savingTask = false; updateFileStatus(); }
});
document.querySelector("#notice-restore-draft").addEventListener("click", () => {
  document.querySelector("#restore-file-draft").click();
});
window.addEventListener("beforeunload", event => {
  // Completed edits already have a durable recovery copy. Reading/syncing a file
  // must not cause the browser to warn on every reload.
  if (views.editor.hasUnsavedInput() || savingTask) { event.preventDefault(); event.returnValue = ""; }
});
async function rememberTracker(handle, name, text) {
  recentTracker = { handle, name, text };
  try { await taskStorage.saveRecentTracker(recentTracker); }
  catch { showFileError(new Error("Die letzte Dateiauswahl konnte nicht dauerhaft gespeichert werden.")); }
}

function trackerPickerOptions() {
  return trackerFolder ? { ...jsonPickerOptions, startIn: trackerFolder } : jsonPickerOptions;
}

document.querySelector("#choose-tracker-folder").addEventListener("click", async () => {
  if (!canChangeFile() || typeof window.showDirectoryPicker !== "function") return;
  setFileBusy(true);
  try {
    const handle = await window.showDirectoryPicker({ id: "trackerdateien", mode: "read" });
    await taskStorage.saveTrackerFolder(handle);
    trackerFolder = handle;
    await refreshTrackerFolder();
  } catch (error) { showFileError(error); }
  finally { setFileBusy(false); }
});

document.querySelector("#reopen-tracker").addEventListener("click", async () => {
  if (!canChangeFile() || !recentTracker) return;
  const { handle, name, text } = recentTracker;
  setFileBusy(true);
  try {
    if (!handle) {
      await readTrackerFile(new File([text], name), null, { cached: true });
    } else if (await handle.requestPermission({ mode: "read" }) === "granted") {
      await readTrackerFile(await handle.getFile(), handle);
    } else {
      showFileError(new Error("Der Zugriff auf die Trackerdatei wurde nicht erteilt."));
    }
  } catch (error) { showFileError(error); }
  finally { setFileBusy(false); }
});

async function refreshTrackerFolder(requestAccess = false) {
  if (!trackerFolder) return;
  const list = document.querySelector("#tracker-file-list");
  const status = document.querySelector("#tracker-files-status");
  list.replaceChildren();
  try {
    const mode = { mode: "read" };
    let permission = await trackerFolder.queryPermission(mode);
    if (permission !== "granted" && requestAccess) permission = await trackerFolder.requestPermission(mode);
    if (permission !== "granted") {
      status.textContent = "Wähle „Ordner aktualisieren“, um den Zugriff erneut zu erlauben.";
      return;
    }
    const files = [];
    for await (const handle of trackerFolder.values()) {
      if (handle.kind === "file" && /\.json$/i.test(handle.name)) files.push(handle);
    }
    files.sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));
    for (const handle of files) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button";
      button.textContent = handle.name;
      button.addEventListener("click", async () => {
        if (!canChangeFile()) return;
        setFileBusy(true);
        try { await readTrackerFile(await handle.getFile(), handle); }
        catch (error) { showFileError(error); }
        finally { setFileBusy(false); }
      });
      item.append(button);
      list.append(item);
    }
    status.textContent = files.length ? "" : "Keine JSON-Dateien in diesem Ordner.";
  } catch {
    status.textContent = "Der Ordner konnte nicht gelesen werden. Aktualisiere ihn oder wähle ihn erneut aus.";
  }
}
document.querySelector("#refresh-tracker-folder").addEventListener("click", async () => {
  if (!canChangeFile() || !trackerFolder) return;
  setFileBusy(true);
  try { await refreshTrackerFolder(true); }
  finally { setFileBusy(false); }
});

async function restoreTrackerSession() {
  if (await restoreCloudTracker()) return;
  const [draft, folder, recent] = await Promise.allSettled([
    taskStorage.loadDraft(), taskStorage.loadTrackerFolder(), taskStorage.loadRecentTracker()
  ]);
  if (folder.status === "fulfilled" && folder.value?.kind === "directory") trackerFolder = folder.value;
  if (recent.status === "fulfilled") {
    const saved = recent.value;
    if (saved?.kind === "file") {
      recentTracker = { handle: saved, name: saved.name };
    } else if (typeof saved?.name === "string" && typeof saved.text === "string") {
      recentTracker = { handle: saved.handle?.kind === "file" ? saved.handle : null, name: saved.name, text: saved.text };
    }
  }
  await refreshTrackerFolder();
  if (draft.status === "rejected") {
    showFileError(new Error("Die Entwurfssicherung konnte nicht gelesen werden."));
    return;
  }
  pendingFileDraft = draft.value || null;
  if (pendingFileDraft) fileMessage = "Ungespeicherter Dateientwurf verfügbar · Einstellungen";
  if (await restorePiTracker()) return;
  if (!recentTracker) return;
  const { handle, name, text } = recentTracker;
  try {
    if (handle && await handle.queryPermission({ mode: "read" }) === "granted") {
      await readTrackerFile(await handle.getFile(), handle, { startup: true });
      return;
    }
  } catch (error) { showFileError(error); }
  if (typeof text === "string") {
    try {
      await readTrackerFile(new File([text], name), handle, { startup: true, cached: true });
      return;
    } catch (error) { showFileError(error); }
  }
  fileMessage = "Letzte Trackerdatei erneut verbinden · Einstellungen";
}

function timeTargets() {
  return [{ id: "", title: "Ohne Aufgabe", timeTracking: fileDocument ? fileDocument.freeTimeTracking : browserFreeTime }, ...taskScope.timerTasks()];
}

async function saveTimerChanges(other, changes, timestamp) {
  if (!other && !fileDocument) {
    const saved = await taskStorage.updateTimes(changes);
    const free = changes.find(change => change.id === "");
    if (free) browserFreeTime = free.next;
    tasks = tasks.map(t => saved.get(t.id) || t);
    return;
  }
  const doc = other ? other.space.doc : fileDocument;
  const next = structuredClone(doc);
  for (const change of changes) {
    if (change.id === "") next.freeTimeTracking = change.next;
    else next.tasks.find(t => t.id === change.id).timeTracking = change.next;
  }
  next.updatedAt = new Date(timestamp).toISOString();
  if (other) return taskScope.save(other.space, next);
  trackerFiles.validate(next);
  await saveWorkingDraft(next);
  if (completionUndo?.document === fileDocument) completionUndo.document = next;
  fileDocument = next; tasks = trackerFiles.toTasks(next); fileDirty = true; fileMessage = "";
}

function timerChange(task, action, timestamp, mode, configuration) {
  const other = taskScope.remote(task.id);
  const expected = task.timeTracking;
  const next = taskTime.transition(expected, action, timestamp, mode, configuration);
  return { other, id: other ? other.rawId : task.id, expected, next };
}

async function changeTime(action, id, mode, configuration) {
  if (!canChangeFile() || !tasksLoaded || trackerDraftPending()) return false;
  const targets = timeTargets();
  const task = targets.find(t => t.id === id);
  if (!task || (task.completed && action !== "correct")) return false;
  savingTask = true;
  updateFileStatus();
  try {
    const switching = action === "switch";
    const active = targets.filter(t => !t.completed && t.id !== id && t.timeTracking?.startedAt != null);
    if ((action === "start" && active.length) || (switching && active.length > 1)) {
      throw new Error("Bitte den laufenden Timer zuerst unterbrechen oder beenden.");
    }
    const state = task.timeTracking;
    const timestamp = action === "finish" && piRevision
      ? state.startedAt + taskTime.limit(state) - state.elapsedMs : Date.now();
    const target = timerChange(task, switching ? "start" : action, timestamp, mode, configuration);
    if (!switching || !active.length) {
      await saveTimerChanges(target.other, [target], timestamp);
    } else {
      const previous = timerChange(active[0], "pause", timestamp);
      if (previous.other?.space.id === target.other?.space.id) {
        await saveTimerChanges(target.other, [previous, target], timestamp);
      } else {
        // Separate trackers use independent revisions. Confirm the pause before starting another timer.
        await saveTimerChanges(previous.other, [previous], timestamp);
        try {
          await saveTimerChanges(target.other, [target], timestamp);
        } catch (error) {
          throw new Error("Der bisherige Timer wurde pausiert. Der neue Timer konnte nicht gestartet werden. " + error.message);
        }
      }
    }
    return true;
  } finally {
    savingTask = false;
    updateFileStatus();
    if (activeView === "today" || activeView === "stats" || taskScope.active()) refreshHomeTasks();
  }
}
views.timer.init();
async function saveQuickSubtask(id, subtaskId, done, expected, sourceRevision) {
  if (!tasksLoaded || (savingTask && !quickSubtaskSaving) || fileBusy || trackerDraftPending()) { refreshHomeTasks(); return; }
  const position = done ? checklistWorkPosition(displayTaskRecord(id)?.timeTracking) : null;
  quickSubtaskQueue.push({ id, subtaskId, done, expected, sourceRevision, position, day: localDateKey(new Date()) });
  if (quickSubtaskSaving) return;
  quickSubtaskSaving = true;
  savingTask = true; updateFileStatus();
  document.querySelector("#file-error").hidden = true;
  try {
    while (quickSubtaskQueue.length) {
    const change = quickSubtaskQueue.shift();
    const { id, subtaskId, done } = change;
    const revision = quickSubtaskRevisions.get(change.expected);
    const expected = revision?.expected || change.expected;
    const sourceRevision = revision ? revision.sourceRevision : change.sourceRevision;
    if (sourceRevision !== documentRevision()) throw new Error("Der geöffnete Tracker wurde inzwischen gewechselt.");
    if (expected.completed) throw new Error("Bitte die Aufgabe zuerst wieder öffnen.");
    const details = taskDetails.values(expected);
    const item = details.checklist.find(item => item.id === subtaskId);
    if (!item) throw new Error("Die Unteraufgabe wurde inzwischen geändert.");
    setChecklistDone(details.checklist, item, done, change.position, change.day);
    const other = taskScope.remote(id);
    if (other) {
      await taskScope.save(other.space, trackerFiles.updateDetails(other.space.doc,other.rawId,expected,details));
    } else if (fileDocument) {
      const next = trackerFiles.updateDetails(fileDocument, id, expected, details);
      await saveWorkingDraft(next);
      if (completionUndo?.document === fileDocument) completionUndo.document = next;
      fileDocument = next; tasks = trackerFiles.toTasks(next); fileDirty = true; fileMessage = "";
    } else {
      await taskStorage.updateDetails(id, expected, details, currentSemester());
      tasks = await taskStorage.load();
    }
    const raw = displayTaskRecord(id);
    quickSubtaskRevisions.set(change.expected, { sourceRevision: documentRevision(), expected: { ...expected, ...taskDetails.values(raw) } });
    }
  } catch (error) { quickSubtaskQueue.length = 0; showFileError(error); }
  finally {
    quickSubtaskSaving = false; savingTask = false; updateFileStatus(); refreshHomeTasks();
    [...document.querySelectorAll(".quick-subtask-check")].find(input => input.dataset.taskId === id && input.dataset.subtaskId === subtaskId)?.focus({ preventScroll: true });
  }
}

const piKeyInput = document.querySelector("#pi-key");
const piAddressInput = document.querySelector("#pi-address");
try { piKeyInput.value = localStorage.getItem("tasktracker-sb-pi-key") || ""; } catch {}
try {
  const savedEndpoint = localStorage.getItem("tasktracker-sb-pi-endpoint");
  piAddressInput.value = savedEndpoint ? new URL(savedEndpoint).origin : (githubPagesHosting ? "https://homeserver.fritz.box" : location.protocol === "https:" ? location.origin : "https://homeserver.fritz.box");
} catch {}

function piEndpoint(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Bitte die vollständige HTTPS-Adresse deines Pi eingeben."); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      !["", "/", "/tasktracker2", "/tasktracker2/", "/tasktracker2-api/tracker"].includes(url.pathname)) {
    throw new Error("Bitte nur die HTTPS-Adresse des Pi ohne Zugangsdaten eingeben, zum Beispiel https://homeserver.fritz.box.");
  }
  return url.origin + "/tasktracker2-api/tracker";
}

function piConnectionFromInputs() {
  const endpoint = piEndpoint(piAddressInput.value.trim());
  const key = piKeyInput.value.trim();
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error("Bitte den Freigabeschlüssel aus der Pi-Einrichtung eingeben.");
  return { endpoint, key };
}

function setPiConnectionMessage(message) {
  piConnectionMessage = message;
  document.querySelector("#pi-connection-status").textContent = message || (piRevision && piConnection ? "Verbunden: " + new URL(piConnection.endpoint).origin : "Noch kein gemeinsamer Pi-Tracker geöffnet.");
  if (piRevision) document.querySelector(".sync-status").classList.toggle("has-warning", !!message || piSaveBlockedRevision === piRevision);
  if (piRevision) document.querySelector("#sync-status-text").textContent = piSaveBlockedRevision === piRevision ? "Pi-Synchronisierung angehalten" : message ? "Pi-Verbindung unterbrochen" : "Pi-Tracker geöffnet";
}

function rememberPi(enabled) {
  try {
    if (enabled) {
      if (!piConnection) return;
      localStorage.setItem("tasktracker-sb-pi-key", piConnection.key);
      localStorage.setItem("tasktracker-sb-pi-endpoint", piConnection.endpoint);
      localStorage.setItem('tasktracker-sb-v1-sync-provider', 'pi');
      localStorage.setItem("tasktracker-sb-pi-enabled", "1");
    } else {
      localStorage.removeItem("tasktracker-sb-pi-enabled");
    }
  } catch {}
}

async function piRequest(options = {}) {
  if (location.protocol !== "https:") throw new Error("Der Pi-Tracker ist über die HTTPS-Adresse erreichbar.");
  if (!piConnection) throw new Error("Bitte unter Einstellungen die Pi-Adresse und den Freigabeschlüssel eingeben und „Pi-Tracker laden“ wählen.");
  const { endpoint, key } = piConnection;
  let response;
  try { response = await fetch(endpoint, {
    ...options, credentials: "omit", redirect: "error", cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: { Authorization: "Bearer " + key, ...options.headers }
  });
  } catch (error) {
    throw new Error("Der Pi ist nicht erreichbar. Prüfe Heimnetz/VPN, HTTPS-Zertifikat und lokalen Netzwerkzugriff im Browser. Für GitHub den Pi-Dienst mit „Pi-Sync-updaten.cmd“ aktualisieren. Dein Arbeitsstand bleibt gesichert.", { cause: error });
  }
  if (response.status === 304 && options.headers?.["If-None-Match"]) { setPiConnectionMessage(""); return { response }; }
  if (response.status === 401) throw piResponseError(response, "Der Freigabeschlüssel wurde vom Pi abgelehnt.");
  if (response.status === 404) throw piResponseError(response, "Der Pi-Tracker ist noch nicht eingerichtet oder enthält noch keine Erstkopie.");
  if (response.status === 412) throw piResponseError(response, "Auf dem Pi liegt bereits ein anderer Stand. Deine Änderungen sind noch hier. Sichere bei Bedarf eine Kopie, bevor du den Pi-Stand neu lädst.");
  if (!response.ok) throw piResponseError(response, "Der Pi konnte den Tracker nicht verarbeiten (HTTP " + response.status + ").");
  const version = response.headers.get("ETag");
  if (!/^"[0-9a-f]{64}"$/.test(version)) throw new Error("Der Pi hat keine gültige Dateiversion geliefert.");
  setPiConnectionMessage("");
  return { response, version };
}

function piResponseError(response, message) {
  return Object.assign(new Error(message), { status: response.status });
}

function schedulePiSave() {
  if (piSaveTimer !== null || !piRevision || !fileDirty || pendingFileDraft ||
      !canChangeFile() || piSaveBlockedRevision === piRevision) return;
  piSaveTimer = setTimeout(() => {
    piSaveTimer = null;
    if (piRevision && fileDirty && !pendingFileDraft && piSaveBlockedRevision !== piRevision) {
      savePiTracker();
    }
  }, Math.max(250, piSaveRetryAt - Date.now()));
}

let piPollBusy = false;
let piPollRetryAt = 0;
function canApplyPiUpdate() {
  return piRevision && !fileDirty && !pendingFileDraft && !views.week.isDragging() && canChangeFile() &&
    !views.editor.isOpen() && !semesterDialog.open && !views.home.isProjectDragging() && !views.today.isDragging() && !document.hidden;
}

async function pollPiChanges() {
  if (piPollBusy || Date.now() < piPollRetryAt || !canApplyPiUpdate()) return;
  piPollBusy = true;
  const known = piRevision;
  try {
    const { response, version } = await piRequest({
      headers: { "If-None-Match": known, "X-Tracker-Wait": "1" }
    });
    if (response.status === 304 || known === version) return;
    const file = new File([await response.blob()], "Pi-Tracker.json");
    if (piRevision !== known || !canApplyPiUpdate()) return;
    fileBusy = true;
    updateFileStatus();
    try { await readTrackerFile(file, null, { startup: true, piVersion: version, live: true }); }
    finally { setFileBusy(false); }
  } catch (error) {
    piPollRetryAt = Date.now() + 5000;
    setPiConnectionMessage(error.message || "Verbindung zum Pi unterbrochen · bitte Heimnetz oder VPN prüfen.");
  } finally {
    piPollBusy = false;
  }
}

async function openPiTracker(startup = false) {
  const { response, version } = await piRequest();
  const file = new File([await response.blob()], "Pi-Tracker.json");
  const opened = await readTrackerFile(file, null, { startup, piVersion: version });
  if (opened && !startup) rememberPi(true);
  return opened;
}

async function restorePiTracker() {
  try {
    if (location.protocol === "https:" && localStorage.getItem("tasktracker-sb-pi-enabled") === "1") {
      if (githubPagesHosting && localStorage.getItem('tasktracker-sb-v1-sync-provider') !== 'pi') return false;
      if (githubPagesHosting && !localStorage.getItem("tasktracker-sb-pi-endpoint")) return false;
      piConnection = piConnectionFromInputs();
      return await openPiTracker(true);
    }
  } catch {
    showFileError(new Error("Der Pi-Tracker konnte nicht geladen werden. Du kannst die Verbindung unter Einstellungen erneut versuchen."));
  }
  return false;
}

const syncConflictDialog = document.querySelector("#sync-conflicts");
const syncConflictForm = document.querySelector("#sync-conflicts-form");
const syncFieldNames = { projectOrder: "Projektreihenfolge", semester: "Semestereinstellungen", deletedAt: "Im Papierkorb seit", title: "Titel", description: "Anmerkungen", due: "Frist", planned: "Bearbeitungsdatum", status: "Status", progress: "Fortschritt", progressMode: "Fortschrittsberechnung", projectId: "Projekt", checklist: "Unteraufgaben", text: "Text", done: "Erledigt", subtaskDoneOn: "Abschlusstag der Unteraufgabe", timeTracking: "Zeiterfassung", freeTimeTracking: "Freie Zeiterfassung", name: "Name", parentId: "Übergeordnetes Projekt" };
function syncConflictLabel(conflict, local, remote) {
  const path = conflict.path;
  if (!path.length) return "Vollständiger Tracker";
  const collection = path[0];
  if (["tasks", "projects"].includes(collection) && path.length > 1) {
    const record = local[collection].find(t => t.id === path[1]) || remote[collection].find(t => t.id === path[1]);
    const subtask = path[2] === "checklist" && path.length > 3
      ? [local, remote].flatMap(doc => doc.tasks.find(t => t.id === path[1])?.checklist || []).find(item => item.id === path[3]) : null;
    return (record?.title || record?.name || path[1]) + " · " + (path.length === 2 ? "Gelöscht oder geändert" : path.slice(2).map((k, i) => i === 1 && subtask ? subtask.text : syncFieldNames[k] || k).join(" / "));
  }
  return path.map(k => syncFieldNames[k] || k).join(" / ");
}
function syncConflictValue(value, path, document) {
  if (value === undefined) return "Gelöscht / nicht vorhanden";
  if (path.at(-1) === "projectId") return trackerFiles.projectLabels(document).get(value) || "Ohne Projekt";
  if (path.at(-1) === "status") return { open: "Offen", doing: "In Bearbeitung", done: "Erledigt" }[value] || String(value);
  if (["timeTracking", "freeTimeTracking"].includes(path.at(-1)) && taskTime.valid(value)) {
    const phase = value.mode === "standard" ? "Standard-Timer" : "Pomodoro · " + ({ focus: "Fokus", short: "Kurze Pause", long: "Lange Pause" }[value.phase]);
    return phase + "\n" + (value.startedAt === null ? "Angehalten" : "Läuft seit " + new Date(value.startedAt).toLocaleString("de-DE")) +
      "\nGespeicherte Arbeitszeit: " + views.timer.formatTime(value.totalMs) + "\nBisherige Zeit dieser Phase: " + views.timer.formatTime(value.elapsedMs) +
      "\nZeiteinträge: " + value.entries.length + "\nAbgeschlossene Fokusphasen: " + value.rounds;
  }
  if (typeof value === "boolean") return value ? "Ja" : "Nein";
  if (value === "") return "Leer";
  if (typeof value !== "object" || value === null) return String(value);
  return JSON.stringify(value, (key, item) => item, 2);
}
function choosePiConflicts(base, local, remote, wholeDocument = false) {
  const initial = trackerMerge.plan(base, local, remote);
  document.querySelector("#sync-conflicts-description").textContent = wholeDocument || !base
    ? "Eine sichere Zusammenführung ist nicht möglich: Der gemeinsame Ausgangsstand fehlt oder die Kombination verletzt Aufgaben-, Projekt- oder Timerregeln. Wähle eine vollständige Fassung. Dabei werden Änderungen der anderen Fassung nicht übernommen. Du kannst abbrechen und vorher eine Kopie speichern."
    : "Diese Angaben wurden auf beiden Geräten geändert. Wähle für jeden Konflikt die gewünschte Fassung. Alle unabhängigen Änderungen bleiben erhalten.";
  const list = document.querySelector("#sync-conflicts-list");
  list.replaceChildren();
  const error = document.querySelector("#sync-conflicts-error");
  error.hidden = true;
  const wholeButton = document.createElement("button");
  wholeButton.type = "button"; wholeButton.className = "button";
  wholeButton.textContent = "Vollständige Fassungen vergleichen";
  wholeButton.hidden = !base;
  initial.conflicts.forEach((conflict, index) => {
    const fieldset = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = syncConflictLabel(conflict, local, remote);
    const choices = document.createElement("div"); choices.className = "sync-conflict-choices";
    for (const side of ["local", "remote"]) {
      const label = document.createElement("label"); label.className = "sync-conflict-choice";
      const input = document.createElement("input");
      input.type = "radio"; input.name = "conflict-" + index; input.value = side; input.required = true;
      const title = document.createElement("strong"); title.textContent = side === "local" ? "Dieses Gerät" : cloudLink ? 'Supabase / anderes Gerät' : "Pi / anderes Gerät";
      const content = document.createElement("pre");
      content.textContent = syncConflictValue(conflict[side], conflict.path, side === "local" ? local : remote);
      label.append(input, title, content); choices.append(label);
    }
    fieldset.append(legend, choices); list.append(fieldset);
  });
  list.append(wholeButton);
  return new Promise(resolve => {
    let result = null;
    wholeButton.addEventListener("click", () => { result = "whole"; syncConflictDialog.close(); });
    const submit = event => {
      event.preventDefault();
      const values = new FormData(syncConflictForm);
      const choices = Object.fromEntries(initial.conflicts.map((c, i) => [c.key, values.get("conflict-" + i)]));
      try {
        result = trackerMerge.validate(trackerMerge.plan(base, local, remote, choices).document);
        syncConflictDialog.close();
      } catch (failure) {
        result = null; error.textContent = failure.message + " Bitte passe die Auswahl an oder brich ab und sichere eine Kopie."; error.hidden = false;
      }
    };
    syncConflictForm.addEventListener("submit", submit);
    syncConflictDialog.addEventListener("close", () => {
      syncConflictForm.removeEventListener("submit", submit);
      resolve(result);
    }, { once: true });
    syncConflictDialog.showModal();
  }).then(result => result === "whole" ? choosePiConflicts(null, local, remote, true) : result);
}
document.querySelector("#sync-conflicts-cancel").addEventListener("click", () => syncConflictDialog.close());

async function reconcilePiTracker() {
  const { response, version } = await piRequest();
  const remote = trackerFiles.parse(await response.text());
  const local = structuredClone(fileDocument);
  let base = piBaseDocument;
  // A different tracker identity must never be merged by coincidentally matching IDs.
  if (local.id !== remote.id || (base && base.id !== local.id)) base = null;
  const plan = trackerMerge.plan(base, local, remote);
  let merged;
  if (plan.conflicts.length) merged = await choosePiConflicts(base, local, remote);
  else {
    try { merged = trackerMerge.validate(plan.document); }
    catch { merged = await choosePiConflicts(null, local, remote, true); }
  }
  if (!merged) return false;
  // Persist the resolved draft and its new base together BEFORE adopting it or retrying PUT.
  await taskStorage.saveDraft({ name: fileName, document: merged, piRevision: version, piBaseDocument: remote });
  fileDocument = merged;
  piBaseDocument = structuredClone(remote);
  piRevision = version;
  tasks = trackerFiles.toTasks(merged);
  fileDirty = true;
  completionUndo = null;
  document.querySelector("#completion-feedback").hidden = true;
  fileMessage = "Änderungen zusammengeführt · Übertragung läuft";
  updateProjectOptions();
  refreshHomeTasks();
  return true;
}

async function savePiTracker(initialize = false) {
  if (!canChangeFile() || !tasksLoaded || pendingFileDraft || (initialize ? !!piRevision : !piRevision)) return;
  setFileBusy(true);
  try {
    const document = currentTrackerDocument();
    trackerFiles.validate(document);
    const body = JSON.stringify(document, null, 2);
    const condition = initialize ? { "If-None-Match": "*" } : { "If-Match": piRevision };
    const { version } = await piRequest({
      method: "PUT", body, headers: { "Content-Type": "application/json", ...condition }
    });
    if (initialize) {
      await readTrackerFile(new File([body], "Pi-Tracker.json"), null, { startup: true, piVersion: version });
    } else {
      piRevision = version;
      piBaseDocument = structuredClone(document);
    }
    fileDirty = false;
    piSaveBlockedRevision = null;
    piSaveRetryAt = 0;
    fileMessage = "Auf Pi gespeichert";
    rememberPi(true);
    try { await taskStorage.clearDraft(); }
    catch { fileMessage += " · ältere Entwurfssicherung bleibt im Browser"; }
  } catch (error) {
    if (!initialize && error.status === 412) {
      try {
        if (await reconcilePiTracker()) {
          piSaveBlockedRevision = null;
          piSaveRetryAt = 0;
          return;
        }
      } catch (mergeError) { error = mergeError; }
      piSaveBlockedRevision = piRevision;
    }
    if (!initialize && error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status)) {
      piSaveBlockedRevision = piRevision;
    }
    piSaveRetryAt = Date.now() + 5000;
    showFileError(error);
  } finally { setFileBusy(false); }
}

async function connectPi(initialize = false) {
  if (!canChangeFile()) return;
  const previous = piConnection;
  try {
    if (initialize && cloudLink) throw new Error('Bitte zuerst zu Browseraufgaben oder einer lokalen Trackerdatei wechseln, bevor du eine Erstkopie auf dem Pi anlegst.');
    const next = piConnectionFromInputs();
    if (piRevision && previous && (previous.endpoint !== next.endpoint || previous.key !== next.key)) {
      throw new Error("Bitte zuerst zu den Browseraufgaben oder einer lokalen Trackerdatei wechseln, bevor du einen anderen Pi verbindest. Der aktuelle Tracker bleibt unverändert.");
    }
    piConnection = next;
    if (initialize) { await savePiTracker(true); return; }
    setFileBusy(true);
    if (!await openPiTracker()) piConnection = previous;
    piConnectionMessage = "";
  }
  catch (error) { piConnection = previous; showFileError(error); }
  finally { setFileBusy(false); }
}
document.querySelector("#pi-open").addEventListener("click", () => connectPi());
document.querySelector("#pi-initialize").addEventListener("click", () => connectPi(true));
document.querySelector("#pi-save").addEventListener("click", () => savePiTracker());
setInterval(pollPiChanges, 500);
document.addEventListener("visibilitychange", pollPiChanges);
// Editor drafts are local input snapshots, never replacements for tracker documents.
// The menu uses the active working copy, plus project metadata from other accessible trackers.
function spaceProjects(space) {
  const active = (cloudLink?.fileId || '') === space.id;
  const rows = active ? fileDocument?.projects : space.project_rows;
  return Array.isArray(rows) ? rows.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string') : [];
}

function trackerGroups() {
  const groups = trackerCloud.session && cloudSpaces ? [...cloudSpaces] : [];
  if (cloudLink && !groups.some(item => item.id === cloudLink.fileId)) {
    groups.unshift({ id: cloudLink.fileId, title: cloudLink.title, personal: cloudLink.personal, owner_id: cloudLink.owner });
  }
  if (!cloudLink) groups.unshift({ id: '', title: fileName || (fileDocument?.name ?? 'Browseraufgaben'), local: true });
  const account = trackerCloud.session?.accountId;
  return groups.map(space => ({
    id: space.id, active: space.id === (cloudLink?.fileId || ''),
    scope: space.local ? 'local:' + (fileDocument?.id || fileName || 'browser') : 'cloud:' + JSON.stringify([trackerCloud.config?.clientId, account, space.id]),
    title: space.title,
    label: space.local ? 'Lokal' : space.personal ? 'Privat' : space.owner_id === account ? 'Eigenes Projekt' : 'Freigegeben',
    projects: spaceProjects(space)
  })).sort((a,b) => Number(!a.local && a.label !== 'Privat') - Number(!b.local && b.label !== 'Privat'));
}

// Store only disclosure preferences, never task content or user names.
const foldedGroups = new Map();
function disclosure(scope, key, label, content, initiallyClosed = false) {
  const storageKey = 'tasktracker-nav-v1:' + JSON.stringify([scope,key]);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tree-toggle';
  button.setAttribute('aria-controls', content.id);
  button.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 3.5 4.5 4.5L6 12.5"/></svg>';
  function paint() {
    button.setAttribute('aria-expanded', String(!content.hidden));
    button.setAttribute('aria-label', label + (content.hidden ? ' ausklappen' : ' einklappen'));
    button.title = button.getAttribute('aria-label');
  }
  let saved = foldedGroups.get(storageKey);
  try { saved ??= localStorage.getItem(storageKey); } catch {}
  content.hidden = saved == null ? initiallyClosed : saved === 'closed';
  button.addEventListener('click', () => {
    content.hidden = !content.hidden;
    const value = content.hidden ? 'closed' : 'open';
    foldedGroups.set(storageKey,value);
    try { localStorage.setItem(storageKey,value); } catch {}
    paint();
  });
  paint();
  return button;
}

async function switchSidebarTracker(space, key, select) {
  if (cloudBusy || cloudSyncBusy || !canChangeFile()) {
    await closeMobileMenu();
    showFileError(Error('Abgleich läuft. Bitte gleich erneut versuchen.'));
    return;
  }
  await cloudAction(async () => {
    try { await openCloudSpace(space.id); }
    catch (error) { await closeMobileMenu(); showFileError(error); return; }
    if (cloudLink?.fileId !== space.id) return;
    taskScope.chooseOne(true);
    select(key);
  });
}

function cloudScope(fileId, accountId = trackerCloud.session?.accountId) {
  if (!trackerCloud.config || !accountId) throw new Error('Bitte zuerst bei Supabase anmelden.');
  return trackerCloud.config.clientId + '|' + accountId + '|' + fileId;
}
function cloudCache(document, link = cloudLink) { return { ...structuredClone(link), working: structuredClone(document), enabled: true }; }
async function persistCloudCache(document) {
  trackerMerge.validate(document);
  const saved = await taskStorage.saveCloudCache(cloudCache(document), cloudLink.cacheVersion);
  cloudLink.cacheVersion = saved.cacheVersion; cloudNextSync = 0;
}
function cloudError(error) {
  const output = document.querySelector('#cloud-error');
  output.textContent = error?.message || 'Die Cloud-Verbindung konnte nicht hergestellt werden. Dein Arbeitsstand bleibt auf diesem Gerät.';
  output.hidden = false;
}
async function applyCloudRecord(record, working = record.document, expectedVersion = cloudLink?.cacheVersion, accountId = trackerCloud.session?.accountId) {
  trackerMerge.validate(working); trackerMerge.validate(record.document);
  if (!/^"[^"\r\n]+"$/.test(record.etag) || !/^[A-Za-z0-9_-]{6,200}$/.test(record.id)) throw new Error('Ungültiger gespeicherter Cloud-Stand.');
  const link = { scope: cloudScope(record.id, accountId), clientId: trackerCloud.config.clientId, accountId,
    fileId: record.id, title: record.title, personal: record.personal, owner: record.owner, etag: record.etag, base: structuredClone(record.document), enabled: true };
  const persisted = await taskStorage.saveCloudCache(cloudCache(working, link), expectedVersion, true);
  link.cacheVersion = persisted.cacheVersion;
  if (cloudLink?.scope !== link.scope) {
    views.home.clearProjectFilter();
    cloudElement('sharing').open = false;
    delete cloudElement('sharing').dataset.project;
    cloudElement('members').replaceChildren();
    cloudElement('person').value = '';
    cloudElement('list').value = record.id;
  }
  cloudLink = link; fileDocument = structuredClone(working); tasks = trackerFiles.toTasks(fileDocument);
  fileHandle = null; fileBaseline = null; fileName = record.title || 'Cloud-Tracker.json';
  piRevision = null; piBaseDocument = null; pendingFileDraft = null;
  fileDirty = !trackerMerge.equal(working, record.document); fileAutoSaveBlocked = true; tasksLoaded = true;
  completionUndo = null; cloudConflict = false; cloudMessage = '';
  document.querySelector('#completion-feedback').hidden = true;
  rememberPi(false);
  try { localStorage.setItem('tasktracker-sb-v1-sync-provider', 'cloud'); } catch {}
  updateProjectOptions(); refreshHomeTasks(); updateFileStatus();
}
async function leaveCloudTracker() {
  if (!cloudLink) return;
  const cache = cloudCache(fileDocument); cache.enabled = false;
  await taskStorage.saveCloudCache(cache, cloudLink.cacheVersion, true);
  cloudElement('sharing').open = false;
  cloudElement('members').replaceChildren();
  delete cloudElement('sharing').dataset.project;
  cloudLink = null; cloudConflict = false; cloudMessage = '';
  taskScope.controls();
}
function canApplyCloud() {
  return !views.home.checklistRefreshDelay() && !quickSubtaskSaving && !views.week.isDragging() && !!cloudLink && trackerCloud.session?.accountId === cloudLink.accountId && trackerCloud.config?.clientId === cloudLink.clientId &&
    canChangeFile() && !views.editor.isOpen() && !semesterDialog.open && !syncConflictDialog.open && !views.home.isProjectDragging() && !views.today.isDragging();
}
async function rememberCloudUpload(link, snapshot) {
  // A verified upload can finish after a newer local save. Preserve that save,
  // but remember the uploaded local ancestor so it cannot conflict with itself.
  // Wait only for local persistence; network transfer never locks the timer.
  while (cloudLink === link && !canChangeFile()) await new Promise(resolve => setTimeout(resolve, 25));
  if (cloudLink !== link) return;
  setFileBusy(true);
  try {
    const nextLink = { ...link, base: structuredClone(snapshot) };
    // Keep the previous ETag intentionally: even after a reload Cloud must be
    // fetched again to reconcile independent remote fields from the upload.
    const cached = await taskStorage.saveCloudCache(cloudCache(fileDocument, nextLink), link.cacheVersion);
    nextLink.cacheVersion = cached.cacheVersion;
    cloudLink = nextLink;
    fileDirty = true; cloudConflict = false; cloudMessage = ''; cloudNextSync = 0;
  } finally { setFileBusy(false); }
}
async function syncCloudTracker(resolveConflicts = false) {
  if (cloudSyncBusy || cloudBusy || !canApplyCloud() || (cloudConflict && !resolveConflicts)) return;
  cloudSyncBusy = true; cloudNextSync = Date.now() + 3000; updateCloudUI();
  const scope = cloudLink.scope;
  try {
    if (!navigator.onLine) throw new Error('Offline · Änderungen bleiben auf diesem Gerät und werden nach der Wiederverbindung abgeglichen.');
    let remote = await trackerCloud.get(cloudLink.fileId, cloudLink.etag);
    if (!canApplyCloud() || cloudLink.scope !== scope) return;
    if (remote.unchanged && !fileDirty) { cloudMessage = ''; document.querySelector('#cloud-error').hidden = true; return; }
    if (remote.unchanged) remote = await trackerCloud.get(cloudLink.fileId);
    if (!canApplyCloud() || cloudLink.scope !== scope) return;
    const cache = await taskStorage.loadCloudCache(scope);
    if (cache?.cacheVersion !== cloudLink.cacheVersion) throw new Error('Der Cloud-Arbeitsstand wurde in einem anderen Fenster geändert. Bitte neu laden.');
    if (!canApplyCloud() || cloudLink.scope !== scope) return;
    const snapshot = structuredClone(fileDocument);
    let base = cloudLink.base;
    if (snapshot.id !== remote.document.id || base.id !== snapshot.id) base = null;
    const plan = trackerMerge.plan(base, snapshot, remote.document);
    let merged;
    try { if (!plan.conflicts.length) merged = trackerMerge.validate(plan.document); } catch { /* Ask for a complete valid version. */ }
    if (!merged) {
      cloudConflict = true; cloudMessage = 'Gleichzeitige Änderungen benötigen deine Auswahl. Öffne „Konflikte klären“.';
      if (!resolveConflicts) return;
      setFileBusy(true);
      try { merged = await choosePiConflicts(base, snapshot, remote.document, !plan.conflicts.length); } finally { setFileBusy(false); }
      if (!merged) return;
    }
    let saved = remote;
    const uploadLink = cloudLink;
    const uploaded = !trackerMerge.equal(merged, remote.document);
    if (uploaded) saved = await trackerCloud.put(uploadLink.fileId, merged, remote.etag);
    if (!canApplyCloud() || cloudLink !== uploadLink || !trackerMerge.equal(fileDocument, snapshot)) {
      if (uploaded) await rememberCloudUpload(uploadLink, snapshot);
      return;
    }
    setFileBusy(true);
    try { await applyCloudRecord(saved); } finally { setFileBusy(false); }
    document.querySelector('#cloud-error').hidden = true;
  } catch (error) {
    if (error.revoked && cloudLink?.scope === scope) {
      if (!fileDirty && canApplyCloud()) {
        setFileBusy(true);
        try { await showBrowserAfterCloud(); await refreshCloudSpaces(); }
        finally { setFileBusy(false); }
      } else {
        cloudMessage = 'Freigabe entzogen · Änderungen als JSON exportieren';
        cloudNextSync = Infinity;
      }
      cloudError(error);
    } else if (error.conflict) cloudNextSync = Date.now() + 500;
    else { cloudMessage = error.auth ? 'Supabase-Anmeldung prüfen · Änderungen bleiben lokal gesichert.' : 'Abgleich unterbrochen · Arbeitsstand auf diesem Gerät gesichert'; cloudError(error); cloudNextSync = error.auth ? Infinity : Date.now() + Math.max(10000, (error.retryAfter || 0) * 1000); }
  } finally { cloudSyncBusy = false; updateFileStatus(); }
}
async function cloudAction(action) {
  if (cloudBusy || cloudSyncBusy || !canChangeFile()) {
    cloudError(Error('Abgleich läuft. Bitte gleich erneut versuchen.'));
    return;
  }
  cloudBusy = true; setFileBusy(true); document.querySelector('#cloud-error').hidden = true;
  try { await action(); } catch (error) { cloudError(error); }
  finally { cloudBusy = false; setFileBusy(false); }
}
async function showBrowserAfterCloud() {
  await leaveCloudTracker();
  const [localTasks, freeTime, order, styles] = await Promise.all([taskStorage.load(), taskStorage.loadFreeTime(), taskStorage.loadProjectOrder(), taskStorage.loadProjectStyles()]);
  fileDocument = null; fileHandle = null; fileBaseline = null; fileName = ''; fileDirty = false;
  tasks = localTasks; browserFreeTime = freeTime; browserProjectOrder = order; browserProjectStyles = styles;
  views.home.clearProjectFilter(); updateProjectOptions(); refreshHomeTasks();
}
function updateCloudUI() {
  const account = trackerCloud.session;
  const busy = cloudBusy || cloudSyncBusy || fileBusy || savingTask;
  const hasPrivate = cloudSpaces?.some(space => space.personal);
  cloudElement('setup').hidden = trackerCloud.hosted || !!account;
  cloudElement('login-form').hidden = !cloudReady || !trackerCloud.config || !!account;
  cloudElement('setup').querySelector('summary').textContent = trackerCloud.config ? 'Verbindung ändern' : 'Projekt verbinden';
  cloudElement('disconnect').hidden = !account;
  const spaces = cloudElement('spaces');
  if (spaces.hidden === !!account) spaces.hidden = !account;
  cloudElement('sync').hidden = !cloudLink;
  cloudElement('sync').textContent = cloudConflict ? 'Konflikte klären' : 'Jetzt synchronisieren';
  cloudElement('first').hidden = !cloudSpaces || hasPrivate || !!cloudLink;
  cloudElement('self').value = account?.accountId || '';
  showProjectControls();
  if (!account && cloudElement('inbox').dataset.account) {
    ++inboxVersion;
    delete cloudElement('inbox').dataset.account;
    cloudElement('inbox').open = cloudElement('id-info').open = false;
    cloudElement('handle').value = '';
    delete cloudElement('handle').dataset.edited;
    cloudElement('requests').replaceChildren();
    for (const id of ['badge', 'profile-status', 'people-note']) cloudElement(id).textContent = '';
  }
  // Periodic sync must not blur text fields or dismiss the mobile keyboard.
  for (const control of document.querySelectorAll('[aria-labelledby="cloud-title"] button')) control.disabled = busy;
  for (const id of ['list','target']) cloudElement(id).disabled = cloudBusy || fileBusy || savingTask;
  for (const input of document.querySelectorAll('.cloud-form input')) input.disabled = cloudBusy;
  cloudElement('open').disabled = busy || !cloudElement('list').value;
  cloudElement('status').textContent = !cloudReady ? 'Verbindung wird geprüft …' :
    !trackerCloud.config ? 'Optional mit Supabase synchronisieren. Bis zur Anmeldung bleiben deine Aufgaben lokal.' :
    !account ? 'Melde dich an oder erstelle mit E-Mail-Adresse und Passwort ein Konto.' :
    account.displayName + ' · ' + (cloudMessage || (cloudLink ? (cloudLink.personal ? 'Privat' : 'Gemeinsames Projekt') +
      ' · ' + cloudLink.title + (fileDirty ? ' · Übertragung ausstehend' : ' · synchronisiert') : 'Bitte einen Tracker auswählen.'));
}
async function refreshCloudSpaces() {
  const actor = trackerCloud.session;
  const spaces = await trackerCloud.spaces();
  if (actor !== trackerCloud.session) return;
  installCloudSpaces(spaces);
}
function installCloudSpaces(spaces) {
  cloudSpaces = spaces;
  taskScope.controls();
  views.home.renderProjectMenu();
  const select = cloudElement('list');
  const current = select.value || cloudLink?.fileId;
  select.replaceChildren(...cloudSpaces.map(space => new Option(
    (space.personal ? 'Privat' : space.owner_id === trackerCloud.session.accountId ? 'Eigenes Projekt' : 'Freigegeben') + ' · ' + space.title, space.id)));
  const preferred = cloudSpaces.find(space => space.id === current) || cloudSpaces.find(space => space.personal);
  if (preferred) select.value = preferred.id;
  if (!cloudSpaces.length) select.replaceChildren(new Option('Noch kein Tracker vorhanden', ''));
  showProjectControls();
  if (activeView === 'settings' || activeView === 'users' || !cloudElement('inbox').dataset.account) refreshInbox();
}
async function openCloudSpace(fileId) {
  const remote = await trackerCloud.get(fileId);
  const saved = await taskStorage.loadCloudCache(cloudScope(fileId));
  if (!await confirmDataSwitch()) return;
  if (cloudLink && cloudLink.fileId !== fileId) await leaveCloudTracker();
  if (saved?.working && !trackerMerge.equal(saved.working, saved.base)) {
    await applyCloudRecord({ ...remote, etag: saved.etag, document: saved.base }, saved.working, saved.cacheVersion);
  } else await applyCloudRecord(remote, remote.document, saved?.cacheVersion || null);
  cloudNextSync = 0;
}
async function restoreCloudTracker() {
  try {
    await trackerCloud.init();
    cloudReady = true;
    if (trackerCloud.config) {
      cloudElement('url').value = trackerCloud.config.clientId;
      cloudElement('api-key').value = trackerCloud.config.apiKey;
    }
    if (!trackerCloud.session) return false;
    const key = 'active:' + trackerCloud.config.clientId + '|' + trackerCloud.session.accountId;
    const active = await taskStorage.cloudLoad(key) ?? await taskStorage.cloudLoad('active');
    const scoped = active?.enabled && active.clientId === trackerCloud.config.clientId && active.accountId === trackerCloud.session.accountId;
    try {
      if (!navigator.onLine) throw Object.assign(Error('Offline · Arbeitsstand auf diesem Gerät'), { offline: true });
      await refreshCloudSpaces();
      if (!scoped) {
        // An intentional switch to browser, file or Pi data takes priority.
        if (active?.enabled === false || localStorage.getItem('tasktracker-sb-v1-sync-provider') === 'pi' ||
            await taskStorage.loadDraft() || await taskStorage.loadRecentTracker()) return false;
        const own = cloudSpaces.find(space => space.personal);
        if (!own) return false;
        await openCloudSpace(own.id);
        return !!cloudLink;
      }
      if (!cloudSpaces.some(s => s.id === active.fileId)) throw Object.assign(Error('Keine Freigabe mehr für dieses Projekt.'), { revoked: true });
      await openCloudSpace(active.fileId);
      return true;
    } catch (error) {
      // Recover only this account's existing local copy; a revoked clean copy is never opened.
      if ((!error.offline && !error.revoked) || !scoped || active.scope !== cloudScope(active.fileId)) throw error;
      const saved = await taskStorage.loadCloudCache(active.scope);
      if (!saved?.enabled || saved.scope !== active.scope || saved.clientId !== active.clientId ||
          saved.accountId !== active.accountId || saved.fileId !== active.fileId || !saved.cacheVersion) throw error;
      if (error.revoked && trackerMerge.equal(saved.working, saved.base)) return false;
      await applyCloudRecord({ id: saved.fileId, title: saved.title, personal: saved.personal,
        owner: saved.owner, etag: saved.etag, document: saved.base }, saved.working, saved.cacheVersion);
      cloudMessage = error.revoked ? 'Freigabe entzogen · Änderungen als JSON exportieren' : 'Offline · Arbeitsstand auf diesem Gerät';
      cloudError(error);
      return true;
    }
  } catch (error) { cloudError(error); return false; }
  finally { cloudReady = true; updateCloudUI(); }
}
async function createCloudSpace(personal, copy) {
  if (!tasksLoaded || pendingFileDraft || fileDirty || (personal && cloudLink)) throw Error('Bitte zuerst die aktuellen Änderungen sichern und ausstehende Konflikte klären.');
  const title = personal ? 'Mein Tracker' : cloudElement('name').value.trim();
  if (!title) throw Error('Bitte einen Projektnamen eingeben.');
  const doc = copy ? currentTrackerDocument() : trackerFiles.fromTasks([]);
  if (copy && !window.confirm('Aktuellen Stand mit ' + doc.tasks.length + ' Aufgaben und ' + doc.projects.length + ' Projekten als privaten Tracker in Supabase speichern?')) return;
  if (!personal) {
    doc.name = title;
    doc.projects.push({ id: crypto.randomUUID(), name: title, parentId: '' });
  }
  const created = await trackerCloud.create(doc, title, personal);
  if (cloudLink) await leaveCloudTracker();
  await applyCloudRecord(created, created.document, null);
  cloudElement('new-project').reset();
  cloudElement('create-details').open = false;
  await refreshCloudSpaces();
}
// The recipient list is scoped to the explicit selection, never an implicit whole
// private tracker. Keep the same object while a matching request is in flight.
function projectRequest(project, operation, person = null, term = '') {
  if (project.key && cloudLink?.fileId === project.id && (fileDirty || pendingFileDraft || cloudConflict)) {
    throw Error('Bitte zuerst die Änderungen am Tracker synchronisieren.');
  }
  return trackerCloud.people(operation, project.id, person, term, project.key ? project : null);
}

function projectChoices(source) {
  const choices = [];
  const current = source.id === cloudLink?.fileId;
  const shared = current ? fileDocument?.sharedProjectId : source.shared_key;
  const revision = current ? Number(JSON.parse(cloudLink.etag)) : source.revision;
  if (!shared) {
    const labels = current ? trackerFiles.projectLabels(fileDocument) : null;
    for (const project of spaceProjects(source)) {
      const name = labels?.get(project.id) || project.name;
      choices.push({ id: source.id, title: name, key: project.id, revision });
    }
  }
  if (!source.personal) choices.push({ id: source.id, title: source.title });
  return choices;
}

function showProjectControls() {
  const account = trackerCloud.session?.accountId;
  const direct = activeView === 'users';
  const spaceId = cloudElement('list').value;
  const owned = (cloudSpaces || []).filter(space => account && space.owner_id === account && (direct || space.id === spaceId));
  const target = cloudElement('target');
  const sharing = cloudElement('sharing');
  const choices = [];
  for (const source of owned) {
    for (const item of projectChoices(source)) {
      const title = item.key ? item.title : (source.shared_key ? 'Geteiltes Projekt · ' : 'Gesamter Tracker · ') + item.title;
      const caption = direct && owned.length > 1 && item.key ? source.title + ' · ' + title : title;
      const key = item.key ? 'id:' + item.key : 'all';
      choices.push({ ...item, caption, value: direct ? JSON.stringify([item.id, key]) : key });
    }
  }
  const oldKey = target.value;
  const menuKey = JSON.stringify([account, direct, direct ? null : spaceId, choices.map(item => [item.value, item.caption])]);
  if (target.dataset.options !== menuKey) {
    const sameSpace = target.dataset.space === (direct ? 'users' : spaceId);
    target.dataset.options = menuKey;
    target.dataset.space = direct ? 'users' : spaceId;
    target.replaceChildren(...choices.map(item => new Option(item.caption, item.value)));
    if (sameSpace && choices.some(item => item.value === oldKey)) target.value = oldKey;
    else if (direct) {
      const preferred = choices.find(item => item.id === cloudLink?.fileId &&
        (item.key ? 'id:' + item.key === selectedShareProject : !cloudLink.personal)) ||
        choices.find(item => item.id === cloudLink?.fileId);
      if (preferred) target.value = preferred.value;
    }
  }
  const next = choices[target.selectedIndex];
  const changed = invitationTarget?.id !== next?.id || invitationTarget?.key !== next?.key ||
    invitationTarget?.title !== next?.title;
  if (changed) {
    invitationTarget = next;
    sharing.open = false;
    cloudElement('person').value = '';
    for (const id of ['results', 'found', 'members', 'sent']) cloudElement(id).replaceChildren();
  } else if (next) invitationTarget.revision = next.revision;
  if (sharing.hidden !== !next) sharing.hidden = !next;
  cloudElement('no-projects').hidden = !direct || !cloudSpaces || !!next;
  if (direct && next && !sharing.open) {
    sharing.open = true;
    cloudElement('members').replaceChildren(peopleRow('Mitglieder werden geladen …'));
    // Reading the list must not block editing or invite someone on its own.
    searchPeople();
    projectPeople('list').catch(error => {
      if (invitationTarget === next) cloudElement('members').replaceChildren(peopleRow(error.message));
    });
  }
  const hint = !next ? '' : next.key
    ? 'Nach der Annahme können Mitglieder die Aufgaben von „' + next.title + '“ samt Notizen und Zeiten bearbeiten. Unterprojekte und andere Projekte bleiben getrennt.'
    : 'Du gibst alle Inhalte von „' + next.title + '“ zur Bearbeitung frei.';
  if (cloudElement('share-hint').textContent !== hint) cloudElement('share-hint').textContent = hint;
}

function peopleButton(label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button';
  button.textContent = label;
  button.addEventListener('click', () => cloudAction(action));
  return button;
}

function peopleRow(title, note, ...buttons) {
  const row = document.createElement('li');
  const label = document.createElement('span');
  label.textContent = title;
  if (note) {
    const detail = document.createElement('small');
    detail.textContent = note;
    label.append(detail);
  }
  row.append(label, ...buttons);
  return row;
}

// Keep the existing rows (including focus and scroll anchors) across background
// refreshes. Never reuse actions from another account or sharing target.
const peopleLists = new WeakMap();
function renderPeopleList(list, scope, entries, makeRow, emptyText) {
  const snapshot = JSON.stringify(entries);
  const old = peopleLists.get(list.firstChild);
  if (old?.scope === scope && old.snapshot === snapshot) return;
  const rows = entries.map(makeRow);
  if (!rows.length && emptyText) rows.push(peopleRow(emptyText));
  list.replaceChildren(...rows);
  if (list.firstChild) peopleLists.set(list.firstChild, { scope, snapshot });
}

let inboxVersion = 0;
async function loadInbox(operation = 'inbox', term = '') {
  const account = trackerCloud.session;
  if (!account) return;
  cloudElement('inbox').dataset.account = account.accountId;
  const version = ++inboxVersion;
  const result = await trackerCloud.people(operation, null, null, term);
  if (account !== trackerCloud.session || version !== inboxVersion) return;
  cloudElement('people-note').textContent = '';
  const input = cloudElement('handle');
  if (operation === 'profile' || (!input.dataset.edited && input !== document.activeElement)) {
    if (input.value !== (result.handle || '')) input.value = result.handle || '';
    delete input.dataset.edited;
  }
  if (operation === 'profile') cloudElement('profile-status').textContent = result.handle
    ? 'Du bist als ' + result.handle + ' sichtbar.' : 'Du bist aus der Suche ausgeblendet.';
  const requests = cloudElement('requests');
  const badge = result.requests.length ? '(' + result.requests.length + ')' : '';
  if (cloudElement('badge').textContent !== badge) cloudElement('badge').textContent = badge;
  renderPeopleList(requests, account, result.requests, request => {
    async function respond(choice) {
      if (account !== trackerCloud.session) return;
      await trackerCloud.people(choice, request.id, request.sender);
      if (account !== trackerCloud.session) return;
      await loadInbox();
      if (choice === 'accept') {
        await refreshCloudSpaces();
        if (account !== trackerCloud.session) return;
        cloudElement('list').value = request.id;
        if (activeView === 'users') location.hash = 'einstellungen';
        updateCloudUI();
        cloudElement('people-note').textContent = '„' + request.title + '“ ist ausgewählt. Wähle „Öffnen“, um zum Projekt zu wechseln.';
      } else cloudElement('people-note').textContent = 'Einladung abgelehnt.';
    }
    return peopleRow(request.title, 'Von ' + (request.name || request.sender),
      peopleButton('Annehmen', () => respond('accept')), peopleButton('Ablehnen', () => respond('decline')));
  }, 'Keine offenen Einladungen.');
}

function refreshInbox() {
  if (!trackerCloud.session) return;
  const account = trackerCloud.session;
  loadInbox().catch(error => {
    if (account === trackerCloud.session && (activeView === 'settings' || activeView === 'users')) cloudElement('people-note').textContent = error.message;
  });
}

async function projectPeople(operation, person = null, handle = '') {
  const project = invitationTarget;
  if (!project || !cloudElement('sharing').open) return;
  const version = ++membershipVersion;
  const members = await projectRequest(project, operation, person, handle);
  if (invitationTarget !== project || version !== membershipVersion) return;
  const list = cloudElement('members');
  renderPeopleList(list, project, members, member => {
    const label = member.pending ? 'Einladung zurückziehen' : 'Zugriff entziehen';
    const name = member.name || member.id;
    return peopleRow(name, member.pending ? 'Eingeladen' : 'Mitglied', peopleButton(label, async () => {
      if (invitationTarget === project && window.confirm(label + ' für ' + name + ' in „' + project.title + '“?')) {
        await projectPeople(member.pending ? 'cancel' : 'remove', member.id);
      }
    }));
  }, 'Noch keine weiteren Mitglieder.');
  if (operation !== 'list' || activeView !== 'users') await searchPeople();
  if (operation === 'invite' && invitationTarget === project) {
    cloudElement('sent').textContent = 'Einladung gesendet. Du siehst sie unter „Mitglieder und offene Einladungen“.';
  }
}

async function searchPeople() {
  const project = invitationTarget;
  if (!project) return;
  const version = ++peopleSearchVersion;
  const term = cloudElement('person').value.trim();
  const results = cloudElement('results');
  const status = cloudElement('found');
  // Clearing a long list before the response clamps the page scroll position to zero.
  if (!results.childElementCount) status.textContent = 'Nutzer werden gesucht …';
  const byId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(term);
  let matches;
  try {
    matches = byId ? [{ id: term.toLowerCase(), name: '' }] : await projectRequest(project, 'search', null, term);
  } catch (error) {
    if (invitationTarget === project && version === peopleSearchVersion) {
      status.textContent = error.message;
      results.replaceChildren();
    }
    return;
  }
  if (invitationTarget !== project || version !== peopleSearchVersion) return;
  const message = matches.length > 40 ? 'Die ersten 40 Treffer. Grenze die Suche weiter ein.' :
    matches.length ? 'Einladbare Nutzer' : 'Keine Treffer. Nur sichtbare Nutzernamen werden gelistet. Du kannst auch eine genaue Konto-ID eingeben.';
  if (status.textContent !== message) status.textContent = message;
  renderPeopleList(results, project, matches.slice(0, 40), match => {
    const name = match.name || match.id;
    return peopleRow(name, '', peopleButton('Einladen', async () => {
      if (invitationTarget !== project) return;
      if (!window.confirm(name + ' zur Bearbeitung von „' + project.caption + '“ einladen?')) return;
      cloudElement('person').value = '';
      await projectPeople('invite', match.id, match.name);
    }));
  });
}

cloudElement('list').addEventListener('change', showProjectControls);
cloudElement('target').addEventListener('change', showProjectControls);
cloudElement('sharing').addEventListener('toggle', () => {
  if (activeView !== 'users' && cloudElement('sharing').open) cloudAction(() => projectPeople('list'));
});
cloudElement('grant').addEventListener('submit', event => {
  event.preventDefault();
  cloudAction(searchPeople);
});
cloudElement('profile').addEventListener('submit', event => {
  event.preventDefault();
  cloudAction(() => loadInbox('profile', cloudElement('handle').value.trim()));
});
cloudElement('handle').addEventListener('input', event => {
  event.target.dataset.edited = 'true';
  cloudElement('profile-status').textContent = '';
});
cloudElement('reload').addEventListener('click', () => cloudAction(() => loadInbox()));
cloudElement('inbox').addEventListener('toggle', () => {
  if (cloudElement('inbox').open) refreshInbox();
});
cloudElement('config-form').addEventListener('submit', event => {
  event.preventDefault();
  cloudAction(async () => {
    trackerCloud.configure(cloudElement('url').value, cloudElement('api-key').value);
    registrationMode(false);
    cloudElement('login-form').reset();
    cloudElement('setup').open = false;
  });
});
let registering = false;
function registrationMode(enabled) {
  registering = enabled;
  cloudElement('password').value = '';
  cloudElement('password').autocomplete = enabled ? 'new-password' : 'current-password';
  cloudElement('password').minLength = enabled ? 8 : 1;
  cloudElement('login').textContent = enabled ? 'Konto erstellen' : 'Anmelden';
  cloudElement('mode').textContent = enabled ? 'Zurück zur Anmeldung' : 'Konto erstellen';
  cloudElement('error').hidden = true;
}
cloudElement('mode').addEventListener('click', () => registrationMode(!registering));
cloudElement('login-form').addEventListener('submit', event => {
  event.preventDefault();
  cloudAction(async () => {
    if (fileDirty || pendingFileDraft || !views.editor.persistDrafts()) throw Error('Vor der Anmeldung bitte offene Änderungen sichern.');
    const email = cloudElement('email').value.trim();
    const password = cloudElement('password').value;
    if (registering) {
      const signedIn = await trackerCloud.signup(email, password);
      registrationMode(false);
      if (!signedIn) {
        cloudElement('error').textContent = 'Prüfe dein Postfach und bestätige gegebenenfalls deine E-Mail-Adresse. Wenn du bereits ein Konto hast, melde dich direkt an.';
        cloudElement('error').hidden = false;
        cloudElement('login').textContent = 'Jetzt anmelden';
        return;
      }
    } else {
      cloudElement('password').value = '';
      await trackerCloud.login(email, password);
    }
    cloudElement('login-form').reset();
    await refreshCloudSpaces();
    const own = cloudSpaces.find(space => space.personal);
    if (own && !fileDirty && !pendingFileDraft) {
      await openCloudSpace(own.id);
      if (cloudLink && activeView === 'settings') {
        history.replaceState(null, '', '#heute');
        updateView();
      }
    }
  });
});
cloudElement('open').addEventListener('click', () => cloudAction(async () => {
  const fileId = cloudElement('list').value;
  await openCloudSpace(fileId);
  if (cloudLink?.fileId === fileId) taskScope.chooseOne(true);
}));
cloudElement('refresh').addEventListener('click', () => cloudAction(refreshCloudSpaces));
cloudElement('empty').addEventListener('click', () => cloudAction(() => createCloudSpace(true, false)));
cloudElement('import').addEventListener('click', () => cloudAction(() => createCloudSpace(true, true)));
cloudElement('new-project').addEventListener('submit', event => {
  event.preventDefault();
  cloudAction(() => createCloudSpace(false, false));
});
cloudElement('sync').addEventListener('click', () => syncCloudTracker(true));
cloudElement('disconnect').addEventListener('click', () => cloudAction(async () => {
  if (cloudLink && fileDirty && !window.confirm('Noch nicht übertragene Änderungen bleiben auf diesem Gerät. Trotzdem abmelden?')) return;
  if (cloudLink) await showBrowserAfterCloud();
  await trackerCloud.logout();
  cloudElement('login-form').reset();
  cloudSpaces = null;
  views.home.renderProjectMenu();
  cloudElement('list').replaceChildren();
  cloudElement('members').replaceChildren();
  cloudElement('person').value = '';
  cloudElement('sharing').open = false;
  cloudMessage = '';
}));
setInterval(() => { if (cloudLink && !document.hidden && Date.now() >= cloudNextSync) syncCloudTracker(); }, 500);
window.addEventListener('online', () => { cloudNextSync = 0; syncCloudTracker(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { cloudNextSync = 0; syncCloudTracker(); } });

views.editor.init();
loadTasks();


// Notebook. Documents are account-scoped and separate from the task JSON, including for shared tasks.
function createNotebook() {
  const $ = id => document.getElementById('nb-'+id);
  const el = (tag, text) => { const e=document.createElement(tag); if (text!=null) e.textContent=text; return e; };
  const editor=$('edit'), pad=$('pad'), sheet=$('page'), settings=$('settings'), related=$('related');
  const uuid=()=>crypto.randomUUID(), clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
  const icon = path=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
  const cross='M6 6l12 12M6 18L18 6', plus='M5 12h14M12 5v14';
  for(const [id,path] of Object.entries({cancel:cross,'close-related':cross,exit:'M20 12H4m7-7-7 7 7 7',prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',minus:'M5 12h14',plus,add:'M12 5H5v15h13V10m0-7v6m-3-3h6',full:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',config:'M4 7h3m4 0h9M4 17h9m4 0h3M7 5h4v4H7zM13 15h4v4h-4z'})) $(id).innerHTML=icon(path);
  const button=(container,id,label,path,action)=>{
    const b=el('button'); b.type='button'; b.id='nb-'+id; b.title=label; b.setAttribute('aria-label',label);
    if(path) b.innerHTML=icon(path); else b.textContent=label;
    b.onclick=action; $(container).append(b); return b;
  };
  const who=()=>cloudLink && cloudLink.accountId===trackerCloud.session?.accountId ? cloudLink.accountId : '';
  const scope=()=>who()?JSON.stringify([trackerCloud.config?.clientId,who()]):JSON.stringify(['local',viewApp.editorDraftScope()]);
  let projectUpdate = null;
  const visible=()=>projectUpdate || activeView==='notes'||related.open||editor.open||settings.open;
  let account='', owner='', notes=new Map(), current=null, pending=null, target=null, filter='', query='', fetched=false;
  let database, chain=Promise.resolve(), syncPending=false, syncTimer, busy=false, latest='', warning='', localFailure='';
  const describe=b=>b?.title?.trim()||'Ohne Titel';
  const emptyPage=(w=794,h=1123)=>({w,h,items:[]});
  const fresh=(name='')=>({version:1,title:name,folder:'',mode:'a4',paper:'grid',link:null,pages:[emptyPage()]});
  
  const report=(message,bad=false)=>{
    for (const id of ['status','state']) { $(id).textContent=message; $(id).classList.toggle('nb-error',bad); }
  };
  function status(){
    if(localFailure||warning) return report(localFailure||warning,true);
    const dirty=[...notes.values()].filter(r=>r.dirty).length;
    report(current?.body.deletedAt?'Papierkorb · Nur lesen':current?.foreign?'Geteilt · Nur lesen':!owner?'Auf diesem Gerät gespeichert':dirty?'Lokal gespeichert · '+dirty+' ausstehend':latest||'Notizen im Konto');
  }
  function disk(){
    if(!database) database=new Promise((resolve,reject)=>{
      const req=indexedDB.open('tasktracker-notebook-v1',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('docs',{keyPath:['scope','id']});
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
    return database;
  }
  async function local(ns,row,token){
    const db=await disk();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('docs',row?'readwrite':'readonly'), store=tx.objectStore('docs');
      let stale=false;
      const req=row?store.get([ns,row.id]):store.getAll(IDBKeyRange.bound([ns],[ns,[]]));
      if(row) req.onsuccess=()=>{
        if ((req.result?.token||'')!==token) { stale=true; return; }
        if(row.body.purged && !row.dirty && row.rev===0)store.delete([ns,row.id]);
        else store.put({...row,scope:ns});
      };
      tx.oncomplete=()=>resolve(row?!stale:req.result);
      tx.onabort=()=>reject(tx.error||Error('Speicher nicht verfügbar.'));
    });
  }
  function queue(job){
    const ns=account;
    chain=chain.then(async()=>{if(ns===account) await job(ns);}).catch(e=>{
      if(ns===account){ localFailure='Lokales Speichern fehlgeschlagen. Bitte als .ttnote sichern. '+e.message; status(); }
    });
    return chain;
  }
  function schedule(delay=1250){ clearTimeout(syncTimer); if(owner) syncTimer=setTimeout(sync,delay); }
  function save(r){
    if(!r||r.foreign||account!==scope()) return;
    r.changed=new Date().toISOString(); r.dirty=!!owner;
    const mark=r.mark=uuid(), share=r.share;
    notes.set(r.id,r); report('Speichern …');
    return queue(async ns=>{
      // A slow disk may still be committing the last stroke. Coalesce queued edits.
      if(r.mark!==mark)return;
      const token=uuid(), snapshot={...r,body:structuredClone(r.body),share,token,mark,dirty:!!owner};
      if(!await local(ns,snapshot,r.token||'')){
        if(ns!==account)return;
        notes.delete(r.id);
        Object.assign(r,{id:uuid(),share:'',rev:0,token:'',dirty:!!owner});
        r.body.title=describe(r.body)+' · Konfliktkopie';
        warning='Parallel bearbeitet. Dein Stand bleibt als private Kopie erhalten.';
        save(r); return;
      }
      r.token=token;
      if(ns!==account)return;
      localFailure=''; status(); if(!editor.open) renderList(); schedule();
    });
  }
  function fork(body){
    const r={id:uuid(),rev:0,token:'',share:'',body:structuredClone(body)};
    delete r.body.deletedAt; delete r.body.purged;
    r.body.archived=false; return r;
  }
  // Serialize metadata commits with local edits. Never replace a live editing surface.
  async function sync(){
    if(!owner||account!==scope()||!fetched) return;
    if(syncPending){schedule(2000);return;}
    const ns=account, actor=owner, map=notes;
    const valid=()=>ns===account&&ns===scope()&&notes===map;
    const call=(op,v)=>trackerCloud.notebook(actor,op,v);
    syncPending=true;
    try {
      await chain; if(!valid()||localFailure)return;
      if(!navigator.onLine)throw Error('Offline. Der lokale Stand bleibt erhalten.');
      warning='';
      let index=[];
      for(let offset=0;;offset+=200){
        const batch=await call('index',offset); if(!valid())return;
        index=index.concat(batch); if(batch.length<200)break;
      }
      const remote=new Map(index.map(row=>[row.id,row]));
      for(const row of index){
        if(!valid())return;
        const r=map.get(row.id);
        if(row.author!==actor){
          if(!r||r.foreign)map.set(row.id,{id:row.id,foreign:true,rev:row.rev,share:row.shared_with,changed:row.changed,
            body:{title:String(row.title||''),folder:String(row.folder||''),link:row.link,archived:row.archived==='true',pages:[]}});
          continue;
        }
        if(r?.dirty||r?.rev===row.rev&&r.share===(row.shared_with||''))continue;
        if(r&&tabs.has(r)&&editor.open){warning='Neuere Fassung verfügbar. Schließen und abgleichen.';continue;}
        if(current?.id===row.id && current.body.deletedAt && editor.open)closeEditor();
        const data=await call('read',row.id); if(!valid())return;
        validate(data.body);
        const next={id:data.id,body:data.body,changed:data.changed,rev:data.rev,share:data.shared_with||'',token:uuid(),dirty:false};
        await queue(async()=>{
          if(valid()&&!r?.dirty&&!(r&&tabs.has(r)&&editor.open)&&await local(ns,next,r?.token||'')) map.set(row.id,next);
        });
      }
      for(const r of [...map.values()]){
        if(!valid())return;
        if(r.foreign){
          if(!remote.has(r.id))map.delete(r.id);
          if(!remote.has(r.id)||[...tabs.keys()].some(t=>t.id===r.id&&t.rev!==remote.get(r.id)?.rev)){
            for(const t of tabs.keys())if(t.id===r.id){
              if(t===current){closeEditor();break;}
              tabs.delete(t);if(side===t)showSide(null);else showTabs();
            }
          }
          continue;
        }
        if(!r.dirty)continue;
        await chain;if(!valid()||localFailure)return;
        const out=structuredClone(r), server=remote.get(out.id);
        try{
          let rev;
          if(server && server.rev!==out.rev){
            const other=await call('read',out.id);
            if((other.shared_with||'')!==out.share||!trackerMerge.equal(other.body,out.body))throw Object.assign(Error(),{conflict:true});
            rev=other.rev;
          } else rev=await call('save',out);
          if(!valid())return;
          await queue(async()=>{
            if(!valid()||r.id!==out.id)return;
            const token=uuid(), clean=r.mark===out.mark;
            if(await local(ns,{...r,rev,token,dirty:!clean},r.token)){
              r.token=token;r.rev=rev;if(clean&&r.mark===out.mark)r.dirty=false;
            }else warning='Weiterer Tab aktiv. Bitte neu laden.';
          });
        }catch(e){
          if(!valid())return;
          if(!e.conflict){warning=describe(r.body)+' · '+e.message;continue;}
          const other=await call('read',out.id); if(!valid())return;
          validate(other.body);
          await queue(async()=>{
            if(!valid()||r.id!==out.id)return;
            const incoming={id:other.id,body:other.body,changed:other.changed,rev:other.rev,share:other.shared_with||'',token:uuid(),dirty:false};
            // A stale purge must never overwrite a newer revision or create a blank copy.
            if(r.body.purged || (r.body.deletedAt && incoming.body.purged)){
              if(await local(ns,incoming,r.token)){
                map.set(out.id,incoming);
                warning=incoming.body.purged?'':'Die Notiz wurde zwischenzeitlich geändert und deshalb nicht endgültig gelöscht.';
              }else warning='Weiterer Tab aktiv. Bitte neu laden.';
              return;
            }
            const copy={...fork(r.body),changed:r.changed,token:uuid(),dirty:true,mark:uuid()};
            copy.body.title=describe(copy.body)+' · Konfliktkopie';
            if(!await local(ns,copy,''))throw Error('Kopie konnte nicht angelegt werden.');
            if(await local(ns,incoming,r.token)){
              map.set(out.id,incoming);
              const edited=r.mark!==out.mark;
              const latestBody=r.body;
              Object.assign(r,copy); if(edited){r.body=latestBody;r.body.title=copy.body.title;}
              map.set(r.id,r); if(current===r) header();
              warning='Versionskonflikt. Deine Änderungen wurden als private Kopie gesichert.';
              save(r);
            }
          });
        }
      }
      latest='Synchronisiert · '+new Date().toLocaleTimeString('de',{hour:'2-digit',minute:'2-digit'});
    }catch(e){if(valid()) warning='Abgleich ausstehend. '+e.message;}
    finally {syncPending=false;if(valid()){status(); if(!editor.open)renderList();}}
  }
  function refresh(){
    $('new').disabled=$('new-text').disabled=$('import').disabled=!tasksLoaded;
    if(!tasksLoaded)return;
    if(account!==scope()){
      if(editor.open)editor.close(); if(settings.open)settings.close(); if(related.open)related.close();
      resetWorkspace();clip=null;
      account=scope();owner=who();notes=new Map();current=pending=target=null;fetched=false;
      filter=query=warning=latest=localFailure=$('search').value='';$('cards').replaceChildren();$('folders').replaceChildren();
      $('page').replaceChildren();$('preview').replaceChildren();$('content').value='';$('status').textContent='';
    }
    if(!visible()||fetched)return;
    fetched=true;
    const map=notes;
    queue(async ns=>{
      for(const row of await local(ns))if(notes===map&&!map.has(row.id))map.set(row.id,row);
      if(notes===map){renderList();status();schedule(50);}
    });
  }
  setInterval(()=>{if(visible()&&!document.hidden){refresh();if(!syncPending&&!busy)sync();}},30000);
  window.addEventListener('online',()=>schedule(200));
  window.addEventListener('focus',()=>{refresh();if(visible())schedule(300);});
  window.addEventListener('beforeunload',event=>{if(localFailure){event.preventDefault();event.returnValue='';}});
  $('refresh').onclick=()=>{if(!owner){fetched=false;refresh();}else sync();};
  function taskLink(id){
    const source=taskScope.source(id), t=source?.task||taskScope.find(id);
    return t?{space:source?.space.id||cloudLink?.fileId||'',task:source?.rawId||t.id,project:t.projectId||t.project||'',label:t.title}:null;
  }
  function sameLink(a,b){return !!a&&!!b&&a.space===b.space&&(a.task||b.task?a.task===b.task:a.project===b.project);}
  function forProject(key,name){
    if(!key){target=null;renderList();return;}
    openRelated({space:cloudLink?.fileId||'',project:key.replace(/^(id|name):/,''),label:name||'Projekt'},'');
  }
  function forTask(id,text){openRelated(taskLink(id),text);}
  function openRelated(link,text){
    refresh(); target=link; if(!target)return;
    $('related-title').textContent=target.label;
    $('description').hidden=!text;
    $('description').onclick=()=>start(markdownNote(target.label,text));
    related.append($('library')); related.showModal();
    filter=query=$('search').value=''; refresh();renderList();schedule(100);
  }
  $('close-related').onclick=()=>related.close();
  related.onclose=()=>{document.getElementById('notes-view').append($('library'));target=null;renderList();};
  $('search').oninput=e=>{query=e.target.value.toLocaleLowerCase('de');renderList();};
  function belongs(r, selection = target){
    const link=r.body.link;
    if(!selection)return true;
    if(r.body.pages.some(p=>p.taskLinks?.some(l=>sameLink(l,selection))))return true;
    if(!link)return false;
    const shared=(cloudSpaces||[]).find(s=>s.id===r.share);
    // A project owner's original and the member's scoped space use different space IDs.
    const mirror=shared?.shared_key&&shared.shared_key===selection.project&&selection.project===link.project&&
      (selection.space===r.share||link.space===r.share&&shared.owner_id===owner);
    return (selection.space===link.space||mirror)&&(selection.task?selection.task===link.task:selection.project===link.project);
  }
  // A purge replaces all note contents with an empty version marker in the cloud.
  // This lets offline devices distinguish a deletion from an incomplete listing.
  const trashIcon = icon('M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7');
  const restoreIcon = icon('M3 5v6h6M3 11a9 9 0 1 1 2 7');
  function trashButton(action,label,r,symbolOnly=false){
    const button=el('button');
    button.type='button';
    button.className=symbolOnly?'nb-trash':action==='purge'?'nb-danger':'nb-restore';
    button.title=label;
    button.setAttribute('aria-label',label+' · '+describe(r.body));
    button.innerHTML=action==='restore'?restoreIcon:trashIcon;
    if(!symbolOnly)button.append(el('span',label));
    button.onclick=()=>changeNoteTrash(r,action);
    return button;
  }
  $('open-trash').onclick=()=>{
    filter='trash';
    query=$('search').value='';
    location.hash='#notizen';
    renderList();
  };
  $('delete').innerHTML=trashIcon+'<span>Löschen</span>';
  $('delete').onclick=()=>changeNoteTrash(current,'trash');

  function changeNoteTrash(r,action){
    if(!r||r.foreign||r.body.purged||scope()!==account||notes.get(r.id)!==r)return;
    const remove=action==='trash', purge=action==='purge';
    if(remove===!!r.body.deletedAt)return;
    const title='„'+describe(r.body)+'“';
    if(remove&&!confirm(title+' in den Papierkorb verschieben?'+
      (r.share?' Die Freigabe endet beim nächsten erfolgreichen Abgleich.':'')+
      (settings.open?' Noch nicht übernommene Einstellungen werden verworfen.':'')))return;
    if(purge&&!confirm(title+' endgültig löschen? Alle Texte, Striche, Bilder und PDF-Seiten dieser Notiz gehen verloren. Das lässt sich nicht rückgängig machen.'))return;
    if(current===r)finishType();
    const ns=account, expected=r.mark, id=r.id;
    queue(async()=>{
      if(ns!==scope()||notes.get(id)!==r||r.mark!==expected||r.id!==id){
        report('Die Notiz hat sich geändert. Bitte erneut prüfen.',true);
        return;
      }
      const changed=new Date().toISOString();
      const body=purge?{...fresh(),archived:true,purged:true}:structuredClone(r.body);
      if(remove){body.deletedAt=changed;body.archived=true;}
      else if(!purge){delete body.deletedAt;body.archived=false;}
      const next={...r,body,share:'',changed,mark:uuid(),token:uuid(),dirty:!!owner};
      if(!await local(ns,next,r.token||'')){
        if(ns===account)report('Die Notiz wurde in einem anderen Tab geändert. Bitte neu laden.',true);
        return;
      }
      if(ns!==account)return;
      Object.assign(r,next);
      if(purge&&!owner)notes.delete(id);
      localFailure='';
      if(current===r){
        settings.close();
        closeEditor();
      }
      renderList();status();schedule(80);
    });
  }

  function noteMenu(r,card) {
    const d=r.body;
    const valid=()=>scope()===account && notes.get(r.id)===r&&!r.body.purged;
    const show=async fn=>{if(!valid())throw Error('Bitte Notizliste aktualisieren.');
      if(r.foreign){
        const data=await trackerCloud.notebook(owner,'read',r.id);validate(data.body);
        if(!valid())return;openEditor({...r,body:data.body});
      }else openEditor(r);
      fn?.();
    };
    const field=key=>()=>show(()=>{configure(current);$(key).focus();});
    const exportAs=code=>()=>show(()=>{$('export').value=code;$('export').dispatchEvent(new Event('change'));});
    const formats=[...$('export').options].filter(o=>o.value&&(r.foreign|| (isDocument(d)?!['svg','excalidraw'].includes(o.value):o.value!=='txt')));
    const exports=r.foreign?()=>show(()=>$('export').focus()):formats.map(o=>[o.text,exportAs(o.value),'note']);
    const copy=[r.foreign?'Eigene Kopie':'Duplizieren',()=>show(()=>$('copy').click()),'copy'];
    if(d.deletedAt)return [describe(d),[
      ['Ansehen',()=>card.click(),'note'],['Privat wiederherstellen',()=>changeNoteTrash(r,'restore'),'back'],
      ['Endgültig löschen …',()=>changeNoteTrash(r,'purge'),'trash']]];
    return [describe(d),[
      !r.foreign&&['Umbenennen …',field('title'),'edit'],
      !r.foreign&&['Ordner oder Verknüpfung',[
        ['In Ordner verschieben …',field('folder'),'folder'],['Verknüpfung ändern …',field('link'),'list']
      ],'folder'],
      copy,['Exportieren',exports,'note'],
      !r.foreign&&owner&&!d.archived&&['Freigabe verwalten …',field('share'),'share'],
      !r.foreign&&[d.archived?'Aus Archiv holen':'Archivieren',async()=>{
        if(!valid())throw Error('Notiz inzwischen geändert.');
        if(r.share&&!confirm('Beim Archivieren endet die Freigabe mit dem nächsten Abgleich. Fortfahren?'))return;
        d.archived=!d.archived;if(d.archived)r.share='';await save(r);renderList();
      },'folder'],
      !r.foreign&&['In den Papierkorb …',()=>changeNoteTrash(r,'trash'),'trash']
    ],r.foreign?'Für dich freigegeben · Nur Lesen':r.share?'Geteilt':owner?'Privat':'Lokal'];
  }
  function folderMenu(key,name) {
    const inFolder=action=>()=>{filter=key;query=$('search').value='';renderList();action();};
    return [name,[
      ['Neues Blatt',inFolder(()=>start()),'edit'],
      ['Neues Textdokument',inFolder(()=>start(newText())),'note'],
      ['Importieren …',inFolder(()=>$('file').click()),'add']
    ]];
  }
  function create(text){
    refresh();if(!tasksLoaded)return;
    target=null;filter=query=$('search').value='';start(text?newText():fresh());
  }

  function renderList(){
    projectUpdate?.();
    const list=[...notes.values()].filter(r=>!r.body.purged&&belongs(r)).sort((a,b)=>String(b.changed).localeCompare(String(a.changed)));
    const folders=$('folders'), cards=$('cards'); folders.replaceChildren();cards.replaceChildren();
    const active=r=>!r.body.archived&&!r.body.deletedAt;
    const groups=[['','Alle Notizen',active],['shared','Geteilt',r=>active(r)&&!!r.share]];
    for(const name of [...new Set(list.filter(active).map(r=>r.body.folder).filter(Boolean))].sort())
      groups.push(['o'+name,name,r=>active(r)&&r.body.folder===name]);
    groups.push(['archive','Archiv',r=>!!r.body.archived&&!r.body.deletedAt],
      ['trash','Papierkorb',r=>!!r.body.deletedAt&&!r.foreign]);
    $('trash-hint').hidden=filter!=='trash';
    if(!groups.some(g=>g[0]===filter))filter='';
    for(const [key,name,test] of groups){
      const b=el('button',name);b.append(el('small',list.filter(test).length));b.setAttribute('aria-pressed',String(filter===key));
      if(key.startsWith('o')||key==='')cx.bind(b,()=>folderMenu(key,name));
      b.onclick=()=>{
        if(key==='trash'||filter==='trash')query=$('search').value='';
        filter=key;renderList();
      };folders.append(b);
      if(filter!==key)continue;
      for(const r of list.filter(test)){
        const d=r.body, snippet=d.pages.flatMap(p=>p.items.filter(i=>i.kind==='text').map(i=>i.text)).join(' ');
        if(query&&![d.title,d.folder,d.link?.label,snippet].join(' ').toLocaleLowerCase('de').includes(query)&&
          !d.pages.some(p=>p.pdfText?.map(t=>t[0]).join(' ').toLocaleLowerCase('de').includes(query)))continue;
        const tile=el('article');tile.className='nb-card';
        const card=el('button');card.type='button';card.className='nb-open';
        const info=[isDocument(d)?'Textdokument':'',r.foreign?'Für dich freigegeben':r.share?'Geteilt':owner?'Privat':'Lokal',d.folder,d.link?.label].filter(Boolean).join(' · ');
        card.append(el('strong',describe(d)),el('span',snippet.slice(0,140)||info),el('small',(snippet?info+' · ':'')+new Date(r.changed).toLocaleDateString('de')+(r.dirty?' · ausstehend':'')));
        card.onclick=()=>attempt(async()=>{
          if(notes.get(r.id)!==r||r.body.purged)return;
          if(!r.foreign)return openEditor(d.deletedAt?{...r,foreign:true}:r,linkedPage(d));
          const data=await trackerCloud.notebook(owner,'read',r.id); validate(data.body);
          if(scope()===account&&notes.get(r.id)===r) openEditor({...r,body:data.body},linkedPage(data.body));
        });
        const linked=linkedPage(d);
        if(linked!==undefined&&!isDocument(d))card.append(el('small','Zur Seite '+(linked+1)));
        tile.append(card);
        if(linked!==undefined&&!r.foreign&&!d.deletedAt){
          const pages=d.pages.flatMap((p,i)=>p.taskLinks?.some(l=>sameLink(l,target))?[i]:[]);
          if(pages.length>1){
            const row=el('div');row.className='nb-row';tile.append(row);
            for(const i of pages)action(row,'S. '+(i+1),()=>{
              if(notes.get(r.id)===r&&!r.body.deletedAt)openEditor(r,i);
            });
          }
        }
        cx.bind(tile,()=>noteMenu(r,card));cx.more(tile,describe(d));
        if(!r.foreign && d.deletedAt){
          const actions=el('div');actions.className='nb-row nb-trash-actions';
          actions.append(trashButton('restore','Wiederherstellen',r),trashButton('purge','Endgültig löschen',r));
          tile.append(actions);
        }else if(!r.foreign)tile.append(trashButton('trash','Löschen',r,true));
        cards.append(tile);
      }
    }
    if(!cards.childElementCount){
      const empty=el('div');empty.className='nb-empty';
      if(filter==='trash'&&!query)empty.append(el('h2','Der Papierkorb ist leer.'));
      else empty.append(el('h2',filter||query?'Keine passenden Notizen':target?'Noch keine Notiz zu dieser Aufgabe':'Deine erste Notiz'),
        el('p',filter||query?'Andere Suche oder anderen Ordner wählen.':'Erstelle ein Textdokument oder ein Blatt zum Zeichnen. Du kannst auch Text, Markdown, PDF und TaskTracker-Notizen importieren.'));
      cards.append(empty);
    }
    $('refresh').hidden=!owner;
  }
  async function attempt(action){
    if(busy)return; busy=true;
    try{await action();}catch(e){report(e.message||'Die Datei konnte nicht gelesen werden.',true);}
    finally{busy=false;}
  }
  function start(body=fresh(),preserveFormat=false,link=target){
    body.link=link?{...link}:null; body.folder=filter.startsWith('o')?filter.slice(1):body.folder;
    pending=fork(body); configure(pending,preserveFormat);
  }
  function configure(r,preserveFormat=false){
    const d=r.body, adding=!!pending;
    $('submit').textContent=adding?'Erstellen':'Übernehmen';
    $('title').value=d.title;$('folder').value=d.folder;
    $('mode').value=isDocument(d)?'text':d.mode;
    $('mode-label').hidden=!adding||preserveFormat||d.pages.some(p=>p.background);
    updateFormat();
    $('paper').value=d.paper;
    $('names').replaceChildren(...[...new Set([...notes.values()].filter(n=>!n.body.deletedAt).map(n=>n.body.folder).filter(Boolean))].map(s=>new Option(s,s)));
    $('delete').hidden=adding||!!r.foreign;
    $('archive').hidden=adding;$('archive').textContent=d.archived?'Wiederherstellen':'Archivieren';
    const links=$('link');links.replaceChildren(new Option('Ohne Verknüpfung',''));
    function add(label,link){
      const o=new Option(label,JSON.stringify(link)); links.add(o); if(sameLink(d.link,link))o.selected=true;
    }
    const projects=new Map();
    for(const g of trackerGroups())for(const p of g.projects)projects.set(JSON.stringify([g.id,p.id]),{space:g.id,project:p.id,label:p.name});
    for(const t of viewApp.tasks)if(!t.deletedAt&&t.project&&!t.projectId)projects.set(t.project,{space:'',project:t.project,label:t.project});
    for(const p of projects.values())add('Projekt · '+p.label,p);
    for(const t of viewApp.tasks)if(!t.deletedAt){const link=taskLink(t.id);if(link)add('Aufgabe · '+link.label,link);}
    if(d.link&&!links.value)add('Bisher · '+d.link.label,d.link);
    $('share').replaceChildren(new Option(owner?'Privat':'Nur auf diesem Gerät',''));
    for(const space of cloudSpaces||[])if(!space.personal&&owner)$('share').add(new Option('Teilen · '+space.title+' · '+space.id.slice(0,6),space.id));
    if(r.share&&![...$('share').options].some(o=>o.value===r.share))$('share').add(new Option('Bisherige Freigabe prüfen',r.share));
    $('share').value=r.share;
    $('share').onchange=()=>{$('explain').textContent=$('share').value?'Alle Mitglieder dieses Bereichs können die ganze Notiz einschließlich Ordnername, Verknüpfung und PDF-Seiten lesen und kopieren. Bereits gespeicherte Kopien bleiben bestehen.':'Eine Verknüpfung gibt die Notiz nicht frei. Ordner entstehen durch Eingabe eines Namens.';};
    $('share').onchange();settings.showModal();$('title').focus();
  }
  $('new').onclick=()=>start();
  $('new-text').onclick=()=>start(newText());
  $('config').onclick=$('name').onclick=()=>configure(current);
  $('cancel').onclick=()=>settings.close();
  settings.onclose=()=>{pending=null;pendingSide=null;};
  $('archive').onclick=()=>{
    if(!current||current.foreign)return;
    current.body.archived=!current.body.archived; if(current.body.archived)current.share='';
    save(current);settings.close();closeEditor();
  };
  $('form').onsubmit=e=>{
    e.preventDefault();const r=pending||current; if(!r||r.foreign||scope()!==account)return;
    if($('share').value&&r.share!==$('share').value&&!confirm('Gesamte Notiz für „'+$('share').selectedOptions[0].text+'“ freigeben?'))return;
    const adding=!!pending;
    const text = $('mode').value === 'text';
    if (text) {
      if (!r.body.pages[0].items.length) r.body.pages[0].items.push(textBox(''));
      r.body.documentType = 'text';
    } else if (r.body.documentType === 'text') delete r.body.documentType;
    Object.assign(r.body,{title:$('title').value.trim(),paper:text?'plain':$('paper').value,folder:$('folder').value.trim(),mode:text?'roll':$('mode').value,link:JSON.parse($('link').value||'null')});
    r.share=$('share').value;
    if(adding&&r.body.mode!=='a4'&&r.body.pages.length>1)joinPages(r.body);
    if(adding)for(const p of r.body.pages)p.pageKey??=uuid();
    pending=null;settings.close();save(r);
    if(adding){
      if(filter==='trash'){filter='';query=$('search').value='';}
      openEditor(r);
    }else{header();if(!text)draw();}
  };

  // Safe Markdown layout: only text, numeric coordinates and whitelisted image types reach SVG.
  const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const measure=el('canvas').getContext('2d');
  const metrics=(s,size,bold=false,italic=false,family='Arial')=>{
    measure.font=(italic?'italic ':'')+(bold?'bold ':'')+size+'px '+family;
    return measure.measureText(s).width;
  };
  const group=(x,y,s)=>'<g transform="translate('+x+' '+y+')">'+s+'</g>';
  function formula(s,size){
    const symbols={alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',theta:'θ',lambda:'λ',pi:'π',mu:'μ',rho:'ρ',phi:'φ',omega:'ω',sigma:'σ',Delta:'Δ',Omega:'Ω',Phi:'Φ',infty:'∞',int:'∫',sum:'∑',prod:'∏',cdot:'·',times:'×',pm:'±',le:'≤',ge:'≥',neq:'≠',to:'→',partial:'∂',nabla:'∇',approx:'≈',left:'',right:'',vec:'→',quad:'  ',lim:'lim'};
    const tokens=s.match(/\\[a-zA-Z]+|./gu)||[];let at=0;
    function atom(z,depth){
      const t=tokens[at++]||'';
      if(depth<20&&t==='{')return seq(z,depth+1);
      const arg=(k=1)=>atom(Math.max(z*k,9),depth+1);
      if(depth<20&&(t==='\\frac'||t==='\\dfrac')){
        const a=arg(.86),b=arg(.86),w=Math.max(a.w,b.w)+8;
        return {w,up:a.up+a.down+5+z*.25,down:b.up+b.down+5-z*.25,
          svg:group((w-a.w)/2,-z*.25-3-a.down,a.svg)+group((w-b.w)/2,b.up+3-z*.25,b.svg)+'<path stroke="currentColor" d="M1 '+(-z*.25)+'h'+(w-2)+'"/>'};
      }
      if(depth<20&&t==='\\sqrt'){
        const a=arg(),h=a.up+2,w=z*.75;
        return {w:w+a.w+3,up:h+3,down:a.down,svg:'<path fill="none" stroke="currentColor" stroke-width="1.4" d="M0 -3l3 -2L'+w*.55+' '+a.down*.5+'L'+w+' '+(-h)+'h'+(a.w+3)+'"/>'+group(w+1,0,a.svg)};
      }
      const c=t.startsWith('\\')&&Object.hasOwn(symbols,t.slice(1))?symbols[t.slice(1)]:t;
      const fontSize=/^[∫∑∏]$/.test(c)?1.4*z:z;
      return {w:metrics(c,fontSize,false,false,'serif')+.8,up:fontSize*.8,down:fontSize*.23,svg:'<text font-family="serif" font-size="'+fontSize+'">'+xml(c)+'</text>'};
    }
    function seq(z,depth){
      const out={w:0,up:0,down:0,svg:''};
      while(at<tokens.length){
        if(tokens[at]==='}'){at++;if(depth)break;continue;}
        const a=atom(z,depth);
        let x=out.w, sup,sub;
        while(depth<20&&['^','_'].includes(tokens[at])){
          const up=tokens[at++]==='^', part=atom(Math.max(9,z*.7),depth+1);
          if(up)sup=part;else sub=part;
        }
        const limits=/[∑∏]|>lim</.test(a.svg);
        const sw=Math.max(sup?.w||0,sub?.w||0),w=limits?Math.max(sw,a.w):sw+a.w;
        out.svg+=group(x+(limits?(w-a.w)/2:0),0,a.svg);
        out.up=Math.max(out.up,a.up);out.down=Math.max(out.down,a.down);
        for(const p of [sup,sub])if(p){
          const y=p===sup?-(limits?a.up+p.down+2:z*.55):limits?a.down+p.up+2:z*.33;
          out.svg+=group(x+(limits?(w-p.w)/2:a.w),y,p.svg);out.up=Math.max(out.up,p.up-y);out.down=Math.max(out.down,p.down+y);
        }
        out.w+=w;
      }
      return out;
    }
    return seq(size,0);
  }
  function textLayout(item){
    let y=0,svg='',max=0;
    const blocks=[], rows=item.text.replace(/\r/g,'').replace(/\$\$([\s\S]*?)\$\$/g,(_,s)=>'$'+s.trim().replace(/\s*\n\s*/g,' ')+'$').split('\n');
    for(let line of rows){
      const align=line.match(/^<p align="(center|right|left)">(.*)<\/p>$/);
      if(align)line=align[2];
      let under=false,strike=false,mark=false,ink='';const fontStack=[];
      const title=line.match(/^(#{1,4})\s+/);let size=title?[0,32,27,23,20][title[1].length]:18;
      if(title)line=line.slice(title[0].length);
      line=line.replace(/^[-*+] /,'• ');
      const table=/^\s*\|.*\|\s*$/.test(line);
      if(table&&/^[\s|:-]+$/.test(line)&&line.includes('-'))continue;
      let x=0,up=size*.9,down=size*.3,run='',bold=!!title,italic=false;
      const flush=()=>{
        blocks.push({y,h:up+down+6,svg:group(align?(item.width-x)*(align[1]==='center'?.5:1):0,up+2,run)});
        max=Math.max(max,x);y+=up+down+6;x=0;up=size*.9;down=size*.3;run='';
      };
      if(table){
        const cells=line.trim().slice(1,-1).split('|'),w=item.width/cells.length;
        for(const cell of cells){
          const s=cell.trim(),len=metrics(s,16);
          run+='<rect x="'+x+'" y="-18" width="'+w+'" height="28" fill="none" stroke="#9eacbf"/><text x="'+(x+6)+'" font-size="16" '+(len>w-12?'textLength="'+Math.max(1,w-12)+'" lengthAdjust="spacingAndGlyphs"':'')+'>'+xml(s)+'</text>';x+=w;
        }
      } else for(const token of line.split(formats).flatMap(t=>t.match(/^\$[^$]+\$$|^<[^>]+>$/)?[t]:t.match(/\s+|\S+/gu)||[])){
        if(token==='**'){bold=!bold;continue;} if(token==='*'){italic=!italic;continue;}
        if(token==='~~'){strike=!strike;continue;}
        if(token==='<u>'||token==='</u>'){under=token==='<u>';continue;}
        if(token==='<mark>'||token==='</mark>'){mark=token==='<mark>';continue;}
        if(/^<font (?:size="[2-5]"|color="#[a-f0-9]{6}")>$/i.test(token)){
          fontStack.push([ink,size]);
          if(token.startsWith('<font size'))size=[0,0,13,16,19,24][token[12]];else ink=token.slice(13,20);
          continue;
        }
        if(token==='</font>'&&fontStack.length){[ink,size]=fontStack.pop();continue;}
        const math=token.length>1&&token.startsWith('$')?formula(token.slice(1,-1),size+2):null;
        let width=math?.w??metrics(token,size,bold,italic);
        if(x>0&&x+width>item.width)flush();
        if(!x&&!token.trim())continue;
        if(math){
          const scale=Math.min(1,item.width/(width||1));
          run+=group(x,0,'<g transform="scale('+scale+')">'+math.svg+'</g>');
          up=Math.max(up,math.up*scale);down=Math.max(down,math.down*scale);x+=width*scale;
        }else{
          const attrs=(ink?' fill="'+ink+'"':'')+(under||strike?' text-decoration="'+[under?'underline':'',strike?'line-through':''].join(' ').trim()+'"':'')+(bold?' font-weight="bold"':'')+(italic?' font-style="italic"':'');
          for(const piece of width>item.width?[...token]:[token]){
            width=metrics(piece,size,bold,italic);if(x+width>item.width&&x)flush();
            up=Math.max(up,size*.9);down=Math.max(down,size*.3);
            if(mark)run+='<rect x="'+x+'" y="'+(-size*.88)+'" width="'+width+'" height="'+size*1.14+'" fill="#ffed95"/>';
            run+='<text x="'+x+'" font-size="'+size+'"'+attrs+'>'+xml(piece)+'</text>';x+=width;
          }
        }
      }
      flush();if(title)y+=4;
    }
    for(const block of blocks)svg+=group(0,block.y,block.svg);
    return {svg:'<g font-family="Arial,sans-serif" color="'+item.color+'" fill="'+item.color+'">'+svg+'</g>',h:y,w:Math.max(30,max),blocks};
  }
  const textBox=(text,x=44,y=44,width=706)=>({kind:'text',x,y,text,width,color:'#202737'});
  function markdownNote(name,text){
    const d=fresh(name);d.mode='roll';d.paper='plain';d.documentType='text';
    const box=textBox(text);d.pages[0].items.push(box);d.pages[0].h=Math.max(1123,100+textLayout(box).h);return d;
  }
  // A text document is one continuous source string. Keep its v1 representation
  // readable by older clients. Never hide mixed content added by another editor.
  function isDocument(d) {
    return d?.documentType === 'text' && d.mode === 'roll' && d.pages.length === 1 &&
      !d.pages[0].background && d.pages[0].items.length === 1 && d.pages[0].items[0].kind === 'text';
  }
  function updateFormat() {
    const text = $('mode').value === 'text';
    $('paper-label').hidden = text;
    $('heading').textContent = text ? (pending ? 'Neues Textdokument' : 'Dokumenteinstellungen')
      : (pending ? 'Neue Notiz' : 'Notizeinstellungen');
  }
  $('mode').onchange = updateFormat;
  function showCounts() {
    const text = liveMode?rich.innerText:$('content').value;
    const words = text.match(/\S+/gu)?.length || 0;
    const length = Array.from(text).length;
    $('words').textContent = words.toLocaleString('de') + (words === 1 ? ' Wort' : ' Wörter') +
      ' · ' + length.toLocaleString('de') + ' Zeichen';
  }
  function previewDocument() {
    if (!current || !isDocument(doc()) || $('preview').hidden) return;
    const preview = $('preview'), style = getComputedStyle(preview);
    const width = Math.max(100, Math.floor(preview.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)));
    const source = $('content').value;
    if (!source.trim()) { preview.textContent = 'Noch kein Text.'; return; }
    const result = textLayout({text:source, width, color:'currentColor'});
    preview.innerHTML = svgRoot([0,0,width,result.h+6],result.svg);
  }
  function reading(show) {
    const input = $('content'), toggle = $('preview-toggle');
    rich.hidden=toolbar.hidden=show||!liveMode;
    modeButton.hidden=show||!!current.foreign;
    input.hidden = show||liveMode;
    $('markup').hidden = show || liveMode || !!current.foreign;
    $('preview').hidden = !show;
    toggle.textContent = show ? (current.foreign ? 'Quelltext' : 'Schreiben') : 'Vorschau';
    toggle.setAttribute('aria-pressed',String(show));
    if (show) {
      previewDocument();
      $('preview').scrollTop = 0;
    } else {
      $('preview').replaceChildren();
      (liveMode?rich:input).focus({preventScroll:true});
    }
  }
  $('preview-toggle').onclick = () => reading($('preview').hidden);
  let previewWidth = 0;
  new ResizeObserver(([entry]) => {
    if (previewWidth === entry.contentRect.width) return;
    previewWidth = entry.contentRect.width;
    if (previewWidth) previewDocument();
  }).observe($('preview'));
  function documentView(on) {
    editor.classList.toggle('nb-document',on);
    editor.setAttribute('aria-label',on ? 'Textdokument' : 'Notiz bearbeiten');
    $('pad').hidden = editor.querySelector('.nb-bottom').hidden = on;
    $('text-footer').hidden = !on;
    $('type').hidden = !on;
    $('done').hidden = on;
    $('markup').hidden = false;
    $('content').readOnly = on && !!current.foreign;
    $('content').hidden = false;
    $('content').placeholder = on ? 'Hier schreiben …' : 'Schreiben oder Markdown einfügen …';
    $('preview').hidden = true;
    $('preview').replaceChildren();
    for (const opt of $('export').options) {
      opt.hidden = opt.disabled = on ? ['svg','excalidraw'].includes(opt.value) : opt.value === 'txt';
    }
    liveMode=false;rich.hidden=toolbar.hidden=true;rich.replaceChildren();caret=null;
    if (!on) return;
    $('content').value = pg().items[0].text;
    $('content').setSelectionRange(0,0);
    $('content').scrollTop = 0;
    showCounts();
    setLive(doc().liveEdit,false);showCounts();
    reading(!!current.foreign);
  }
  // Paginate the already laid-out rows. This preserves inline styles and keeps
  // the source independent of the current window size and PDF page breaks.
  function textPages(d) {
    const source = d.pages[0].items[0].text;
    const blocks = textLayout(textBox(source)).blocks;
    const pages = [];
    let lineTop = 0, bottom = 0, lines = [];
    function appendPage() {
      const item = textBox('');
      const svg = '<g font-family="Arial,sans-serif" color="#202737" fill="#202737">' + lines.join('') + '</g>';
      layouts.set(item,{text:item.text,width:item.width,color:item.color,value:{svg,w:item.width,h:bottom}});
      pages.push({...emptyPage(),items:[item]});
      lines = [];
    }
    for (const block of blocks) {
      if (lines.length && block.y + block.h - lineTop > 1035) {
        appendPage();
        lineTop = block.y;
      }
      lines.push(group(0,block.y-lineTop,block.svg));
      bottom = block.y + block.h - lineTop;
    }
    if (lines.length) appendPage();
    return {...d,mode:'a4',paper:'plain',pages};
  }
  function joinPages(d){
    const out=emptyPage();let y=0;
    for(const p of d.pages){ for(const i of p.items){i.y+=y;out.items.push(i);}y+=p.h; }
    out.h=y;d.pages=[out];
  }
  function validate(d){
    const check=c=>{if(!c)throw Error('Unbekannte oder beschädigte Notiz. Die Originaldatei bleibt unverändert.');};
    const num=x=>Number.isFinite(x)&&Math.abs(x)<=10000000;
    const color=s=>typeof s==='string'&&/^#[a-f0-9]{6}$/i.test(s);
    const image=s=>typeof s==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(s);
    check(d&&d.version===1&&typeof d.title==='string'&&typeof d.folder==='string'&&['a4','board','roll'].includes(d.mode)&&['plain','grid','dots','lines'].includes(d.paper));
    check(Array.isArray(d.pages)&&d.pages.length>0&&d.pages.length<=500);
    check(!d.link||typeof d.link.label==='string'&&typeof d.link.space==='string');
    const keys=new Set();
    for(const [idx,p] of d.pages.entries()){
      check(p.pageKey===undefined||typeof p.pageKey==='string'&&p.pageKey.length>0);
      const key=pageKey(p,idx);check(!keys.has(key));keys.add(key);
      check(p.taskLinks===undefined||Array.isArray(p.taskLinks)&&p.taskLinks.every(l=>typeof l?.space==='string'&&typeof l.task==='string'));
      check(p.refs===undefined||Array.isArray(p.refs)&&p.refs.every(l=>typeof l?.id==='string'&&typeof l.page==='string'));
      check(p.pdfText===undefined||Array.isArray(p.pdfText)&&p.pdfText.every(t=>Array.isArray(t)&&t.length===6&&typeof t[0]==='string'&&t.slice(1).every(num)&&t[3]>0&&t[4]>0));
      check(num(p.w)&&num(p.h)&&p.w>0&&p.h>0&&Array.isArray(p.items)&&(!p.background||image(p.background)));
      for(const i of p.items){
        check(num(i.x)&&num(i.y)&&num(i.width)&&i.width>0);
        if(i.kind==='text')check(typeof i.text==='string'&&color(i.color));
        else if(i.kind==='image')check(image(i.src)&&num(i.height)&&i.height>0);
        else check(i.kind==='ink'&&color(i.color)&&i.width<=100&&Array.isArray(i.points)&&i.points.length&&i.points.every(a=>Array.isArray(a)&&a.length===3&&a.every(num)&&a[2]>=0&&a[2]<=1));
      }
    }
  }
  const layouts=new WeakMap();
  function layout(i){
    const prev=layouts.get(i);
    if(prev&&prev.text===i.text&&prev.width===i.width&&prev.color===i.color)return prev.value;
    const value=textLayout(i);layouts.set(i,{text:i.text,width:i.width,color:i.color,value});return value;
  }
  function bounds(i){
    if(i.kind==='ink'){
      let x=Infinity,y=Infinity,x2=-Infinity,y2=-Infinity;
      for(const p of i.points){x=Math.min(x,p[0]);y=Math.min(y,p[1]);x2=Math.max(x2,p[0]);y2=Math.max(y2,p[1]);}
      const r=i.width*.6;return [i.x+x-r,i.y+y-r,x2-x+2*r,y2-y+2*r];
    }
    return [i.x,i.y,i.kind==='text'?layout(i).w:i.width,i.kind==='text'?layout(i).h:i.height];
  }
  function union(items){
    let x=Infinity,y=Infinity,x2=-Infinity,y2=-Infinity;
    for(const i of items){const [a,b,w,h]=bounds(i);x=Math.min(x,a);y=Math.min(y,b);x2=Math.max(x2,a+w);y2=Math.max(y2,b+h);}
    return [x,y,x2-x,y2-y];
  }
  function inkPath(i){
    const pts=i.points;
    if(pts.length===1)return '<circle cx="'+pts[0][0]+'" cy="'+pts[0][1]+'" r="'+i.width/2+'" fill="'+i.color+'"/>';
    const paths=new Map();
    for(let k=1;k<pts.length;k++){
      const p=pts[k-1],q=pts[k],w=i.marker?i.width:Math.round(i.width*(.45+.55*(p[2]+q[2]))*4)/4;
      paths.set(w,(paths.get(w)||'')+'M'+p[0]+' '+p[1]+'L'+q[0]+' '+q[1]);
    }
    return '<g stroke="'+i.color+'" stroke-linecap="round" fill="none">'+[...paths].map(([w,d])=>'<path stroke-width="'+w+'" d="'+d+'"/>').join('')+'</g>';
  }
  function bitmap(src,x,y,w,h){return '<image x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" preserveAspectRatio="none" href="'+src+'"/>';}
  function shape(i){
    return group(i.x,i.y,i.kind==='text'?layout(i).svg:i.kind==='image'?bitmap(i.src,0,0,i.width,i.height):
      '<g opacity="'+(i.marker?.34:1)+'">'+inkPath(i)+'</g>');
  }
  function paper(p,paperType,idx,area){
    const [x,y,w,h]=area, id='pattern'+idx;
    const rect=' x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"';
    let svg='<rect'+rect+' fill="white"/>';
    if(p.background)return svg+bitmap(p.background,0,0,p.w,p.h);
    if(paperType==='plain')return svg;
    const pattern=paperType==='dots'?'<circle cx="2" cy="2" r="1.1" fill="#b4c5dc"/>':'<path stroke="#d7e2ef" stroke-width="1.3" fill="none" d="M0 0H20'+(paperType==='grid'?'M0 0V20':'')+'"/>';
    return svg+'<defs><pattern id="'+id+'" width="20" height="'+(paperType==='lines'?28:20)+'" patternUnits="userSpaceOnUse">'+pattern+'</pattern></defs><rect'+rect+' fill="url(#'+id+')"/>';
  }
  function areaOf(d,p){
    if(d.mode!=='board'||!p.items.length)return [0,0,p.w,p.h];
    const [x,y,w,h]=union(p.items);return [Math.floor(x)-36,Math.floor(y)-36,Math.ceil(w)+74,Math.ceil(h)+74];
  }
  const svgRoot=(area,inner)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+area[2]+'" height="'+area[3]+'" viewBox="'+area.join(' ')+'">'+inner+'</svg>';

  let page=0, zoom=1, dx=0,dy=0, tool='pen', selection=[], writing=null, gesture=null, touches=new Map(),undo=[],redo=[];
  const doc=()=>current.body, pg=()=>doc().pages[page];
  function header(){
    $('name').textContent=describe(doc());$('name').disabled=current.foreign;
    $('pdf').hidden=doc().mode!=='a4';$('config').hidden=!!current.foreign;$('tools').hidden=!!current.foreign||isDocument(doc());
    $('copy').textContent=current.foreign?'Eigene Kopie':'Kopie';
    $('add').hidden=!!current.foreign||doc().mode!=='a4';
    pageActions.hidden=$('add').hidden;objectActions.disabled=clip?.account!==account;
    $('pages').replaceChildren(...doc().pages.map((p,i)=>new Option((i+1)+' / '+doc().pages.length,String(i))));
    $('overview').hidden=doc().mode!=='a4';
    pdfButton.hidden=!doc().pages.some(p=>p.pdfText?.length);markPDF.hidden=!!current.foreign;
    if(pdfButton.hidden)clearTextSelection();
    $('pages').value=page;$('prev').disabled=!page;$('next').disabled=page===doc().pages.length-1;
    showTabs();status();
  }
  function openEditor(r,index){
    if(scope()!==account)return;
    const previous=current,oldPage=page;
    remember();
    const same=[...tabs.keys()].find(t=>t.id===r.id);
    if(same)r=same;
    const state=tabs.get(r)||{};
    current=r;page=clamp(index??state.page??0,0,r.body.pages.length-1);tabs.set(r,state);
    undo=state.undo||[];redo=state.redo||[];selection=[];gesture=null;touches.clear();pinch=null;writing=null;
    clearTextSelection();
    $('type').hidden=true;$('content').value='';
    if(!editor.open)editor.showModal();
    header();
    const text = isDocument(r.body);
    documentView(text);
    if (!text) {
      setTool(r.foreign?'hand':state.tool||'pen');
      if(state.zoom&&page===state.page){({zoom,dx,dy}=state);draw();}else fit();
    }else (liveMode?rich:$('content')).scrollTop=state.scroll||0;
    if(side===r||pendingSide){showSide(pendingSide||previous,oldPage);pendingSide=null;}
  }
  function closeEditor(){
    if(localFailure&&!confirm('Speichern fehlgeschlagen. Ohne Export schließen?'))return;
    stopGesture();finishType();editor.close();resetWorkspace();current=null;sheet.replaceChildren();paperCache=null;undo=[];redo=[];selection=[];gesture=null;touches.clear();pinch=null;$('content').value='';$('preview').replaceChildren();renderList();status();schedule(80);
  }
  editor.oncancel=e=>{e.preventDefault();if(writing)finishType();else closeEditor();};
  $('exit').onclick=closeEditor;
  $('copy').onclick=()=>{if(filter==='trash'){filter='';query=$('search').value='';}const r=fork(doc()); r.body.title=describe(doc())+' · Kopie'; r.body.link=null;for(const p of r.body.pages){delete p.refs;delete p.taskLinks;}save(r);openEditor(r);};
  $('full').onclick=()=>attempt(async()=>{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(editor.requestFullscreen&&document.fullscreenEnabled){
      await document.documentElement.requestFullscreen();
    }else report('Der Editor füllt bereits den verfügbaren Bildschirm.');
  });
  const point=e=>{const b=pad.getBoundingClientRect();return [(e.clientX-b.left-dx)/zoom,(e.clientY-b.top-dy)/zoom];};
  function position(){
    const b=pad.getBoundingClientRect(),p=pg();
    if(doc().mode!=='board'){
      dx=p.w*zoom<=b.width-20?(b.width-p.w*zoom)/2:clamp(dx,b.width-p.w*zoom-22,22);
      dy=clamp(dy,Math.min(14,b.height-p.h*zoom-20),14);
    }
    sheet.style.transform='translate('+dx+'px,'+dy+'px) scale('+zoom+')';
    textLayer.style.transform=sheet.style.transform;
    $('fit').textContent=Math.round(zoom*100)+' %';
    if(doc().mode==='board'){
      const bg=sheet.querySelector('.nb-bg');
      if(bg)bg.innerHTML=paper(p,doc().paper,0,[-dx/zoom-1,-dy/zoom-1,b.width/zoom+2,b.height/zoom+2]);
    }
  }
  function fit(){
    const w=pad.clientWidth,h=pad.clientHeight;
    const [x,y,a,b]=areaOf(doc(),pg());
    zoom=clamp(Math.min((w-26)/a,doc().mode==='board'?(h-30)/b:1.28),.04,6);
    dx=(w-a*zoom)/2-x*zoom;dy=14-y*zoom;draw();
  }
  function magnify(ratio,x=pad.clientWidth/2,y=pad.clientHeight/2){
    const next=clamp(zoom*ratio,.04,8);dx=x-(x-dx)*next/zoom;dy=y-(y-dy)*next/zoom;zoom=next;position();
  }
  $('minus').onclick=()=>magnify(.8);$('plus').onclick=()=>magnify(1.25);$('fit').onclick=fit;
  pad.onwheel=e=>{
    e.preventDefault();const b=pad.getBoundingClientRect();
    if(e.ctrlKey||e.metaKey)magnify(Math.exp(-e.deltaY*.005),e.clientX-b.left,e.clientY-b.top);
    else{dx-=e.deltaX;dy-=e.deltaY;position();extend();}
  };
  new ResizeObserver(()=>{if(editor.open&&current&&!isDocument(doc()))position();}).observe(pad);
  function extend(){
    if(doc().mode!=='roll'||current.foreign)return;
    const p=pg();
    if((pad.clientHeight-dy)/zoom>=p.h-80){p.h+=800;draw();}
  }
  let paperCache;
  function draw(){
    const p=pg();
    const [w,h]=[p.w,p.h];sheet.style.width=w+'px';sheet.style.height=h+'px';
    if(!sheet.firstChild||paperCache?.w!==w||paperCache.h!==h||paperCache.src!==p.background||paperCache.paper!==doc().paper||paperCache.mode!==doc().mode){
      sheet.innerHTML=svgRoot([0,0,w,h],'<g class="nb-bg">'+paper(p,doc().paper,0,[0,0,w,h])+'</g><g class="nb-items"></g><g class="nb-selection"></g><g class="nb-live"></g>');
      paperCache={w,h,src:p.background,paper:doc().paper,mode:doc().mode};
    }
    const items=sheet.querySelector('.nb-items');
    items.innerHTML=p.items.map(shape).join('');
    sheet.querySelector('.nb-live').replaceChildren();
    sheet.firstChild.style.overflow=doc().mode==='board'?'visible':'hidden';
    position();showSelection();renderLayer();
    $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
  }
  function showSelection(){
    const layer=sheet.querySelector('.nb-selection');if(!layer)return;
    layer.replaceChildren();
    for(const i of selection){
      const [x,y,w,h]=bounds(i);
      layer.insertAdjacentHTML('beforeend','<rect x="'+(x-3)+'" y="'+(y-3)+'" width="'+(w+6)+'" height="'+(h+6)+'" rx="3" fill="#3157d509" stroke="#3157d5" stroke-width="'+1.5/zoom+'" stroke-dasharray="5 3"/>');
    }
    $('remove').hidden=!selection.length;
    objectActions.disabled=!selection.length&&clip?.account!==account;
    $('smaller').hidden=$('larger').hidden=!selection.length||!selection.every(i=>i.kind!=='ink');
    $('edit-text').hidden=selection.length!==1||selection[0].kind!=='text'||!!writing;
  }
  // Immutable item snapshots: large background strings are shared across undo states.
  const snapshot=()=>({page,pages:doc().pages.map(p=>({...p,items:p.items.map(i=>({...i})),refs:p.refs?.slice(),taskLinks:p.taskLinks?.slice()}))});
  function checkpoint(){
    undo.push(snapshot());if(undo.length>60)undo.shift();redo.length=0;
  }
  function historyStep(from,to){
    if(!from.length||current.foreign)return;
    finishType();to.push(snapshot());const snap=from.pop(), changedPage=page!==snap.page;
    clearTextSelection();doc().pages=snap.pages;page=snap.page;selection=[];header();if(changedPage)fit();else draw();save(current);
  }
  function adjust(i){
    const p=pg();if(doc().mode==='board')return;
    const [x,y,w,h]=bounds(i);i.x+=clamp(x,0,Math.max(0,p.w-w))-x;
    if(doc().mode==='roll')p.h=Math.max(p.h,y+h+90);
    i.y+=clamp(y,0,Math.max(0,p.h-h))-y;
  }
  function changed(){draw();save(current);}
  function go(index){
    finishType();page=clamp(index,0,doc().pages.length-1);selection=[];header();fit();
  }
  $('prev').onclick=()=>go(page-1);$('next').onclick=()=>go(page+1);$('pages').onchange=e=>go(+e.target.value);
  $('add').onclick=()=>changePage('insert',page+1);
  const tools={hand:['Verschieben','M6 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v8c0 7-9 7-12 3l-4-6q1-3 4-1l2 2'],
    pen:['Stift','M4 20l1-5L17 3l4 4L9 19zM14 6l4 4'],marker:['Textmarker','M4 16l8-8 5 5-8 8H4zM11 9l5-6 5 5-5 5M3 21h15'],
    eraser:['Radierer','M3 14L14 3l7 7-10 10H8zM7 10l7 7M10 20h11'],
    lasso:['Lasso · auswählen und verschieben','M8 16C-2 12 3 3 12 3s15 12 3 14q-7 1-7-2c0-3 5-2 5 1s-2 5-5 5'],
    text:['Textfeld platzieren','M5 7V4h14v3M12 4v16m-4 0h8']};
  function setTool(key){
    if(!pdfBar.hidden)clearTextSelection();
    finishType();tool=key;selection=[];showSelection();
    if(geo.value==='cut'&&key!=='eraser'||key==='eraser'&&geo.value!=='cut')geo.value='auto';
    for(const t in tools)$(t).setAttribute('aria-pressed',String(t===key));
    pad.style.cursor=key==='hand'?'grab':key==='text'?'text':'crosshair';
    $('color').value=key==='marker'?markerColor:color;
    $('color').style.backgroundColor=$('color').value;
  }
  for(const [key,[name,path]] of Object.entries(tools))button('tools',key,name,path,()=>setTool(key));
  let color='#202737',markerColor='#ffd327';
  $('tools').insertAdjacentHTML('beforeend','<input type="color" id="nb-color" aria-label="Farbe" title="Farbe" value="#202737"><input id="nb-width" type="range" min="1" max="12" value="3" aria-label="Strichstärke" title="Strichstärke">');
  $('color').oninput=e=>{$('color').style.backgroundColor=e.target.value;if(tool==='marker')markerColor=e.target.value;else color=e.target.value;};
  const finger=button('tools','finger','Mit Finger zeichnen','M8 12V5a2 2 0 0 1 4 0v6l7 2v3l-2 5H9l-5-7q0-3 4-1',()=>finger.setAttribute('aria-pressed',String(finger.getAttribute('aria-pressed')!=='true')));
  finger.setAttribute('aria-pressed','false');
  button('tools','picture','Bild einfügen','M3 4h18v16H3zM4 18l6-6 4 4 3-3 4 4M15 8h1v1h-1z',()=>$('image').click());
  button('tools','pdf','PDF-Seiten einfügen','M5 3h10l4 4v14H5zM14 3v5h5M9 14h6m-3-3v6',()=>$('sheet').click());
  button('tools','undo','Rückgängig','M8 5L3 10l5 5M3 10h11q7 0 6 9',()=>historyStep(undo,redo));
  button('tools','redo','Wiederholen','M16 5l5 5-5 5m5-5H10q-7 0-6 9',()=>historyStep(redo,undo));
  button('tools','edit-text','Text ändern','M5 7V4h14v3M12 4v16m-4 0h8',()=>beginType(selection[0]));
  for(const [id,factor] of [['smaller',.8],['larger',1.25]])button('tools',id,factor<1?'Schmaler':'Breiter',null,()=>{
    checkpoint();for(const i of selection){
      const next=clamp(i.width*factor,60,doc().mode==='board'?4000:pg().w);
      if(i.kind==='image')i.height*=next/i.width;i.width=next;adjust(i);
    }changed();
  });
  button('tools','remove','Auswahl entfernen','M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',()=>{
    finishType();checkpoint();pg().items=pg().items.filter(i=>!selection.includes(i));selection=[];changed();
  });

  const pageActions=cx.button('Seitenaktionen');pageActions.id='nb-page-actions';
  $('add').after(pageActions);
  function changePage(action,to) {
    if(!current||current.foreign||doc().mode!=='a4')return;
    clearTextSelection();
    if(action==='delete'&&(doc().pages.length<2||!confirm('Seite '+(page+1)+' mit allen Inhalten entfernen?')))return;
    if(['copy','insert'].includes(action)&&doc().pages.length>=500)throw Error('Höchstens 500 Seiten pro Notiz.');
    finishType();checkpoint();
    const arr=doc().pages;
    arr.forEach((p,i)=>{p.pageKey??='original-'+i;});
    if(action==='delete')arr.splice(page,1);
    else if(action==='move')arr.splice(to,0,...arr.splice(page,1));
    else {
      const insert=action==='copy'?structuredClone(pg()):emptyPage();
      insert.pageKey=uuid();delete insert.taskLinks;delete insert.refs;
      arr.splice(to,0,insert);
    }
    go(to);save(current);
  }
  function pageMenu(){
    if(!current||current.foreign||doc().mode!=='a4')return;
    const docNow=current,n=page;
    return ['Seite '+(page+1)+' von '+doc().pages.length,[
      ['Davor einfügen',()=>changePage('insert',page),'up'],
      ['Danach einfügen',()=>changePage('insert',page+1),'down'],
      ['Seite duplizieren',()=>changePage('copy',page+1),'copy'],
      doc().pages.length>1&&['Seite verschieben …',async()=>{
        const value=await cx.ask('Seite verschieben','Neue Position','number',page+1,[], 'Position zwischen 1 und '+doc().pages.length,{min:1,max:doc().pages.length,required:true});
        if(current===docNow&&n===page&&value&&+value!==n+1)changePage('move',+value-1);
      },'list'],
      doc().pages.length>1&&['Seite löschen …',()=>changePage('delete',page),'trash']
    ]];
  }
  cx.bind($('add'),pageMenu);cx.bind(pageActions,pageMenu);
  pageActions.onclick=()=>cx.open(pageActions);
  let clip=null;
  function paste(items,at){
    if(!current||current.foreign||!items.length)return;
    finishType();checkpoint();setTool('lasso');
    const [x,y]=union(items);
    selection=structuredClone(items);
    for(const i of selection){i.x+=at?at[0]-x:16;i.y+=at?at[1]-y:16;adjust(i);}
    pg().items.push(...selection);changed();
  }
  function resizeSelection(scale) {
    checkpoint();const [x,y]=union(selection);
    for(const item of selection) {
      item.x=x+(item.x-x)*scale;item.y=y+(item.y-y)*scale;
      if(item.kind==='ink'){
        item.points=item.points.map(([u,v,p])=>[u*scale,v*scale,p]);item.width=clamp(item.width*scale,.2,100);
      }else{
        if(item.kind==='image')item.height*=scale;
        item.width=clamp(item.width*scale,40,doc().mode==='board'?8000:pg().w);
      }
      adjust(item);
    }
    changed();
  }
  const objectActions=button('tools','object-actions','Auswahlaktionen',null,()=>cx.open(objectActions));
  objectActions.replaceChildren(cx.icon('more'));objectActions.classList.add('cx-dot');objectActions.disabled=true;
  function objectMenu(pos) {
    if(!current||current.foreign||isDocument(doc())||writing||gesture?.pen||pinch||touches.size>1)return;
    if(pos&&gesture&&!['move','lasso','pan'].includes(gesture.kind))return;
    const at=pos?point({clientX:pos.x,clientY:pos.y}):null;
    if(gesture?.kind==='move'){
      for(const [j,item] of selection.entries())[item.x,item.y]=gesture.starts[j];
    }
    if(at&&!selection.some(i=>inside(i,at))){
      const hit=pg().items.findLast(i=>i.kind==='ink'?hitInk(i,at):inside(i,at));
      if(hit){selection=[hit];tool='lasso';for(const name in tools)$(name).setAttribute('aria-pressed',String(name===tool));}
      else if(clip?.account!==account)return;
      else selection=[];
    }
    if(!selection.length&&clip?.account!==account)return;
    if(gesture?.kind==='move')undo.pop();
    gesture=null;touches.clear();pinch=null;draw();
    const existing=selection.length>0;
    return [existing?selection.length+' ausgewählt':'Zeichenblatt',[
      selection.length===1&&selection[0].kind==='text'&&['Text ändern',()=>beginType(selection[0]),'edit'],
      existing&&['Kopieren',()=>{clip={account,items:structuredClone(selection)};objectActions.hidden=false;report('Auswahl kopiert');},'copy'],
      existing&&['Duplizieren',()=>paste(selection),'copy'],
      clip?.account===account&&['Einfügen',()=>paste(clip.items,at),'add'],
      existing&&['Größer',()=>resizeSelection(1.2),'up'],existing&&['Kleiner',()=>resizeSelection(1/1.2),'down'],
      existing&&['Auswahl entfernen',()=>$('remove').click(),'trash']
    ]];
  }
  cx.bind(pad,objectMenu);cx.bind(objectActions,()=>objectMenu());

  function beginType(i,add=false){
    finishType();checkpoint();if(add)pg().items.push(i);
    writing=i;selection=[i];$('type').hidden=false;$('content').value=i.text;draw();
    $('content').focus({preventScroll:true});
    const top=dy+i.y*zoom;
    if(top>pad.clientHeight-70||top<0){dy=24-i.y*zoom;position();}
  }
  function finishType(){
    if(!writing)return;
    if(!writing.text.trim())pg().items=pg().items.filter(i=>i!==writing);
    writing=null;selection=[];$('type').hidden=true;changed();
  }
  $('content').oninput=e=>{
    if(!current||current.foreign)return;
    if(isDocument(doc())){
      pg().items[0].text=e.target.value;
      showCounts();
      save(current);
      return;
    }
    if(!writing)return;
    writing.text=e.target.value;adjust(writing);draw();save(current);
    if(doc().mode==='a4'&&layout(writing).h>pg().h)report('Text länger als die Seite. Bitte auf mehrere Felder oder Seiten verteilen.',true);
  };
  for(const [name,before,after,example] of [['H','# ','','Überschrift'],['F','**','**','Fett'],['K','*','*','Kursiv'],['Liste','\n- ','','Eintrag'],['Tabelle','\n| A | B |\n| --- | --- |\n| ',' | 2 |\n','1'],['ƒx','$','$','\\frac{a}{b}']]){
    button('markup','fmt-'+name,name,null,()=>{
      const t=$('content'),a=t.selectionStart,b=t.selectionEnd,s=t.value.slice(a,b)||example;
      t.setRangeText(before+s+after,a,b,'end');t.focus();t.setSelectionRange(a+before.length,a+before.length+s.length);t.dispatchEvent(new Event('input'));
    });
  }
  button('markup','done','Fertig',null,finishType).className='nb-main';
  editor.addEventListener('keydown',e=>{
    if(!current||isDocument(doc())||e.target.matches('textarea,input,select')||current.foreign)return;
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();}
    if((e.key==='Delete'||e.key==='Backspace')&&selection.length){e.preventDefault();$('remove').click();}
  });

  function inside(i,[a,b],margin=5/zoom){
    const [x,y,w,h]=bounds(i);
    return a>=x-margin&&b>=y-margin&&a<=x+w+margin&&b<=y+h+margin;
  }
  function hitInk(i,[x,y]){
    if(i.kind!=='ink'||!inside(i,[x,y],12/zoom))return false;
    return i.points.some(([u,v],k)=>{
      const [a,b]=i.points[k-1]||[u,v],w=u-a,h=v-b;
      const t=clamp(((x-i.x-a)*w+(y-i.y-b)*h)/(w*w+h*h||1),0,1);
      return Math.hypot(x-i.x-a-w*t,y-i.y-b-h*t)<i.width*.6+8/zoom;
    });
  }
  function inLoop([x,y],pts){
    let inside=false;
    for(let k=0,j=pts.length-1;k<pts.length;j=k++){
      const [a,b]=pts[k],[c,d]=pts[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
    }return inside;
  }
  function erase(pt){
    const p=pg(),hit=p.items.filter(i=>hitInk(i,pt));
    if(geo.value==='cut'){
      const from=gesture.lastCut||pt;gesture.lastCut=pt;
      const n=Math.max(1,Math.min(200,Math.ceil(lengthOf(from,pt)*zoom/6)));
      let modified=false;
      for(let j=1;j<=n;j++){
        const at=pt.map((v,k)=>from[k]+(v-from[k])*j/n);
        p.items=p.items.flatMap(i=>{const parts=cutStroke(i,at);if(parts[0]!==i)modified=true;return parts;});
      }
      if(modified){gesture.modified=true;draw();}return;
    }
    if(hit.length){p.items=p.items.filter(i=>!hit.includes(i));gesture.modified=true;draw();}
  }
  function addPoint(e){
    const i=gesture.item,p=point(e),r=v=>Math.round(v*10)/10;
    const a=[r(p[0]),r(p[1]),Math.round((e.pressure||.5)*100)/100],last=i.points.at(-1);
    if(last&&Math.hypot(last[0]-a[0],last[1]-a[1])*zoom<.45)return;
    i.points.push(a);shapePreview(gesture);
  }
  const midpoint=()=>{
    const [a,b]=[...touches.values()],box=pad.getBoundingClientRect();
    return [(a[0]+b[0])/2-box.left,(a[1]+b[1])/2-box.top,Math.hypot(a[0]-b[0],a[1]-b[1])||1];
  };
  let pinch=null,lastPen=0;
  pad.onpointerdown=e=>{
    if(!pdfBar.hidden&&e.target.closest('#nb-layer span'))return;
    if(e.button!==0&&e.button!==5)return;
    e.preventDefault();pad.setPointerCapture(e.pointerId);
    if(e.pointerType==='touch'){
      if(gesture?.pen||performance.now()-lastPen<400)return;
      touches.set(e.pointerId,[e.clientX,e.clientY]);
      if(touches.size>=2){if(gesture?.kind==='ink')cancelGesture();else stopGesture();pinch=midpoint();return;}
    }
    if(e.pointerType==='pen'){lastPen=performance.now();touches.clear();pinch=null;if(gesture)stopGesture();}
    if(gesture)return;
    const isPan=!pdfBar.hidden||tool==='hand'||current.foreign||(e.pointerType==='touch'&&finger.getAttribute('aria-pressed')!=='true'&&tool!=='text'&&tool!=='lasso');
    const pt=point(e),[x,y]=pt,p=pg(),bounded=doc().mode!=='board';
    const base={id:e.pointerId,pen:e.pointerType==='pen',pt,client:[e.clientX,e.clientY]};
    if(isPan||bounded&&(x<0||y<0||x>p.w||y>p.h)){gesture={...base,kind:'pan',dx,dy};return;}
    finishType();
    if(e.button===5||tool==='eraser'){checkpoint();gesture={...base,kind:'eraser'};erase(pt);return;}
    if(tool==='text'){
      const hit=p.items.findLast(i=>i.kind==='text'&&inside(i,pt));
      const left=bounded?Math.min(x,p.w-95):x;
      beginType(hit||{...textBox('',left,y,bounded?Math.max(80,p.w-left-18):460),color},!hit);return;
    }
    if(tool==='lasso'){
      if(selection.some(i=>inside(i,pt))){
        checkpoint();gesture={...base,kind:'move',starts:selection.map(i=>[i.x,i.y])};return;
      }
      selection=[];showSelection();gesture={...base,kind:'lasso',pts:[pt]};return;
    }
    const marker=tool==='marker';
    const item={kind:'ink',x:0,y:0,points:[],marker,color:marker?markerColor:color,width:+$('width').value*(marker?5:1)};
    gesture={...base,kind:'ink',item,form:marker||geo.value==='free'?null:geo.value};addPoint(e);
  };
  let frame=0;
  function preview(){
    frame=0;const g=gesture;if(!g||!editor.open)return;
    const live=sheet.querySelector('.nb-live');
    if(g.kind==='ink')live.innerHTML=shape(g.fitted||g.item)+rulerLabel(g);
    if(g.kind==='lasso')live.innerHTML='<polygon fill="#3157d512" stroke="#3157d5" stroke-dasharray="6 4" stroke-width="'+1.5/zoom+'" points="'+g.pts.map(p=>p.join(',')).join(' ')+'"/>';
    if(g.kind==='move')draw();
  }
  pad.onpointermove=e=>{
    if(touches.has(e.pointerId)){
      touches.set(e.pointerId,[e.clientX,e.clientY]);
      if(pinch&&touches.size>=2){
        const [x,y,d]=midpoint();dx+=x-pinch[0];dy+=y-pinch[1];magnify(d/pinch[2],x,y);pinch=[x,y,d];return;
      }
    }
    const g=gesture;if(!g||g.id!==e.pointerId)return;
    if(g.kind==='pan'){dx=g.dx+e.clientX-g.client[0];dy=g.dy+e.clientY-g.client[1];position();extend();return;}
    const pt=point(e);
    if(g.kind==='ink'){const batch=e.getCoalescedEvents?.();for(const ev of batch?.length?batch:[e])addPoint(ev);}
    if(g.kind==='eraser')erase(pt);
    if(g.kind==='lasso')g.pts.push(pt);
    if(g.kind==='move')selection.forEach((i,k)=>{i.x=g.starts[k][0]+pt[0]-g.pt[0];i.y=g.starts[k][1]+pt[1]-g.pt[1];adjust(i);});
    if(!frame)frame=requestAnimationFrame(preview);
  };
  function cancelGesture(){gesture=null;draw();}
  function stopGesture(){
    const g=gesture;gesture=null;if(!g)return;
    if(g.pen)lastPen=performance.now();
    if(g.kind==='ink'){
      if(g.fitted)g.item=g.fitted;
      checkpoint();pg().items.push(g.item);
      if(doc().mode==='roll')adjust(g.item);
      const live=sheet.querySelector('.nb-live');live.replaceChildren();
      if(doc().mode==='roll')draw();
      else sheet.querySelector('.nb-items').insertAdjacentHTML('beforeend',shape(g.item));
      $('undo').disabled=false;$('redo').disabled=true;save(current);
    }else if(g.kind==='lasso'){
      if(g.pts.length<4){
        const i=pg().items.findLast(i=>i.kind==='ink'?hitInk(i,g.pt):inside(i,g.pt));selection=i?[i]:[];
      }else selection=pg().items.filter(i=>{
        if(i.kind==='ink')return i.points.some(p=>inLoop([p[0]+i.x,p[1]+i.y],g.pts));
        const [x,y,w,h]=bounds(i);return inLoop([x+w/2,y+h/2],g.pts);
      });
      draw();
    }else if(g.kind==='move'||g.modified)changed();
    else if(g.kind==='eraser'){undo.pop();draw();}
  }
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
    touches.delete(e.pointerId);if(touches.size<2)pinch=null;
    if(gesture?.id!==e.pointerId)return;
    if(e.type==='pointerup'&&gesture.kind==='ink'&&!(gesture.fitted&&gesture.form==='auto'))addPoint(e);
    stopGesture();
  };

  function fileInput(id,handler){
    $(id).onchange=e=>{
      const file=e.target.files[0];e.target.value='';if(!file)return;
      const ns=account, before=current;
      attempt(async()=>{
        if(file.size>64*1024*1024)throw Error('Bitte große Dateien zuerst aufteilen (max. 64 MB pro Import).');
        const result=await handler(file);
        if(scope()===ns&&ns===account&&current===before&&result)result();
      });
    };
  }
  function canvas(w,h){
    const c=el('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);
    const ctx=c.getContext('2d');if(!ctx)throw Error('Zu wenig Speicher für die Bildgröße.');
    return [c,ctx];
  }
  async function imageFrom(url){
    const img=new Image();img.src=url;await img.decode();return img;
  }
  fileInput('image',async f=>{
    const url=URL.createObjectURL(f);let img;
    try{img=await imageFrom(url);}finally{URL.revokeObjectURL(url);}
    const scale=Math.min(1,2400/Math.max(img.width,img.height)),[c,ctx]=canvas(img.width*scale,img.height*scale);
    ctx.drawImage(img,0,0,c.width,c.height);
    return ()=>{
      finishType();checkpoint();
      const p=pg(),w=Math.min(p.w*.65,p.h*.7*c.width/c.height,c.width),h=w*c.height/c.width;
      const i={kind:'image',src:c.toDataURL('image/png'),width:w,height:h,x:(pad.clientWidth/2-dx)/zoom-w/2,y:(pad.clientHeight/2-dy)/zoom-h/2};
      adjust(i);p.items.push(i);setTool('lasso');selection=[i];changed();
    };
  });
  // Load the bundled Mozilla PDF.js modules in memory only on intentional PDF import.
  let engine;
  async function pdfEngine(){
    if(engine)return engine;
    async function moduleURL(id){
      const bytes=Uint8Array.from(atob(document.getElementById(id).textContent.trim()),c=>c.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()],{type:'text/javascript'}));
    }
    const lib=await import(await moduleURL('pdfjs-lib'));
    lib.GlobalWorkerOptions.workerSrc=await moduleURL('pdfjs-worker');
    if(location.protocol==='file:')globalThis.pdfjsWorker=await import(lib.GlobalWorkerOptions.workerSrc);
    engine=lib;return lib;
  }
  async function readPDF(f){
    report('PDF wird geöffnet …');const lib=await pdfEngine();
    const job=lib.getDocument({data:new Uint8Array(await f.arrayBuffer()),isEvalSupported:false,useWasm:false,useWorkerFetch:false,enableXfa:false});
    job.onPassword=()=>{job.destroy();report('Bitte zuerst eine entsperrte PDF-Kopie erstellen.',true);};
    const pages=[];
    try{
      const pdf=await job.promise;
      if(pdf.numPages>500)throw Error('Bitte PDF in Abschnitte mit maximal 500 Seiten aufteilen.');
      for(let n=1;n<=pdf.numPages;n++){
        report('PDF · Seite '+n+' von '+pdf.numPages);
        const source=await pdf.getPage(n), v=source.getViewport({scale:1}), scale=Math.min(794/v.width,1123/v.height);
        const p=emptyPage(Math.round(v.width*scale),Math.round(v.height*scale));
        const viewport=source.getViewport({scale:scale*2.35}),[c,ctx]=canvas(viewport.width,viewport.height);
        await source.render({canvasContext:ctx,viewport}).promise;
        p.background=c.toDataURL('image/jpeg',.91);
        p.pdfText=await extractPDF(lib,source,scale);pages.push(p);
        c.width=c.height=1;source.cleanup();
      }
      return pages;
    }finally{await job.destroy();}
  }
  $('import').onclick=()=>$('file').click();
  fileInput('file',async f=>{
    const name=f.name.replace(/\.[^.]+$/,''),ext=f.name.split('.').pop().toLowerCase();
    let d;
    if(ext==='ttnote'){
      d=JSON.parse(await f.text());validate(d);d.link=null;d.archived=false;for(const p of d.pages){delete p.refs;delete p.taskLinks;}
    }else if(ext==='pdf'){d=fresh(name);d.pages=await readPDF(f);d.paper='plain';}
    else if(['txt','md','markdown'].includes(ext))d=markdownNote(name,await f.text());
    else throw Error('Bitte .txt, .md, .ttnote oder .pdf wählen.');
    return ()=>{start(d,ext==='ttnote');status();};
  });
  fileInput('sheet',async f=>{
    if(doc().mode!=='a4')throw Error('PDF-Seiten lassen sich in DIN-A4-Notizen einfügen. Alternativ als eigene Notiz importieren.');
    const pages=await readPDF(f);
    return ()=>{
      if(doc().pages.length+pages.length>500)throw Error('Höchstens 500 Seiten pro Notiz.');
      clearTextSelection();finishType();checkpoint();doc().pages.forEach((p,i)=>{p.pageKey??='original-'+i;});
      for(const p of pages)p.pageKey=uuid();
      doc().pages.splice(page+1,0,...pages);go(page+1);save(current);
    };
  });

  function svgFile(d){
    let h=0,w=0,all='';
    for(const [j,p] of d.pages.entries()){
      const a=areaOf(d,p);
      all+=group(-a[0],h-a[1],paper(p,d.paper,j,a)+p.items.map(shape).join(''));
      h+=a[3]+18;w=Math.max(w,a[2]);
    }
    return svgRoot([0,0,w,h-18],all);
  }
  function excalidraw(d){
    const files={},elements=[];let offset=0;
    for(const p of d.pages){
      const items=p.background?[{kind:'image',src:p.background,width:p.w,height:p.h,x:0,y:0,locked:true},...p.items]:p.items;
      for(const i of items){
        const [,,width,height]=bounds(i);
        const base={id:uuid(),x:i.x,y:i.y+offset,width,height,angle:0,strokeColor:i.color||'transparent',backgroundColor:'transparent',
          fillStyle:'solid',strokeWidth:i.kind==='ink'?i.width:1,strokeStyle:'solid',roughness:0,opacity:i.marker?34:100,
          groupIds:[],frameId:null,roundness:null,seed:Math.floor(Math.random()*1e9),version:1,versionNonce:1,isDeleted:false,boundElements:null,updated:Date.now(),link:null,locked:!!i.locked};
        if(i.kind==='ink'){
          const [a,b]=i.points[0];
          const points=i.points.map(([x,y])=>[x-a,y-b]),pressures=i.points.map(t=>t[2]);
          if(points.length===1){points.push([.1,.1]);pressures.push(pressures[0]);}
          elements.push({...base,type:'freedraw',x:base.x+a,y:base.y+b,points,pressures,simulatePressure:false,lastCommittedPoint:null});
        }else if(i.kind==='text'){
          elements.push({...base,type:'text',fontSize:18,fontFamily:2,text:i.text,originalText:i.text,autoResize:true,textAlign:'left',verticalAlign:'top',containerId:null,lineHeight:1.25});
        }else{
          const id=uuid().replaceAll('-','');
          files[id]={id,mimeType:i.src.slice(5,i.src.indexOf(';')),dataURL:i.src,created:Date.now()};
          elements.push({...base,type:'image',fileId:id,status:'saved',scale:[1,1],crop:null});
        }
      }
      offset+=p.h+45;
    }
    return JSON.stringify({type:'excalidraw',version:2,source:'TaskTracker',elements,appState:{viewBackgroundColor:'#ffffff',gridSize:null},files});
  }
  // Rasterize imported backgrounds and Markdown, keep foreground pen strokes as PDF paths.
  async function pdfFile(d){
    const pieces=[], offsets=[0],kids=[];let length=0,next=3;
    const write=s=>{pieces.push(s);length+=typeof s==='string'?s.length:s.length;};
    const obj=(n,body)=>{offsets[n]=length;write(n+' 0 obj\n'+body+'\nendobj\n');};
    const stream=(n,meta,data)=>{
      offsets[n]=length;write(n+' 0 obj\n<< '+meta+' /Length '+data.length+' >>\nstream\n');write(data);write('\nendstream\nendobj\n');
    };
    write('%PDF-1.5\n');
    const fmt=v=>String(Math.round(v*1000)/1000);
    for(const [idx,p] of d.pages.entries()){
      let [x,y,w,h]=areaOf(d,p);
      const chunk=d.mode==='roll'?1123:h;
      if(d.mode==='roll'&&p.items.length){
        const [,top,,height]=union(p.items);
        h=Math.max(1,Math.min(h,top+height+6));
      }
      const front=p.items.findLastIndex(i=>i.kind!=='ink')+1;
      for(let pos=0;pos<h;pos+=chunk){
        const a=[x,y+pos,w,chunk], scale=Math.min(2.5,3400/Math.max(w,chunk));
        const markup=svgRoot(a,paper(p,d.paper,idx,a)+p.items.slice(0,front).map(shape).join(''));
        const url=URL.createObjectURL(new Blob([markup],{type:'image/svg+xml;charset=utf-8'}));
        const [c,ctx]=canvas(w*scale,chunk*scale);
        try{ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(await imageFrom(url),0,0,c.width,c.height);}
        finally{URL.revokeObjectURL(url);}
        const jpg=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.95));
        if(!jpg)throw Error('Das PDF konnte nicht erzeugt werden.');
        const picture=next++,content=next++,pageId=next++,k=Math.min(.75,14000/Math.max(w,chunk));
        stream(picture,'/Type /XObject /Subtype /Image /Width '+c.width+' /Height '+c.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',new Uint8Array(await jpg.arrayBuffer()));
        c.width=c.height=1;
        const W=fmt(w*k),H=fmt(chunk*k);
        let commands='q '+W+' 0 0 '+H+' 0 0 cm /Bg Do Q\nq '+k+' 0 0 -'+k+' '+fmt(-x*k)+' '+fmt((y+pos+chunk)*k)+' cm 1 J 1 j\n';
        for(const i of p.items.slice(front)){
          const [u,v,b,t]=bounds(i);if(v>pos+y+chunk||v+t<pos+y)continue;
          const rgb=i.color.slice(1).match(/../g).map(s=>fmt(parseInt(s,16)/255)).join(' ');
          commands+='q '+(i.marker?'/High gs ':'')+rgb+' RG '+fmt(i.width)+' w ';
          let width=-1;
          for(let j=0;j<i.points.length;j++){
            const [a,b,pressure]=i.points[j],pt=fmt(i.x+a)+' '+fmt(i.y+b);
            const nextWidth=i.marker?i.width:Math.max(.25,Math.round((.45+1.1*pressure)*i.width*4)/4);
            if(width!==nextWidth){
              if(j)commands+='S ';
              const prev=i.points[Math.max(j-1,0)];commands+=nextWidth+' w '+fmt(i.x+prev[0])+' '+fmt(i.y+prev[1])+' m ';width=nextWidth;
            }
            commands+=pt+' l ';
          }
          commands+='S Q\n';
        }
        stream(content,'',commands+'Q\n');
        obj(pageId,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /Bg '+picture+' 0 R >> /ExtGState << /High << /Type /ExtGState /CA 0.34 >> >> >> /Contents '+content+' 0 R >>');
        kids.push(pageId+' 0 R');
      }
    }
    obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>');
    const xref=length;
    write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
    for(const o of offsets.slice(1))write(String(o).padStart(10,'0')+' 00000 n \n');
    write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
    return new Blob(pieces,{type:'application/pdf'});
  }
  $('export').onchange=e=>{
    const format=e.target.value;e.target.value='';if(!format)return;
    attempt(async()=>{
      const d=structuredClone(doc());validate(d);
      let file;
      if(format==='pdf'){report('PDF wird erstellt …');file=await pdfFile(isDocument(d)?textPages(d):d);}
      else if(format==='txt'||format==='md'&&isDocument(d)){
        const mime=format==='txt'?'text/plain':'text/markdown';
        file=new Blob([d.pages[0].items[0].text],{type:mime+';charset=utf-8'});
      }
      else if(format==='svg')file=new Blob([svgFile(d)],{type:'image/svg+xml;charset=utf-8'});
      else if(format==='md'){
        const md=d.pages.map(p=>p.items.filter(i=>i.kind==='text'||i.kind==='image').sort((a,b)=>a.y-b.y||a.x-b.x).map(i=>i.kind==='text'?i.text:'![Bild]('+i.src+')').join('\n\n')).join('\n\n---\n\n');
        if(!md.trim())throw Error('Kein Text vorhanden. Für Handschrift bitte PDF, SVG, Excalidraw oder .ttnote wählen.');
        file=new Blob([md],{type:'text/markdown;charset=utf-8'});
      }else file=new Blob([format==='ttnote'?JSON.stringify(d):excalidraw(d)],{type:'application/json'});
      const a=el('a');a.download=describe(d).replace(/[\\/:*?"<>|]/g,'-').slice(0,110)+'.'+format;
      const url=a.href=URL.createObjectURL(file);editor.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);status();
    });
  };

  // Editor workspace. Only the focused document owns the editing tools.
  const tabs=new Map(), section=(id,parent,cls='')=>{
    const node=el('div');node.id='nb-'+id;node.className=cls;parent.append(node);return node;
  };
  const nav=section('nav',editor), strip=section('tabs',nav);
  const surface=section('surface',editor), reference=section('reference',surface), main=section('main',surface);
  editor.querySelector('.nb-head').after(nav);
  main.append($('tools'),pad,$('type'),editor.querySelector('.nb-bottom'));
  const scaleBar=section('scale',editor.querySelector('.nb-bottom'));
  scaleBar.append($('minus'),$('fit'),$('plus'));
  reference.hidden=true;
  const panel=el('dialog');panel.className='nb nb-box';panel.id='nb-panel';document.body.append(panel);
  const heading=section('panel-head',panel,'nb-row'), caption=el('strong'), body=section('panel-body',panel);
  heading.append(caption);button('panel-head','dismiss','Schließen',cross,()=>panel.close());
  function popup(title){
    caption.textContent=title;body.replaceChildren();
    if(!panel.open)panel.showModal();
  }
  panel.onclose=()=>{if(!panel.open)body.replaceChildren();};
  function action(parent,label,fn,symbol=''){
    const b=el('button');b.type='button';b.title=label;b.setAttribute('aria-label',label);
    if(symbol)b.innerHTML=icon(symbol);else b.textContent=label;
    b.onclick=fn;parent.append(b);return b;
  }
  const linkIcon='M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2';
  const panes='M3 4h18v16H3zM12 4v16';
  let side=null,sidePage=0,sideScale=1;
  button('nav','open-tab','Weiteres Dokument öffnen',plus,()=>picker(false));
  button('nav','split','Geteilte Ansicht',panes,()=>side?showSide(null):picker(true));
  button('nav','links','Verknüpfungen',linkIcon,linksPanel);
  const allowed=r=>r&&!r.body.purged&&!r.body.deletedAt&&!r.body.archived;
  function picker(split){
    popup(split?'Daneben anzeigen':'Dokument öffnen');
    const find=el('input');find.type='search';find.placeholder='Titel oder Ordner';find.setAttribute('aria-label',find.placeholder);body.append(find);
    const list=section('choices',body);
    function show(){
      list.replaceChildren();
      for(const row of [...notes.values()].filter(r=>allowed(r)&&r.id!==current.id).sort((a,b)=>String(b.changed).localeCompare(String(a.changed)))){
        if(!(describe(row.body)+' '+row.body.folder).toLowerCase().includes(find.value.toLowerCase()))continue;
        const b=action(list,describe(row.body),()=>attempt(async()=>{
          const origin=current;
          const r=row.foreign?{...row,body:(await trackerCloud.notebook(owner,'read',row.id)).body}:row;
          if(origin!==current||!panel.open||scope()!==account||notes.get(row.id)!==row)return;
          validate(r.body);panel.close();
          if(split)showSide(r);else openEditor(r);
        }));
        b.append(el('small',[row.body.folder,row.foreign?'Geteilt':isDocument(row.body)?'Textdokument':row.body.pages.length+' S.'].filter(Boolean).join(' · ')));
      }
      if(!list.children.length)list.append(el('p','Keine weiteren passenden Dokumente.'));
    }
    find.oninput=show;show();
    for(const text of [false,true])action(body,text?'Neues Textdokument':'Neues Blatt',()=>{
      panel.close();if(split)pendingSide=current;start(text?newText():fresh(),false,null);
    });
  }
  let pendingSide=null;
  function remember(){
    if(!current)return;
    stopGesture();finishType();
    tabs.set(current,{page,zoom,dx,dy,undo,redo,tool,scroll:(liveMode?rich:$('content')).scrollTop});
  }
  function showTabs(){
    strip.replaceChildren();
    for(const r of tabs.keys()){
      const wrap=el('div');strip.append(wrap);
      const b=action(wrap,describe(r.body),()=>{if(r!==current)openEditor(r,side===r?sidePage:undefined);});
      b.setAttribute('aria-pressed',String(current===r));
      if(tabs.size>1)action(wrap,'Tab schließen · '+describe(r.body),()=>{
        if(r===current){const next=[...tabs.keys()].find(n=>n!==r);openEditor(next);}
        if(side===r)showSide(null);
        tabs.delete(r);showTabs();
      },cross);
    }
    const active=strip.querySelector('[aria-pressed=true]')?.parentNode;
    if(active)strip.scrollLeft=active.offsetLeft+active.offsetWidth-strip.clientWidth;
    $('links').hidden=!!current.body.deletedAt;
    const count=(pg().refs?.length||0)+(pg().taskLinks?.length||0)+(doc().link?1:0);
    $('links').classList.toggle('has-links',!!count);
  }
  function resetWorkspace(){
    clearTextSelection();if(panel.open)panel.close();
    tabs.clear();side=pendingSide=caret=null;reference.replaceChildren();reference.hidden=true;
    strip.replaceChildren();rich.replaceChildren();paperCache=null;liveMode=false;
    $('split').setAttribute('aria-pressed','false');
    gesture=null;writing=null;touches.clear();pinch=null;undo=[];redo=[];
  }
  function showSide(r,index=tabs.get(r)?.page||0){
    if(r)r=[...tabs.keys()].find(t=>t.id===r.id)||r;
    side=r;reference.replaceChildren();reference.hidden=!r;
    $('split').setAttribute('aria-pressed',String(!!r));
    if(r){
      if(!tabs.has(r))tabs.set(r,{page:index});
      sidePage=clamp(index,0,r.body.pages.length-1);sideScale=1;
      const bar=section('side-bar',reference), content=section('side-body',reference);
      const name=el('strong',describe(r.body));bar.append(name);
      const pages=el('select');pages.setAttribute('aria-label','Seite im zweiten Dokument');
      if(r.body.pages.length>1){
        pages.append(...r.body.pages.map((p,i)=>new Option((i+1)+' / '+r.body.pages.length,i)));
        pages.value=sidePage;bar.append(pages);
        pages.onchange=()=>{sidePage=+pages.value;render();};
      }
      action(bar,'Verkleinern',()=>{sideScale=Math.max(1,sideScale-.25);render();},'M5 12h14');
      action(bar,'Vergrößern',()=>{sideScale=Math.min(4,sideScale+.25);render();},plus);
      action(bar,'Zum Bearbeiten wechseln',()=>openEditor(r,sidePage),'M3 8h18l-4-4M21 16H3l4 4');
      action(bar,'Ansicht schließen',()=>showSide(null),cross);
      function render(){
        const d=r.body,p=d.pages[sidePage],area=areaOf(d,p);
        content.innerHTML=isDocument(d)?svgRoot([0,0,754,layout(p.items[0]).h+48],group(24,24,layout(p.items[0]).svg)):
          svgRoot(area,paper(p,d.paper,'Side',area)+p.items.map(shape).join(''));
        content.firstChild.style.width=sideScale*100+'%';content.scrollTop=0;content.scrollLeft=0;
      }
      render();
    }
    showTabs();if(!isDocument(doc()))fit();
  }


  // Old pages have an implicit key until the first structural edit.
  const pageKey=(p,i)=>p.pageKey??'original-'+i;
  function linkedPage(d){
    if(!target?.task)return;
    const i=d.pages.findIndex(p=>p.taskLinks?.some(l=>sameLink(l,target)));
    if(i>=0)return i;
  }
  function linksPanel(){
    const p=pg(), here=pageKey(p,page);
    popup('Verknüpfungen · '+(isDocument(doc())?'Textdokument':'Seite '+(page+1)));
    const tasks=viewApp.tasks.filter(t=>!t.deletedAt&&taskLink(t.id));
    const docs=[...notes.values()].filter(r=>allowed(r)&&!r.foreign);
    const refreshLinks=()=>{save(current);showTabs();linksPanel();};
    function entry(label,visit,items,item){
      const row=el('div');row.className='nb-row';body.append(row);
      action(row,label,visit).disabled=!visit;
      if(items&&!current.foreign)action(row,'Verknüpfung entfernen',()=>{
        checkpoint();items.splice(items.indexOf(item),1);refreshLinks();
      },cross);
    }
    function taskEntry(l,items){
      const task=tasks.find(t=>sameLink(taskLink(t.id),l));
      entry(task?'Aufgabe · '+task.title:'Aufgabe nicht verfügbar',task&&(()=>{
        panel.close();closeEditor();if(editor.open)return;
        if(related.open)related.close();
        if(!document.getElementById('task-options').open)views.editor.openTask(task.id);
      }),items,l);
    }
    if(doc().link?.task)taskEntry(doc().link);
    for(const l of p.taskLinks||[])taskEntry(l,p.taskLinks);
    for(const l of p.refs||[]){
      const r=docs.find(n=>n.id===l.id),i=r?.body.pages.findIndex((a,k)=>pageKey(a,k)===l.page);
      const ok=r&&i>=0;
      entry(ok?describe(r.body)+(isDocument(r.body)?'':' · S. '+(i+1)):'Ziel nicht verfügbar',
        ok&&(()=>{panel.close();openEditor(r,i);}),p.refs,l);
    }
    for(const r of docs)r.body.pages.forEach((a,i)=>{
      if(a.refs?.some(l=>l.id===current.id&&l.page===here))
        entry('Zurück · '+describe(r.body)+' · S. '+(i+1),()=>{panel.close();openEditor(r,i);});
    });
    if(!body.children.length)body.append(el('p','Noch keine Verknüpfungen.'));
    if(current.foreign)return;
    function choose(label,entries){
      const select=el('select');select.setAttribute('aria-label',label);
      select.append(new Option(label,''),...entries.map((name,i)=>new Option(name,String(i))));
      body.append(select);return select;
    }
    const available=tasks.filter(t=>!p.taskLinks?.some(l=>sameLink(l,taskLink(t.id))));
    const task=choose('Aufgabe wählen',available.map(t=>[t.project,t.title].filter(Boolean).join(' · ')));
    const list=docs.filter(r=>r!==current||r.body.pages.length>1);
    const note=choose('Notiz wählen',list.map(r=>describe(r.body)));
    const dest=choose('Zielseite',[]);dest.hidden=true;
    note.onchange=()=>{
      if(note.value!=='')task.value='';
      const r=list[note.value];dest.hidden=!r||isDocument(r.body);
      dest.replaceChildren(...(r?.body.pages||[]).map((a,i)=>new Option('Seite '+(i+1),i)));
    };
    task.onchange=()=>{note.value='';note.onchange();};
    if(current.share)body.append(el('p','Mitglieder sehen die Verknüpfung. Das Ziel bleibt separat geschützt.'));
    action(body,'Verknüpfen',()=>{
      if(task.value!==''){
        const l=taskLink(available[task.value].id);if(!l)return;
        checkpoint();(p.taskLinks??=[]).push({task:l.task,space:l.space,project:l.project});
      }else if(note.value!==''){
        const r=list[note.value],i=+dest.value;
        if(notes.get(r.id)!==r||!allowed(r))return linksPanel();
        const key=pageKey(r.body.pages[i],i);
        if(r===current&&key===here)return alert('Bitte eine andere Seite wählen.');
        if(p.refs?.some(l=>l.id===r.id&&l.page===key))return;
        checkpoint();(p.refs??=[]).push({id:r.id,page:key});
      }else return alert('Bitte eine Aufgabe oder Notiz wählen.');
      refreshLinks();
    }).className='nb-main';
  }


  // A shape is ordinary pressure-neutral ink, so the existing lasso and exports work unchanged.
  const lengthOf=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const xy=(x,y)=>[Math.round(x*100)/100,Math.round(y*100)/100,.5];
  function corners(path,tolerance,depth=0){
    const a=path[0],b=path.at(-1),w=b[0]-a[0],h=b[1]-a[1];
    let best=tolerance,cut=0;
    for(let i=1;i<path.length-1;i++){
      const [x,y]=path[i],t=clamp(((x-a[0])*w+(y-a[1])*h)/(w*w+h*h||1),0,1);
      const d=Math.hypot(x-a[0]-t*w,y-a[1]-t*h);
      if(d>best){best=d;cut=i;}
    }
    return cut&&depth<8?[...corners(path.slice(0,cut+1),tolerance,depth+1).slice(0,-1),
      ...corners(path.slice(cut),tolerance,depth+1)]:[a,b];
  }
  function geometry(points,kind){
    const [x,y]=points[0],[u,v]=points.at(-1);
    let left=x,top=y,right=u,bottom=v;
    if(kind==='auto'){
      for(const [a,b] of points){left=Math.min(left,a);top=Math.min(top,b);right=Math.max(right,a);bottom=Math.max(bottom,b);}
      const span=Math.hypot(right-left,bottom-top);
      if(span*zoom<20)return;
      if(lengthOf(points[0],points.at(-1))>span*.24){
        if(corners(points,span*.075).length!==2)return;
        kind='line';
      }else{
        if(Math.min(right-left,bottom-top)<span*.16)return;
        const poly=corners([...points,points[0]],span*.055).slice(0,-1);
        if(poly.length>3){
          const a=poly.at(-1),b=poly[1];
          if(corners([a,poly[0],b],span*.07).length===2)poly.shift();
        }
        if(poly.length===3)return [...poly,poly[0]].map(p=>xy(...p));
        if(poly.length===4)kind='rect';
        else {
          const err=points.reduce((s,[a,b])=>s+Math.abs(Math.hypot(2*(a-left)/(right-left)-1,2*(b-top)/(bottom-top)-1)-1),0);
          if(err/points.length>.17)return;
          kind='oval';
        }
      }
    }
    if(kind==='line'||kind==='ruler'){
      const angle=Math.atan2(v-y,u-x),len=Math.hypot(u-x,v-y);
      const step=Math.PI/12,near=Math.round(angle/step)*step;
      const theta=kind==='ruler'||Math.abs(near-angle)<.065?near:angle;
      return [xy(x,y),xy(x+len*Math.cos(theta),y+len*Math.sin(theta))];
    }
    const w=right-left,h=bottom-top;
    if(kind==='oval')return Array.from({length:97},(_,i)=>xy(left+w*(1+Math.cos(i*Math.PI/48))/2,top+h*(1+Math.sin(i*Math.PI/48))/2));
    if(kind==='triangle')return [xy(left,bottom),xy(left+w/2,top),xy(right,bottom),xy(left,bottom)];
    return [xy(left,top),xy(right,top),xy(right,bottom),xy(left,bottom),xy(left,top)];
  }
  let shapeTimer;
  function shapePreview(g){
    clearTimeout(shapeTimer);
    if(!g.form||g.item.points.length<2)return;
    const apply=()=>{
      if(gesture!==g)return;
      const points=geometry(g.item.points,g.form);
      g.fitted=points?{...g.item,points}:null;
      if(!frame)frame=requestAnimationFrame(preview);
    };
    g.fitted=null;
    if(g.form==='auto')shapeTimer=setTimeout(apply,480);else apply();
  }
  const geo=el('select');geo.id='nb-geometry';geo.setAttribute('aria-label','Zeichenmodus');
  for(const [key,name] of [['auto','Autoform'],['free','Freihand'],['ruler','Lineal · 15°'],['line','Linie'],['rect','Rechteck'],['oval','Ellipse'],['triangle','Dreieck'],['cut','Teilradierer']])geo.add(new Option(name,key));
  geo.title='Autoform · Am Ende des Strichs kurz halten. Das Lineal rastet alle 15° ein.';
  geo.onchange=()=>setTool(geo.value==='cut'?'eraser':'pen');
  $('pen').after(geo);
  function rulerLabel(g){
    if(g.form!=='ruler'||!g.fitted)return '';
    const [a,b]=g.fitted.points;
    const degrees=Math.round(Math.atan2(a[1]-b[1],b[0]-a[0])*180/Math.PI);
    return '<text x="'+a[0]+'" y="'+(a[1]-12/zoom)+'" font-size="'+14/zoom+'" fill="#214cca">'+degrees+'° · '+Math.round(lengthOf(a,b))+' px</text>';
  }
  // Clip each segment to the outside of the eraser circle. Never mutate undo snapshots.
  function cutStroke(i,pt){
    if(!hitInk(i,pt))return [i];
    const x=pt[0]-i.x,y=pt[1]-i.y,r=9/zoom+i.width*.6;
    if(i.points.length===1)return [];
    const result=[];let run=null;
    for(let k=1;k<i.points.length;k++){
      const a=i.points[k-1],b=i.points[k],u=b[0]-a[0],v=b[1]-a[1],len=u*u+v*v;
      if(!len)continue;
      const t=((x-a[0])*u+(y-a[1])*v)/len;
      const h2=(r*r-(x-a[0]-u*t)**2-(y-a[1]-v*t)**2)/len;
      const start=h2>0?clamp(t-Math.sqrt(h2),0,1):1,end=h2>0?clamp(t+Math.sqrt(h2),0,1):1;
      const at=s=>a.map((n,j)=>n+(b[j]-n)*s);
      if(start>0){
        if(!run){run=[a];result.push({...i,points:run});}
        run.push(at(start));
      }
      if(end>start)run=null;
      if(end<1&&end>start){run=[at(end),b];result.push({...i,points:run});}
    }
    return result;
  }


  const gridIcon='M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z';
  function overview(){
    finishType();popup('Seitenübersicht');panel.classList.add('wide');
    const grid=section('thumbs',body);
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        const b=entry.target,i=Number(b.dataset.page),p=doc().pages[i];
        observer.unobserve(b);
        if(!p||!panel.open)continue;
        b.firstChild.innerHTML=svgRoot([0,0,p.w,p.h],paper(p,doc().paper,'thumb'+i,[0,0,p.w,p.h])+p.items.map(shape).join(''));
      }
    },{root:panel,rootMargin:'200px'});
    panel.addEventListener('close',()=>{observer.disconnect();panel.classList.remove('wide');},{once:true});
    for(const [i,p] of doc().pages.entries()){
      const card=el('div');grid.append(card);
      const b=action(card,'Seite '+(i+1),()=>{panel.close();go(i);});
      b.dataset.page=i;b.setAttribute('aria-pressed',String(i===page));
      b.replaceChildren(el('span'),el('strong',(i+1)+(p.background?' · PDF':'')));
      observer.observe(b);
      if(!current.foreign){
        const move=(j)=>{go(i);changePage('move',j);panel.close();};
        action(card,'Seite nach vorn',()=>move(i-1),'M15 5l-7 7 7 7').disabled=!i;
        action(card,'Seite nach hinten',()=>move(i+1),'M9 5l7 7-7 7').disabled=i===doc().pages.length-1;
      }
    }
    grid.children[page]?.scrollIntoView({block:'nearest'});
  }
  $('pages').before(action(main,'Seitenübersicht',overview,gridIcon));
  $('pages').previousSibling.id='nb-overview';
  const pdfBar=section('pdf-bar',main,'nb-row');pad.before(pdfBar);pdfBar.hidden=true;
  const textLayer=section('layer',pad);
  const pdfButton=action(main,'PDF-Text suchen und auswählen',()=>togglePDF(pdfBar.hidden),'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0');
  pdfButton.id='nb-pdf-text';$('overview').after(pdfButton);
  const findPDF=el('input');findPDF.type='search';findPDF.placeholder='Im PDF suchen';findPDF.setAttribute('aria-label',findPDF.placeholder);
  const matches=el('small');pdfBar.append(findPDF,matches);
  let hits=[],cursor=-1,foundRange=null;
  function clearTextSelection(){
    foundRange=null;pdfBar.hidden=true;pad.classList.remove('select-text');textLayer.replaceChildren();findPDF.value='';matches.textContent='';
    pdfButton.setAttribute('aria-pressed','false');hits=[];cursor=-1;
  }
  function togglePDF(show){
    if(!show){clearTextSelection();return;}
    finishType();pdfBar.hidden=false;pdfButton.setAttribute('aria-pressed','true');pad.classList.add('select-text');
    if(!pg().pdfText?.length)go(doc().pages.findIndex(p=>p.pdfText?.length));
    renderLayer();findPDF.focus();
  }
  function renderLayer(){
    textLayer.replaceChildren();foundRange=null;
    if(pdfBar.hidden)return;
    for(const [str,x,y,w,h,angle] of pg().pdfText||[]){
      const span=el('span',str);
      Object.assign(span.style,{left:x+'px',top:y+'px',fontSize:h+'px',
        transform:'rotate('+angle+'rad) translateY(-80%) scaleX('+w/(metrics(str,h)||1)+')'});
      textLayer.append(span);
    }
    textLayer.style.transform=sheet.style.transform;
  }
  function jumpHit(by){
    if(!hits.length)return;
    cursor=(cursor+by+hits.length)%hits.length;
    const {index,parts}=hits[cursor];if(page!==index)go(index);
    const ranges=parts.map(([k,a,b])=>{
      const range=document.createRange(),node=textLayer.children[k].firstChild;
      range.setStart(node,a);range.setEnd(node,b);return range;
    });
    const [x,y]=pg().pdfText[parts[0][0]].slice(1);
    dx=pad.clientWidth*.2-x*zoom;dy=pad.clientHeight*.35-y*zoom;position();
    const range=ranges[0],last=ranges.at(-1);range.setEnd(last.endContainer,last.endOffset);
    foundRange=range;
    textLayer.querySelectorAll('i').forEach(e=>e.remove());
    const box=sheet.getBoundingClientRect();
    for(const rect of range.getClientRects()){
      const marker=el('i');marker.className='nb-hit';
      Object.assign(marker.style,{left:(rect.left-box.left)/zoom+'px',top:(rect.top-box.top)/zoom+'px',
        width:rect.width/zoom+'px',height:rect.height/zoom+'px'});
      textLayer.append(marker);
    }
    matches.textContent=(cursor+1)+' / '+hits.length;
  }
  function searchPDF(){
    const query=findPDF.value.trim().toLowerCase();hits=[];cursor=-1;
    foundRange=null;textLayer.querySelectorAll('i').forEach(e=>e.remove());matches.textContent='';
    if(!query)return;
    for(const [index,p] of doc().pages.entries()){
      if(!p.pdfText)continue;
      let s='';const starts=[];
      for(const [str] of p.pdfText){
        if(s&&!/\s$/.test(s)&&!/^\s/.test(str))s+=' ';
        starts.push(s.length);s+=str.toLowerCase();
      }
      let k=0;
      for(let pos=s.indexOf(query);pos>=0&&hits.length<5000;pos=s.indexOf(query,pos+query.length)){
        while(k+1<starts.length&&starts[k+1]<=pos)k++;
        const parts=[];
        for(let j=k;j<starts.length&&starts[j]<pos+query.length;j++){
          const a=Math.max(0,pos-starts[j]),b=Math.min(p.pdfText[j][0].length,pos+query.length-starts[j]);
          if(b>a)parts.push([j,a,b]);
        }
        if(parts.length)hits.push({index,parts});
      }
    }
    if(!hits.length)matches.textContent='Kein Treffer';else jumpHit(1);
  }
  findPDF.oninput=searchPDF;
  findPDF.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();jumpHit(e.shiftKey?-1:1);}};
  action(pdfBar,'Voriger Treffer',()=>jumpHit(-1),'M5 15l7-7 7 7');
  action(pdfBar,'Nächster Treffer',()=>jumpHit(1),'M5 9l7 7 7-7');
  const markPDF=action(pdfBar,'Markieren',()=>{
    const s=getSelection(),manual=s.rangeCount&&!s.isCollapsed&&textLayer.contains(s.anchorNode)&&textLayer.contains(s.focusNode);
    const range=manual?s.getRangeAt(0):foundRange;
    if(current.foreign||!range){
      report('Zuerst PDF-Text auswählen.',true);return;
    }
    const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
    if(!rects.length)return;
    const box=sheet.getBoundingClientRect();checkpoint();
    for(const r of rects){
      const x=(r.left-box.left)/zoom,y=(r.top-box.top)/zoom,w=r.width/zoom,h=r.height/zoom;
      const vertical=h>w*2,thickness=Math.min(100,(vertical?w:h)*.82);
      const a=vertical?xy(x+w/2,y+thickness*.4):xy(x+Math.min(w/2,thickness*.35),y+h/2);
      const b=vertical?xy(x+w/2,y+h-thickness*.4):xy(x+w-Math.min(w/2,thickness*.35),y+h/2);
      pg().items.push({kind:'ink',marker:true,color:markerColor,width:thickness,x:0,y:0,points:[a,b]});
    }
    s.removeAllRanges();changed();
  });
  markPDF.onmousedown=e=>e.preventDefault();
  action(pdfBar,'Textauswahl schließen',()=>togglePDF(false),cross);
  async function extractPDF(lib,source,scale){
    const viewport=source.getViewport({scale}),content=await source.getTextContent(),runs=[];
    for(const item of content.items){
      if(!item.str?.trim())continue;
      const [a,b,c,d,x,y]=lib.Util.transform(viewport.transform,item.transform);
      const h=Math.hypot(c,d),w=item.width*scale;
      if(h>0&&w>0)runs.push([item.str,...[x,y,w,h,Math.atan2(b,a)].map(n=>Math.round(n*10000)/10000)]);
    }
    return runs;
  }


  // Live editing and Markdown share one source. Never insert document HTML into the DOM.
  let liveMode=false;
  const newText=()=>({...markdownNote('',''),liveEdit:true});
  const rich=section('rich',$('type'));$('content').after(rich);
  rich.contentEditable='true';rich.setAttribute('role','textbox');rich.setAttribute('aria-multiline','true');
  rich.setAttribute('aria-label','Formatierter Text');rich.spellcheck=true;rich.hidden=true;
  const toolbar=section('format',$('type'),'nb-row');$('markup').before(toolbar);toolbar.hidden=true;
  const modeButton=action($('text-footer'),'Live',()=>{
    if(current.foreign)return;
    doc().liveEdit=!liveMode;
    setLive(doc().liveEdit);save(current);
  });
  modeButton.id='nb-live-toggle';$('preview-toggle').before(modeButton);
  // Only a small, explicit vocabulary of formatting is interpreted.
  const formats=/(\$[^$\n]+\$|\*\*|\*|~~|<u>|<\/u>|<mark>|<\/mark>|<font size="[2-5]">|<font color="#[0-9a-f]{6}">|<\/font>)/gi;
  function showRich(source){
    const frag=document.createDocumentFragment();
    for(let line of source.replace(/\r/g,'').split('\n')){
      const align=line.match(/^<p align="(center|right|left)">(.*)<\/p>$/);
      if(align)line=align[2];
      const title=line.match(/^(#{1,4}) /);
      if(title)line=line.slice(title[0].length);
      const block=el(title?'h'+title[1].length:'div');frag.append(block);
      if(align)block.style.textAlign=align[1];
      let bold=false,italic=false,under=false,strike=false,mark=false,color='',fontSize='';const fontStack=[];
      const tokens=line.split(formats);
      const unmatched=new Set();
      for(const tag of ['*','**','~~']){
        const positions=tokens.flatMap((s,i)=>s===tag?[i]:[]);
        if(positions.length%2)unmatched.add(positions.at(-1));
      }
      for(const [idx,token] of tokens.entries()){
        if(unmatched.has(idx)){block.append(document.createTextNode(token));continue;}
        if(!token)continue;
        if(token==='**'){bold=!bold;continue;}
        if(token==='*'){italic=!italic;continue;}
        if(token==='~~'){strike=!strike;continue;}
        if(token==='<u>'||token==='</u>'){under=token==='<u>';continue;}
        if(token==='<mark>'||token==='</mark>'){mark=token==='<mark>';continue;}
        if(/^<font (?:size="[2-5]"|color="#[a-f0-9]{6}")>$/i.test(token)){
          fontStack.push([color,fontSize]);
          if(token.startsWith('<font size'))fontSize=token[12];else color=token.slice(13,20);
          continue;
        }
        if(token==='</font>'&&fontStack.length){[color,fontSize]=fontStack.pop();continue;}
        let node=document.createTextNode(token);
        for(const [on,tag] of [[italic,'i'],[bold,'b'],[under,'u'],[strike,'s'],[mark,'mark'],[color||fontSize,'font']]){
          if(on){const wrap=el(tag);wrap.append(node);node=wrap;if(tag==='font'){if(color)wrap.color=color;if(fontSize)wrap.size=fontSize;}}
        }
        block.append(node);
      }
      if(!block.firstChild)block.append(el('br'));
    }
    rich.replaceChildren(frag);
  }
  function richSource(node){
    if(node.nodeType===3)return node.data.replace(/\u00a0/g,' ');
    if(node.tagName==='BR')return node.nextSibling?'\n':'';
    let value='',lastBlock=false;
    for(const child of node.childNodes){
      const block=/^(DIV|P|H[1-4])$/.test(child.tagName);
      if(child.previousSibling&&(block||lastBlock))value+='\n';
      value+=richSource(child);lastBlock=block;
    }
    if(!value||node===rich)return value;
    const tag=node.tagName,style=node.style;
    if(tag==='I'||tag==='EM'||style.fontStyle==='italic')value='*'+value+'*';
    if(tag==='B'||tag==='STRONG'||style.fontWeight==='bold'||+style.fontWeight>=600)value='**'+value+'**';
    if(tag==='U'||style.textDecoration.includes('underline'))value='<u>'+value+'</u>';
    if(tag==='S'||tag==='STRIKE'||style.textDecoration.includes('line-through'))value='~~'+value+'~~';
    if(tag==='MARK'||style.backgroundColor&&style.backgroundColor!=='transparent')value='<mark>'+value+'</mark>';
    if(tag==='FONT'&&/^[2-5]$/.test(node.size))value='<font size="'+node.size+'">'+value+'</font>';
    const color=node.getAttribute('color')||style.color;
    if(color){
      measure.fillStyle='#202737';measure.fillStyle=color;
      if(/^#[\da-f]{6}$/i.test(measure.fillStyle))value='<font color="'+measure.fillStyle+'">'+value+'</font>';
    }
    if(/^H[1-4]$/.test(tag))value='#'.repeat(+tag[1])+' '+value;
    const align=style.textAlign||node.align;
    if(align==='center'||align==='right')value='<p align="'+align+'">'+value+'</p>';
    return value;
  }
  function setLive(on,focus=true){
    liveMode=!!on&&!current.foreign;
    const src=$('content');
    modeButton.hidden=!!current.foreign;modeButton.textContent=liveMode?'Markdown':'Live';
    src.hidden=liveMode;$('markup').hidden=liveMode||!!current.foreign;
    rich.hidden=toolbar.hidden=!liveMode;
    if(liveMode)showRich(src.value);
    else rich.replaceChildren();
    if(focus){(liveMode?rich:src).focus({preventScroll:true});showCounts();}
  }
  rich.oninput=()=>{
    if(!current||current.foreign||!liveMode||!isDocument(doc()))return;
    $('content').value=richSource(rich);
    $('content').dispatchEvent(new Event('input'));
  };
  rich.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));};
  rich.ondrop=e=>e.preventDefault();
  let caret=null;
  document.addEventListener('selectionchange',()=>{
    const s=getSelection();
    if(!liveMode||!s.rangeCount||!rich.contains(s.anchorNode)||!rich.contains(s.focusNode))return;
    caret=s.getRangeAt(0).cloneRange();
    for(const b of toolbar.querySelectorAll('[data-cmd]'))b.setAttribute('aria-pressed',String(document.queryCommandState(b.dataset.cmd)));
  });
  function command(cmd,value){
    if(!liveMode||current.foreign)return;
    const selection=getSelection();
    const saved=selection.rangeCount&&rich.contains(selection.anchorNode)&&rich.contains(selection.focusNode)?
      selection.getRangeAt(0).cloneRange():caret;
    rich.focus({preventScroll:true});
    if(saved&&rich.contains(saved.commonAncestorContainer)){
      const s=getSelection();s.removeAllRanges();s.addRange(saved);
    }
    document.execCommand(cmd,false,value);
    if(richSource(rich)!==$('content').value)rich.oninput();
  }
  const blockType=el('select');blockType.id='nb-paragraph';blockType.setAttribute('aria-label','Absatzformat');
  for(const [id,title] of [['div','Absatz'],['h1','Titel'],['h2','Überschrift'],['h3','Untertitel']])blockType.add(new Option(title,id));
  blockType.onchange=()=>{command('formatBlock',blockType.value);blockType.value='div';};toolbar.append(blockType);
  for(const [cmd,label,glyph,val] of [
    ['bold','Fett','F'],['italic','Kursiv','K'],['underline','Unterstreichen','U'],['strikeThrough','Durchstreichen','S'],
    ['hiliteColor','Hervorheben','Ab','#ffed95'],['justifyLeft','Linksbündig','M4 5h16M4 10h10M4 15h16M4 20h10'],
    ['justifyCenter','Zentrieren','M4 5h16M7 10h10M4 15h16M7 20h10'],['justifyRight','Rechtsbündig','M4 5h16M10 10h10M4 15h16M10 20h10'],
    ['insertText','Aufzählung','•','- '],['insertText','Kontrollkästchen','☐','☐ '],
    ['undo','Rückgängig','M8 5L3 10l5 5M3 10h11q7 0 6 9'],['redo','Wiederholen','M16 5l5 5-5 5m5-5H10q-7 0-6 9']
  ]){
    const b=action(toolbar,label,()=>command(cmd,val),glyph.startsWith('M')?glyph:'');
    if(!glyph.startsWith('M'))b.textContent=glyph;
    if(!['insertText','undo','redo','hiliteColor'].includes(cmd))b.dataset.cmd=cmd;
    b.onmousedown=e=>e.preventDefault();
  }
  const sizes=el('select');sizes.setAttribute('aria-label','Schriftgröße');
  for(const [id,title] of [['','Größe'],['2','Klein'],['3','Normal'],['4','Groß'],['5','Sehr groß']])sizes.add(new Option(title,id));
  sizes.onchange=()=>{if(sizes.value)command('fontSize',sizes.value);sizes.value='';};
  blockType.after(sizes);
  const ink=el('input');ink.type='color';ink.value='#3157d5';ink.setAttribute('aria-label','Textfarbe');
  ink.style.backgroundColor=ink.value;
  ink.oninput=()=>ink.style.backgroundColor=ink.value;
  ink.onchange=()=>command('foreColor',ink.value);toolbar.querySelector('[aria-label="Hervorheben"]').after(ink);

  function projectLibrary(key, name, write, type, show) {
    const link = {space:cloudLink?.fileId||'', project:key.replace(/^(id|name):/,''), label:name};
    projectUpdate = () => {
      const items = [...notes.values()].filter(r => !r.body.purged && !r.body.deletedAt && belongs(r, link));
      items.sort((a,b) => String(b.changed).localeCompare(String(a.changed)));
      show(items.map(r => ({
        title: describe(r.body) + (r.body.archived ? ' · Archiv' : ''),
        text: isDocument(r.body),
        open: () => openEditor(r)
      })));
    };
    write.onclick = () => start(fresh(), false, link);
    type.onclick = () => start(markdownNote('', ''), false, link);
    refresh();
    projectUpdate();
    return () => { projectUpdate = null; };
  }
  return {refresh,forTask,forProject,create,projectLibrary};
}

// One delegated gesture layer for dynamic rows and dialogs. Native text and form actions stay intact.
function createContextActions() {
  const by = id => document.getElementById(id);
  const el = (tag, cls, label) => {
    const n = document.createElement(tag); n.className = cls;
    if (tag === 'button') n.type = 'button';
    if (label != null) n.textContent = label;
    return n;
  };
  const path = {
    more:'M5 12h.2M12 12h.2M19 12h.2', close:'M6 6l12 12M6 18L18 6', next:'M9 5l7 7-7 7',
    star:'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9L7.5 14 3 9.6l6.2-.9Z',
    back:'M20 12H4m7-7-7 7 7 7', add:'M4 12h16M12 4v16', done:'M4 12l5 5L20 6',
    date:'M4 5h16v16H4ZM8 3v4m8-4v4M4 10h16M8 14h1m3 0h1m3 0h1m-9 4h1m3 0h1',
    time:'M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 8v5l3 2M10 1h4',
    edit:'M4 16L17 3l4 4L8 20l-5 1ZM14 6l4 4', select:'M3 4h7v7H3Zm0 10h7v7H3Zm11 3 2 2 5-6M14 7h7',
    note:'M5 3h15v18H5ZM3 8h4m-4 4h4m-4 4h4M10 7h6', folder:'M3 5h7l3 3h8v12H3Z',
    trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
    copy:'M3 8h13v13H3ZM8 5V3h13v13h-2', up:'M12 21V4m-7 7 7-7 7 7',down:'M12 3v17m-7-7 7 7 7-7',
    share:'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 20v-1a7 5 0 0 1 14 0v1M18 5q5 3 0 6m1 4q3 1 3 5',
    stats:'M4 3v17h17M9 15V9m5 6V5m5 10v-3', grip:'M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1',
    play:'M6 4l14 8-14 8Z',pause:'M8 4v16M16 4v16',stop:'M5 5h14v14H5Z',list:'M3 6h18M3 12h18M3 18h18'
  };
  function icon(key) {
    const wrap=el('span','cx-icon'); wrap.setAttribute('aria-hidden','true');
    wrap.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(['grip','more'].includes(key)?3.4:1.75)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+(path[key]||path.list)+'"/></svg>';
    return wrap;
  }
  function button(label, symbol='more') {
    const b=el('button','cx-dot'); b.title=label;b.setAttribute('aria-label',label);
    b.append(icon(symbol));return b;
  }
  const builders=new WeakMap(), popup=el('dialog','cx-popup'), toast=el('div','cx-toast');
  popup.id='context-actions';toast.setAttribute('role','status');toast.hidden=true;
  const bar=el('div','cx-bar'), count=el('strong',''), finish=button('Auswahl beenden','close');
  bar.hidden=true;bar.setAttribute('role','region');bar.setAttribute('aria-label','Mehrfachauswahl');
  count.setAttribute('aria-live','polite');
  document.body.append(popup,toast,bar);
  let hold, shield, notice, origin, point, currentScope, history=[], blocked=false;
  const scope=()=>JSON.stringify([viewApp.editorDraftScope(),taskScope.active(),fileDocument?.id,activeView]);
  function say(message) {
    clearTimeout(notice);toast.textContent=message;toast.hidden=false;
    notice=setTimeout(()=>toast.hidden=true,3400);
  }
  const run=async fn=>{try {await fn();}catch(e){window.alert(e.message||'Die Aktion konnte nicht abgeschlossen werden.');}};
  function bind(node,build,keyboard=false) {
    node.dataset.cx=''; builders.set(node,build);
    if(keyboard) {node.tabIndex=0; node.setAttribute('aria-haspopup','dialog');}
  }
  function more(node,label,container=node) {
    const b=button('Aktionen für '+label); b.classList.add('cx-more');b.setAttribute('aria-haspopup','dialog');
    b.onclick=e=>{e.preventDefault();e.stopPropagation();open(node,b);};container.append(b);return b;
  }
  function close(focus=true) {
    if(popup.open)popup.close();
    if(focus && origin?.isConnected)origin.focus({preventScroll:true});
    history=[];origin=null;
  }
  function place() {
    if(!popup.open)return;
    const vp=window.visualViewport;
    const left=vp?.offsetLeft||0, top=vp?.offsetTop||0, w=vp?.width||innerWidth,h=vp?.height||innerHeight;
    const sheet=w<=560;
    popup.classList.toggle('cx-sheet',sheet);
    popup.style.maxHeight=Math.max(110,h-24)+'px';popup.style.maxWidth=Math.max(120,w-16)+'px';
    const x=sheet?(w-popup.offsetWidth)/2:Math.min(w-popup.offsetWidth-8,point.x);
    const y=sheet?h-popup.offsetHeight-8:Math.min(h-popup.offsetHeight-8,point.y);
    popup.style.left=(left+Math.max(8,x))+'px';popup.style.top=(top+Math.max(8,y))+'px';
  }
  const back=()=>{if(history.length<2)return close(); history.pop();render();};
  function render() {
    const [title,entries,extra]=history.at(-1),header=el('div','cx-head'), list=el('div','cx-list');
    const cancel=button('Schließen','close');cancel.onclick=()=>close();
    if(history.length>1){const b=button('Zurück','back');b.onclick=back;header.append(b);}
    header.append(el('strong','',title),cancel);popup.setAttribute('aria-label',title);
    popup.replaceChildren(header);
    if(extra)popup.append(el('div','cx-hint',extra));
    popup.append(list);
    for(const entry of entries.filter(Boolean)) {
      const [label,action,symbol]=entry, group=Array.isArray(action);
      const b=el('button','cx-command'+(symbol==='trash'?' cx-danger':''));
      b.append(icon(symbol),el('span','',label));
      if(group)b.append(icon('next'));
      b.onclick=()=>{
        if(scope()!==currentScope){close();say('Ansicht geändert. Bitte erneut auswählen.');return;}
        if(group){history.push([label,action]);render();return;}
        close();run(action);
      };
      list.append(b);
    }
    if(!popup.open)popup.showModal();
    popup.scrollTop=0;place();list.firstElementChild?.focus({preventScroll:true});
  }
  function open(node,from=node,p) {
    if(blocked || popup.open || !node?.isConnected)return false;
    try {
      const spec=builders.get(node)?.(p);
      if(!spec?.[1]?.some(Boolean))return false;
      const r=from.getBoundingClientRect(); origin=from;point=p||{x:r.left,y:r.bottom};
      currentScope=scope();history=[spec];render();return true;
    } catch(e){say(e.message);return false;}
  }
  popup.oncancel=e=>{e.preventDefault();close();};
  popup.onclick=e=>{if(e.target===popup){const r=popup.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}};
  popup.onkeydown=e=>{
    const a=[...popup.querySelectorAll('.cx-command')],i=a.indexOf(e.target);
    if(e.key==='ArrowLeft'){e.preventDefault();back();return;}
    if(e.key==='ArrowRight'&&e.target.children.length===3&&i>=0){e.preventDefault();e.target.click();return;}
    const idx={Home:0,End:a.length-1,ArrowDown:(i+1)%a.length,ArrowUp:i<=0?a.length-1:i-1}[e.key];
    if(Number.isInteger(idx)){e.preventDefault();a[idx]?.focus();}
  };
  window.addEventListener('resize',place);
  window.visualViewport?.addEventListener('resize',place);
  const denied='input,textarea,select,a,[contenteditable=true],.project-drag-handle,.week-task-drag-handle,.cx-grip,.cx-dot,.quick-subtasks>summary,.tree-toggle,.nb-trash,.trash-row details,.time-notes';
  function target(e) {
    const t=e.target, node=t.closest?.('[data-cx]');
    if(!node||popup.open||t.closest(denied)||node.matches(':disabled'))return;
    const child=t.closest('button');
    if(child&&node.contains(child)&&child!==node&&!child.matches('.task-open,.nb-open,[data-cx-main]'))return;
    return node;
  }
  const stop=()=>{clearTimeout(hold?.timer);hold=null;};
  const guard=(node,x,y)=>{shield={node,x,y,until:performance.now()+850};};
  const xy=e=>({x:e.clientX,y:e.clientY});
  document.addEventListener('contextmenu',e=>{
    if(popup.open){if(shield||popup.contains(e.target))e.preventDefault();return;}
    const n=target(e);if(!n)return;
    stop();
    if(open(n,e.target.closest('button')||n,e.clientX||e.clientY?xy(e):null)) {
      e.preventDefault();e.stopPropagation();guard(n,e.clientX,e.clientY);
    }
  },true);
  document.addEventListener('pointerdown',e=>{
    stop();shield=null;
    if(!e.isPrimary || e.button!==0 || e.pointerType!=='touch')return;
    const node=target(e);if(!node)return;
    const pos=xy(e),from=e.target.closest('button')||node;
    hold={...pos,id:e.pointerId,timer:setTimeout(()=>{
      stop(); if(open(node,from,pos))guard(node,pos.x,pos.y);
    },500)};
  },true);
  document.addEventListener('pointermove',e=>{
    if(hold&&e.pointerId===hold.id&&Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>9)stop();
  },true);
  for(const name of ['pointerup','pointercancel','lostpointercapture','scroll','visibilitychange'])document.addEventListener(name,stop,true);
  window.addEventListener('blur',stop);
  window.addEventListener('hashchange',()=>{toast.hidden=true;if(popup.open)close(false);});
  document.addEventListener('click',e=>{
    if(shield&&performance.now()<shield.until&&e.detail&&(shield.node.contains(e.target)||Math.hypot(e.clientX-shield.x,e.clientY-shield.y)<28)){
      e.preventDefault();e.stopImmediatePropagation();shield=null;return;
    }
    const row=e.target.closest?.('[data-cx-task]');
    if(selected&&row&&!e.target.closest('.cx-more')){
      e.preventDefault();e.stopImmediatePropagation();toggle(row.dataset.cxTask);
    }
  },true);
  document.addEventListener('keydown',e=>{
    if(popup.open)return;
    if(e.key==='Escape'&&selected&&!document.querySelector('dialog:modal')){e.preventDefault();end();return;}
    if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'){
      const node=target(e);if(node&&open(node,e.target)){e.preventDefault();e.stopPropagation();}
    }
  },true);
  function ask(title, label, type, value='', options=[], hint='',attrs={}) {
    return new Promise(resolve=>{
      const dlg=el('dialog','cx-form'),form=el('form',''),tag=el('label','',label);
      const field=el(type==='select'?'select':'input','');
      if(type==='select')for(const [v,t] of options)field.add(new Option(t,v));else field.type=type;
      Object.assign(field,attrs);field.value=value;
      const cancel=el('button','button','Abbrechen'),submit=el('button','button button-primary','Übernehmen');
      submit.type='submit';cancel.onclick=()=>dlg.close();
      tag.append(field);form.append(el('h2','',title),tag);
      if(hint)form.append(el('p','',hint));
      const row=el('div','');row.append(cancel,submit);form.append(row);dlg.append(form);document.body.append(dlg);
      let result=null;const before=scope();
      form.onsubmit=e=>{e.preventDefault();result=field.value;dlg.close();};
      dlg.setAttribute('aria-label',title);
      dlg.onclose=()=>{dlg.remove();resolve(scope()===before?result:null);};
      dlg.showModal();field.focus();if(type==='text')field.select();
    });
  }


  let selected=null, selectionScope;
  function writable() {
    if(!tasksLoaded||!canChangeFile()||trackerDraftPending()||quickSubtaskSaving||cloudBusy||cloudSyncBusy)throw Error('Bearbeitung pausiert. Bitte laufenden Speichervorgang oder Entwurf zuerst abschließen.');
  }
  function snap(id) {
    const raw=displayTaskRecord(id), other=taskScope.remote(id);
    if(!raw||raw.deletedAt)throw Error('Die Aufgabe ist nicht mehr verfügbar.');
    return {id,before:structuredClone(raw),source:other?.space.id||'',context:scope()};
  }
  function check(item) {
    if(scope()!==item.context||(taskScope.remote(item.id)?.space.id||'')!==item.source||!trackerMerge.equal(item.before,displayTaskRecord(item.id)))
      throw Error('„'+item.before.title+'“ wurde geändert. Bitte erneut auswählen.');
  }
  function end() {selected=null;sync();}
  function toggle(id) {
    if(!selected){selected=new Map();selectionScope=scope();}
    try {
      if(selected.has(id))selected.delete(id);else selected.set(id,snap(id));
      sync();
    } catch(e){say(e.message);}
  }
  function sync() {
    if(!selected&&bar.hidden)return;
    if(selected&&selectionScope!==scope())selected=null;
    bar.hidden=!selected;
    document.body.classList.toggle('cx-selecting',!!selected);
    count.textContent=(selected?.size||0)+' ausgewählt';
    for(const b of bar.querySelectorAll('.button'))b.disabled=!selected?.size;
    for(const row of document.querySelectorAll('[data-cx-task]')) {
      const active=!!selected?.has(row.dataset.cxTask);
      row.classList.toggle('cx-picked',active);
      const t=row.querySelector('.task-open');
      if(t){if(selected)t.setAttribute('aria-pressed',String(active));else t.removeAttribute('aria-pressed');}
    }
  }
  const dateAt=(d,n=0)=>{const a=d?new Date(d+'T12:00:00'):new Date();a.setDate(a.getDate()+n);return localDateKey(a);};
  const dayLabel=d=>new Date(d+'T12:00:00').toLocaleDateString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'});
  async function commit(items,op) {
    writable();items.forEach(check);
    const groups=new Map();
    for(const x of items){if(!groups.has(x.source))groups.set(x.source,[]);groups.get(x.source).push(x);}
    if(op.add&&items.length!==1)throw Error('Nur eine Aufgabe kann umgewandelt werden.');
    if(groups.size>1&&!confirm(items.length+' Aufgaben in '+groups.size+' Trackern ändern? Jeder Tracker wird einzeln gespeichert. Bei einem Fehler bleiben bereits gespeicherte Änderungen erhalten.'))return;
    savingTask=blocked=true;updateFileStatus();
    let saved=0;
    try {
      for(const rows of groups.values()){
        rows.forEach(check);
        const first=rows[0], expected=rows.map(i=>i.before),other=taskScope.remote(first.id);
        if(other)await taskScope.save(other.space,trackerFiles.changeSelection(other.space.doc,expected,op));
        else if(fileDocument){
          const next=trackerFiles.changeSelection(fileDocument,expected,op);
          await saveWorkingDraft(next);
          fileDocument=next;tasks=trackerFiles.toTasks(next);fileDirty=true;fileMessage='';
        }else{
          await taskStorage.changeSelection(expected,op,currentSemester());tasks=await taskStorage.load();
        }
        completionUndo=null;by('completion-feedback').hidden=true;
        saved+=rows.length;for(const item of rows)selected?.delete(item.id);
      }
      if(selected&&!selected.size)selected=null;
      say(saved===1?'Änderung gespeichert':saved+' Aufgaben aktualisiert');
      return true;
    } catch(error) {
      throw Error((saved?saved+' von '+items.length+' Aufgaben gespeichert. Übrige Auswahl prüfen. ':'')+error.message);
    } finally {
      savingTask=blocked=false;updateProjectOptions();refreshHomeTasks();sync();updateFileStatus();
    }
  }
  function status(items,value) {
    const changes=items.filter(i=>taskCompletion.isDone(i.before)!==value);
    if(!changes.length){say('Alle ausgewählten Aufgaben haben schon diesen Status.');return;}
    if(selected)return commit(items,{kind:'done',value});
    const item=items[0];writable();check(item);
    return completeTaskFromCard(item.id,{checked:value});
  }
  const nameOf=items=>items.length===1?'„'+items[0].before.title+'“':items.length+' Aufgaben';
  function trash(items) {
    if(confirm(nameOf(items)+' in den Papierkorb verschieben? Zeiten und Unteraufgaben bleiben erhalten.'))return commit(items,{kind:'trash'});
  }
  async function projectMove(items) {
    const first=items[0],doc=taskScope.remote(first.id)?.space.doc||fileDocument;
    if(items.some(i=>i.source!==first.source))throw Error('Bitte für den Projektwechsel nur Aufgaben aus einem Tracker auswählen.');
    if(doc?.sharedProjectId)throw Error('Im freigegebenen Bereich ist das Projekt fest vorgegeben.');
    const choices=taskScope.projectOptions(first.id).filter(([id])=>id!=='name:');
    const old=doc?first.before.projectId:first.before.project;
    const value=await ask('Projekt wechseln',nameOf(items),'select',old?(doc?'id:':'name:')+old:'',[['','Ohne Projekt'],...choices],
      cloudLink?'In einem geteilten Projekt werden auch Anmerkungen, Unteraufgaben und Zeiten für Mitglieder sichtbar.':'Der Tracker bleibt gleich.');
    if(value===null)return;
    const key=value.slice(doc?3:5);
    if(cloudLink&&!confirm('Projektzuordnung ändern? Je nach Projekt erhalten oder verlieren Mitglieder Zugriff auf die gesamte Aufgabe.'))return;
    await commit(items,{kind:'project',value:key});
  }
  async function schedule(items,kind,value) {
    const first=taskDetails.values(items[0].before);
    const hint=items.some(i=>i.before.repeatRule)?'Gilt nur für die gewählten Serientermine.':'';
    if(value===undefined)value=await ask(kind==='plan'?'Bearbeitung planen':'Frist ändern',nameOf(items),'date',items.length>1?'':kind==='plan'?first.plannedDate:first.dueDate,[],hint,{required:true});
    if(value===null)return;
    if(kind==='plan'&&value){
      const late=items.filter(i=>{const d=taskDetails.values(i.before).dueDate;return d&&d<value;});
      if(late.length&&!confirm('Die geplante Bearbeitung liegt bei '+late.length+' Aufgabe(n) nach der Frist. Trotzdem einplanen?'))return;
    }
    await commit(items,{kind,value});
  }
  function dates(items) {
    const plan=v=>schedule(items,'plan',v);
    return [['Für heute planen',()=>plan(dateAt()),'date'],['Für morgen planen',()=>plan(dateAt('',1)),'date'],
      ['Datum wählen …',()=>plan(),'date'],['Planung entfernen',()=>plan(''),'back'],
      ['Frist ändern …',()=>schedule(items,'due'),'edit'],['Frist entfernen',()=>schedule(items,'due',''),'back']];
  }
  function bulk() {
    const items=[...selected.values()];
    return [nameOf(items),[
      ['Termin ändern',dates(items),'date'],['Projekt wechseln …',()=>projectMove(items),'folder'],
      ['Erledigen',()=>status(items,true),'done'],['Wieder öffnen',()=>status(items,false),'back'],
      ['In den Papierkorb …',()=>trash(items),'trash']
    ],items.some(t=>t.before.repeatRule)?'Nur ausgewählte Serientermine':''];
  }
  const apply=el('button','button button-primary','Aktionen'),tomorrow=el('button','button','Morgen'),complete=el('button','button','Erledigen');
  bind(apply,bulk);apply.onclick=()=>open(apply);
  tomorrow.onclick=()=>run(()=>schedule([...selected.values()],'plan',dateAt('',1)));
  complete.onclick=()=>run(()=>status([...selected.values()],true));
  finish.onclick=end;bar.append(count,tomorrow,complete,apply,finish);


  const jump=hash=>{if(location.hash!=='#'+hash)location.hash=hash;updateView();};
  function onTimer(id,fn) {
    if(!timeTargets().some(t=>t.id===id))throw Error('Timer nicht mehr verfügbar.');
    views.timer.openForTask(id);fn?.();
  }
  async function clockAction(id,command) {
    writable();
    const all=timeTargets(), t=all.find(x=>x.id===id);
    if(!t||t.completed)throw Error('Diese Aufgabe kann nicht mehr gestartet werden.');
    const running=all.find(x=>x.id!==id&&x.timeTracking?.startedAt!=null);
    if(command==='start'&&running){
      if(!confirm('„'+running.title+'“ pausieren und zu „'+t.title+'“ wechseln?'))return;
      command='switch';
    }
    if(await changeTime(command,id,t.timeTracking?.mode||'standard')) {
      views.timer.selectTask(id);views.timer.render();
      say(command==='pause'?'Timer pausiert':command==='stop'?'Sitzung beendet':'Timer läuft · '+t.title);
    }
  }
  function clockButton(t) {
    const running=t.timeTracking?.startedAt!=null;
    const label=running?'Pausieren':timeTargets().some(x=>x.timeTracking?.startedAt!=null)?'Timer wechseln …':
      t.timeTracking?.elapsedMs?'Fortsetzen':t.timeTracking?.phase&&t.timeTracking.phase!=='focus'?'Pause starten':'Timer starten';
    return [label,()=>clockAction(t.id,running?'pause':'start'),running?'pause':'play'];
  }
  const noteAction=t=>['Aufgabennotizen',()=>views.notes.forTask(t.id,displayTaskRecord(t.id)?.description||''),'note'];
  const timeLog=id=>['Zeitprotokoll',()=>onTimer(id,()=>{const d=document.querySelector('.time-details');d.open=true;d.scrollIntoView({block:'nearest'}); }),'time'];
  function timer(id,mini=false) {
    const t=timeTargets().find(x=>x.id===id);if(!t)return;
    const s=t.timeTracking,active=s?.startedAt!=null, task=!!displayTaskRecord(id);
    return [t.title,[
      !t.completed&&clockButton(t),
      !t.completed&&(active||s?.elapsedMs||s?.rounds||s&&s.phase!=='focus')&&['Sitzung beenden',()=>clockAction(id,'stop'),'stop'],
      ['Aufgabe wechseln …',async()=>{
        const k=await ask('Timer wechseln','Aufgabe','select',id,timeTargets().filter(a=>!a.completed).map(a=>[a.id,a.title+(a.project?' · '+a.project:'')]),'Der bisherige Timer wird beim Start pausiert.');
        if(k!=null&&k!==id)await clockAction(k,'start');
      },'list'],
      task&&noteAction(t), timeLog(id),
      !active&&['Arbeitszeit bearbeiten …',()=>onTimer(id,()=>by('time-edit').click()),'edit'],
      !active&&!t.completed&&['Pomodoro einstellen …',async()=>{
        writable();
        if(s?.mode!=='pomodoro'){
          if((s?.elapsedMs||s?.rounds)&&!confirm('Zur Pomodoro-Zeiterfassung wechseln? Die Sitzung endet, die Arbeitszeit bleibt erhalten.'))return;
          if(!await changeTime('mode',id,'pomodoro'))return;
        }
        onTimer(id,()=>{const d=by('time-pomodoro-settings');d.open=true;d.scrollIntoView({block:'nearest'});});
      },'time'],
      mini&&['Mini-Timer ausblenden',()=>by('timer-visibility').click(),'down'],
      task&&['Aufgabe bearbeiten',()=>views.editor.openTask(id),'edit']
    ],t.project];
  }
  function newTask(opt={}) {
    writable();views.editor.newTask(opt);
  }
  function createMenu(opt={}) {
    return [['Aufgabe',()=>newTask(opt),'add'],['Vorlesung',()=>newTask({...opt,type:'lecture'}),'note'],
      ['Tutorium',()=>newTask({...opt,type:'tutorial'}),'list']];
  }
  function quick() {
    return ['Neu erstellen',[...createMenu(),
      ['Handschriftliche Notiz',()=>views.notes.create(false),'edit'],
      ['Textdokument',()=>views.notes.create(true),'note'],
      ['Freier Timer',async()=>{if(timeTargets()[0].timeTracking?.startedAt==null)await clockAction('','start');onTimer('');},'time']]];
  }
  function taskMenu(id) {
    if(selected)return ['Mehrfachauswahl',[[selected.has(id)?'Aus Auswahl entfernen':'Zur Auswahl hinzufügen',()=>toggle(id),'select'],
      selected.size&&['Auswahl bearbeiten',bulk()[1],'list'],['Auswahl beenden',end,'close']]];
    const t=viewApp.tasks.find(x=>x.id===id);if(!t||t.deletedAt)return;
    const one=snap(id),items=[one],today=activeView==='today',queued=today&&views.today.inQueue(id);
    const open=field=>{writable();check(one);views.editor.openTask(id);if(field&&!by('options-'+field)?.disabled)by('options-'+field)?.focus();};
    const duplicate=()=>{check(one);if(!taskDetails.valid(one.before))throw Error('Diese Aufgabe enthält nicht unterstützte Angaben.');newTask({copy:one.before,space:one.source||cloudLink?.fileId});};
    const moreActions=[
      ['Bearbeiten',()=>open(),'edit'],['Unteraufgabe hinzufügen',()=>{open();by('options-add-subtask').click();},'add'],
      ['Zeitschätzung ändern',()=>open('estimate'),'time'],
      ['Projekt wechseln …',()=>projectMove(items),'folder'],
      ['Duplizieren …',duplicate,'copy'],t.repeatRule&&['Wiederholung ansehen',()=>{open();by('options-more').open=true;by('options-repeat').focus();},'date'],
      timeLog(id),['In den Papierkorb …',()=>trash(items),'trash']
    ];
    const order=queued&&t.timeTracking?.startedAt==null&&views.today.count()>1;
    const week=activeView==='week';
    const shift=n=>schedule(items,'plan',dateAt(t.plannedDate||t.dueDate,n*7));
    const timing=dates(items);
    if(week)timing.unshift(['Eine Woche früher',()=>shift(-1),'up'],['Eine Woche später',()=>shift(1),'down']);
    if(order)moreActions.unshift(['Ganz nach oben',()=>views.today.promote(id),'up'],['Ganz nach unten',()=>views.today.last(id),'down']);
    if(t.plannedDate===dateAt())timing.splice(week?2:0,1);
    const choose=['Mehrere auswählen',()=>{check(one);toggle(id);},'select'];
    const actions=t.completed?[
      ['Wieder öffnen',()=>status(items,false),'back'],timeLog(id),noteAction(t),['Als Vorlage verwenden …',duplicate,'copy'],
      ['Bearbeiten',()=>open(),'edit'],choose,['In den Papierkorb …',()=>trash(items),'trash']
    ]:[
      order&&!views.today.isFirst(id)&&['Als Nächstes',()=>views.today.promote(id),'up'],
      week&&['Eine Woche später',()=>shift(1),'down'],
      ['Termin ändern',week?timing.filter(a=>a[0]!=='Eine Woche später'):timing,'date'],clockButton(t),noteAction(t),
      ['Erledigen',()=>status(items,true),'done'],choose,['Weitere Aktionen',moreActions,'more']
    ];
    return [t.title,actions,[t.project,t.repeatRule?'Nur dieser Serientermin':'',t.dueDate?'Frist '+dayLabel(t.dueDate):''].filter(Boolean).join(' · ')];
  }
  function task(row,t,container) {
    row.dataset.cxTask=t.id;bind(row,()=>taskMenu(t.id));
    if(container)more(row,t.title,container);
  }
  async function convert(id,item) {
    const one=snap(id),t=one.before,step=t.checklist?.find(x=>x.id===item.id);
    if(!step||!trackerMerge.equal(item,step))throw Error('Bitte die Unteraufgabe zuerst speichern.');
    const title=await ask('Eigene Aufgabe erstellen','Titel','text',step.text,[],'Entfernt diesen Schritt aus der Checkliste. Erfasste Arbeitszeit bleibt bei der bisherigen Aufgabe.',{required:true,maxLength:fileDocument?1000:300});
    if(!title?.trim())return;
    const add={id:crypto.randomUUID(),title:title.trim(),project:t.project||'',plannedDate:'',dueDate:'',completed:step.done,createdAt:new Date().toISOString()};
    if(fileDocument)add.projectId=t.projectId||'';
    if(step.done&&step.subtaskDoneOn)add.completedAt=step.subtaskDoneOn+'T12:00:00';
    if(title.trim()!==step.text)add.description=step.text;
    return commit([one],{kind:'checklist',value:t.checklist.filter(x=>x.id!==step.id),add});
  }
  function subtask(item,list,apply,convertStep) {
    const i=list.indexOf(item),insert=pos=>()=>apply('insert',pos);
    return [item.text||'Unteraufgabe',[
      ['Umbenennen',()=>apply('focus',i),'edit'],['Darüber einfügen',insert(i),'add'],['Darunter einfügen',insert(i+1),'add'],
      i>0&&['Nach oben',()=>apply('move',i-1),'up'],i+1<list.length&&['Nach unten',()=>apply('move',i+1),'down'],
      ['Text kopieren',async()=>{await navigator.clipboard.writeText(item.text);say('Text kopiert');},'copy'],
      ['In Aufgabe umwandeln …',convertStep,'list'],['Entfernen …',()=>{if(confirm('Unteraufgabe entfernen?'))return apply('remove',i);},'trash']
    ]];
  }
  function quickStep(row,t,item) {
    bind(row,()=>{
      const one=snap(t.id);
      return subtask(item,t.checklist,async(kind,pos)=>{
        check(one);writable();
        if(kind==='focus'||kind==='insert')return views.editor.step(t.id,item.id,kind,pos);
        const list=structuredClone(one.before.checklist), index=list.findIndex(i=>i.id===item.id);
        if(index<0)throw Error('Unteraufgabe wurde geändert.');
        const [step]=list.splice(index,1);
        if(kind==='move')list.splice(pos,0,step);
        await commit([one],{kind:'checklist',value:list});
      },()=>{check(one);return convert(t.id,item);});
    });
    more(row,item.text,row);
  }


  // A column in the combined view may be projected from another tracker.
  function projectInfo(key,source) {
    const groups=trackerGroups();
    let group=source?groups.find(g=>g.scope===source.scope):groups.find(g=>g.active);
    if(!source && taskScope.active()){
      const t=viewApp.tasks.find(t=>views.home.projectKey(t)===key);
      if(t){
        const ref=taskScope.source(t.id);
        group=groups.find(g=>g.id===ref.space.id);key=views.home.projectKey(ref.task);
      }
    }
    if(!group)throw Error('Tracker nicht mehr verfügbar.');
    const project=key.startsWith('id:')?group.projects.find(p=>p.id===key.slice(3)):null;
    const label=project?.name||(key.startsWith('name:')?key.slice(5):'')||'Ohne Projekt';
    if(key.startsWith('id:')&&!project)throw Error('Projektliste bitte aktualisieren.');
    return {group,key,label,project};
  }
  async function within(group,action) {
    await closeMobileMenu();
    if(!group.active)await switchSidebarTracker(group,'',()=>{});
    if(!trackerGroups().some(g=>g.active&&g.scope===group.scope))return;
    if(taskScope.active())taskScope.chooseOne();
    if(taskScope.active())throw Error('Bitte den Tracker einzeln öffnen.');
    return action();
  }
  async function inGroup(group,opt) {
    await closeMobileMenu();
    if(taskScope.active()&&taskScope.sources().some(s=>s.id===group.id))return newTask({...opt,space:group.id});
    return within(group,()=>newTask(opt));
  }
  function access(g,key='all') {
    const value=JSON.stringify([g.id,key]);
    jump('nutzer');const target=by('cloud-target');
    if(![...target.options].some(o=>o.value===value))throw Error('Zugriff kann hier nicht verwaltet werden.');
    target.value=value;showProjectControls();by('cloud-sharing').open=true;target.focus();
  }
  const owner=g=>!!g.id&&cloudSpaces?.some(s=>s.id===g.id&&s.owner_id===trackerCloud.session?.accountId);
  function tracker(g) {
    const single=fn=>()=>within(g,fn);
    return [g.title,[
      ['Nur diesen Tracker anzeigen',single(()=>{views.home.only('');jump('aufgaben');}),'folder'],
      ['Aufgabe hier anlegen …',()=>inGroup(g,{}),'add'],
      ['Statistik',single(()=>{jump('statistik');views.stats.selectProject('');}),'stats'],
      g.id&&['Jetzt synchronisieren',single(()=>by('cloud-sync').click()),'time'],
      owner(g)&&['Zugriff verwalten …',single(()=>{if(g.label==='Privat')jump('nutzer');else access(g); }),'share'],
      ['Tracker-Einstellungen',single(()=>jump('einstellungen')),'list']
    ],g.label];
  }
  async function hierarchy(key,parentOnly=false) {
    writable();
    const before=fileDocument, id=key.slice(3),parent=before?.projects.find(p=>p.id===id);
    if(!parent||before.sharedProjectId)return;
    const next=structuredClone(before);
    if(parentOnly){
      const exclude=new Set([id]);
      for(let changed=true;changed;){
        changed=false;
        for(const p of before.projects)if(exclude.has(p.parentId)&&!exclude.has(p.id)){exclude.add(p.id);changed=true;}
      }
      const options=[['','Oberste Ebene'],...[...trackerFiles.projectLabels(before)].filter(([k])=>!exclude.has(k))];
      const selected=await ask('Projekt verschieben','Übergeordnetes Projekt','select',parent.parentId||'',options);
      if(selected===null||selected===(parent.parentId||''))return;
      next.projects.find(p=>p.id===id).parentId=selected;
    }else{
      const name=(await ask('Unterprojekt anlegen',parent.name,'text','',[], 'Das Unterprojekt hat eigene Freigaben.',{required:true,maxLength:100}))?.trim();
      if(!name)return;
      if(next.projects.some(p=>p.parentId===id&&p.name===name))throw Error('Dieses Unterprojekt existiert bereits.');
      next.projects.push({name,id:crypto.randomUUID(),parentId:id,collapsed:false});
    }
    writable();if(before!==fileDocument)throw Error('Projekt inzwischen geändert. Bitte erneut versuchen.');
    next.updatedAt=new Date().toISOString();trackerFiles.validate(next);
    savingTask=true;
    try{await saveWorkingDraft(next);fileDocument=next;tasks=trackerFiles.toTasks(next);fileDirty=true;fileMessage='';}
    finally{savingTask=false;updateProjectOptions();refreshHomeTasks();updateFileStatus();}
  }
  function projectMenu(key,source,week) {
    const info=projectInfo(key,source),{group:g,project:p,label}=info;
    const k=info.key, single=fn=>()=>within(g,fn);
    const valid=k!=='name:',cloud=cloudSpaces?.find(s=>s.id===g.id);
    const fixed=!!(cloud?.shared_key||(g.active&&fileDocument?.sharedProjectId));
    const linked=p&&cloudSpaces?.some(s=>s.shared_key===p.id&&s.owner_id===cloud?.owner_id);
    const manage=valid&&!fixed&&[
      ['Umbenennen …',single(()=>views.home.change(k,false)),'edit'],
      p&&['Übergeordnetes Projekt ändern …',single(()=>hierarchy(k,true)),'folder'],
      ...[-1,1].map(n=>[n<0?'Nach oben':'Nach unten',single(()=>{
        const keys=views.home.projectMenuEntries().map(([id])=>id).filter(id=>!p||g.projects.find(q=>'id:'+q.id===id)?.parentId===p.parentId);
        const dest=keys[keys.indexOf(k)+n];if(dest)return views.home.reorderProject(k,dest,n>0);
        say('Keine weitere Position.');
      }),n<0?'up':'down']),
      !linked&&['Projekt löschen …',single(()=>views.home.change(k,true)),'trash']
    ];
    return [label,[
      week&&['Aufgabe in dieser Woche …',()=>dayInWeek(week,g,k,'task'),'date'],
      ['Neue Aufgabe hier …',()=>inGroup(g,{key:k}),'add'],
      source&&valid&&[views.home.pinned(g,k)?'Aus Favoriten entfernen':'Zu Favoriten hinzufügen',()=>views.home.togglePin(g,k),'star'],
      p&&!fixed&&['Neues Unterprojekt …',single(()=>hierarchy(k)),'folder'],
      ['Nur dieses Projekt',single(()=>{views.home.only(k);jump(activeView==='week'?'woche':'aufgaben');}),'list'],
      valid&&['Projektnotizen',single(()=>views.notes.forProject(k,label)),'note'],
      ['Projektstatistik',single(()=>{jump('statistik');views.stats.selectProject(k); }),'stats'],
      owner(g)&&p&&['Zugriff verwalten …',single(()=>access(g,fixed?'all':k)),'share'],
      manage&&['Projekt verwalten',manage,'more']
    ],g.title];
  }
  async function dayInWeek(start,g,key,type) {
    const options=Array.from({length:7},(_,i)=>{const d=dateAt(start,i);return [d,dayLabel(d)];});
    const day=await ask('Tag auswählen','Bearbeitung','select',options.find(([d])=>d===dateAt())?.[0]||start,options);
    if(day==null)return;
    const opt={type,day};if(key!==undefined)opt.key=key;
    if(g)return inGroup(g,opt);
    newTask(opt);
  }
  function weekMenu(start,key) {
    const info=key?projectInfo(key):null;
    const create=type=>dayInWeek(start,info?.group,info?.key,type);
    return [(info?info.label+' · ':'')+dayLabel(start)+' – '+dayLabel(dateAt(start,6)),[
      ['Aufgabe hier anlegen …',()=>create('task'),'add'],
      ['Vorlesung hier anlegen …',()=>create('lecture'),'note'],
      ['Tutorium hier anlegen …',()=>create('tutorial'),'list'],
      ['Nur diese Woche',()=>views.week.showWeeks(new Date(start+'T12:00:00'),1),'date'],
      ['Semester einstellen …',openSemesterDialog,'edit']
    ],info?.group.title];
  }
  function stats(node,key,label,day) {
    bind(node,()=>{
      const free=key.startsWith('free:');
      const timerView=async()=>{
        const s=taskScope.sources().find(s=>'free:'+taskScope.uniqueLabel(s)===key);
        if(s){const g=trackerGroups().find(g=>g.id===s.id);return within(g,()=>onTimer(''));}
        if(taskScope.active())throw Error('Tracker ist nicht mehr verfügbar.');
        onTimer('');
      };
      return [label,[
        day&&['Tagesdetails',()=>{if(node.getAttribute('aria-pressed')!=='true')node.click();else by('stats-selection').scrollIntoView();},'list'],
        day&&['Woche öffnen',()=>{views.home.only(free?'':key);jump('woche');views.week.showWeeks(new Date(day+'T12:00:00'),1);},'date'],
        ['Statistik filtern',()=>views.stats.selectProject(key),'stats'],
        free?['Freier Timer',timerView,'time']:['Aufgaben anzeigen',()=>{views.home.only(key);jump('aufgaben');},'list'],
        !free&&key!=='name:'&&['Projektnotizen',()=>{
          const info=projectInfo(key);if(info.key!=='name:')return within(info.group,()=>views.notes.forProject(info.key,info.label));
        },'note']
      ]];
    });
  }
  for(const id of ['new-task','mobile-new-task'])bind(by(id),quick);
  bind(by('timer-mini'),()=>timer(by('timer-mini').dataset.taskId??by('time-task').value,true));
  for(const id of ['time-clock','time-task-title'])bind(by(id),()=>timer(by('time-task').value),true);
  bind(by('scope-all'),()=>['Alle Tracker',[
    ['Tracker aktualisieren',()=>cloudAction(refreshCloudSpaces),'list'],['Neue Aufgabe …',async()=>{await closeMobileMenu();newTask();},'add']
  ]]);
  return {bind,open,button,more,say,sync,task,taskMenu,quickStep,subtask,convert,timer,projectMenu,tracker,weekMenu,stats,ask,icon};
}
