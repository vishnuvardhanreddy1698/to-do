import { APP_VERSION, BUILD_STAMP, hasFirebaseConfig } from './config.js';
import { createStore } from './store.js';
import { parseQuickAdd, describeParse, formatDue, daysFromToday, todayISO } from './dates.js';

const $ = (sel, root = document) => root.querySelector(sel);
const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  inbox: '<path d="M4 13h4l1.5 3h5L16 13h4"/><path d="M4 13 6.5 5h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/>',
  today: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  upcoming: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  completed: '<circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.6 2.6L16.2 9"/>',
  list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
};

const icon = (name) =>
  `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.list}</svg>`;

const VIEWS = [
  { id: 'inbox', label: 'Inbox', icon: 'inbox' },
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'upcoming', label: 'Upcoming', icon: 'upcoming' },
  { id: 'completed', label: 'Completed', icon: 'completed' },
];

const state = {
  tasks: [],
  lists: [],
  view: { type: 'inbox', id: null },
  search: '',
  sort: 'manual',
  showCompleted: false,
  editingId: null,
  editingListId: null,
  loading: true,
  theme: 'light',
};

let store = null;

/* ------------------------------------------------------------- elements */
const dom = {
  sidebar: $('#sidebar'),
  scrim: $('#scrim'),
  smartNav: $('#smartNav'),
  listNav: $('#listNav'),
  viewTitle: $('#viewTitle'),
  viewCount: $('#viewCount'),
  search: $('#search'),
  sort: $('#sort'),
  quickForm: $('#quickAdd'),
  quickInput: $('#quickInput'),
  parseHint: $('#parseHint'),
  taskList: $('#taskList'),
  completedWrap: $('#completedWrap'),
  completedList: $('#completedList'),
  completedToggle: $('#completedToggle'),
  completedLabel: $('#completedLabel'),
  empty: $('#empty'),
  emptyTitle: $('#emptyTitle'),
  emptyText: $('#emptyText'),
  modeBadge: $('#modeBadge'),
  stamp: $('#stamp'),
  themeBtn: $('#themeBtn'),
  toasts: $('#toasts'),
  taskDialog: $('#taskDialog'),
  taskForm: $('#taskForm'),
  taskDialogTitle: $('#taskDialogTitle'),
  fTitle: $('#fTitle'),
  fNotes: $('#fNotes'),
  fList: $('#fList'),
  fDue: $('#fDue'),
  fPriority: $('#fPriority'),
  fLabels: $('#fLabels'),
  deleteTaskBtn: $('#deleteTaskBtn'),
  listDialog: $('#listDialog'),
  listForm: $('#listForm'),
  listDialogTitle: $('#listDialogTitle'),
  listName: $('#listName'),
  deleteListBtn: $('#deleteListBtn'),
  dataDialog: $('#dataDialog'),
  importFile: $('#importFile'),
  clearCompletedBtn: $('#clearCompletedBtn'),
};

/* ----------------------------------------------------------------- utils */
function showToast(message, options = {}) {
  const { type = 'info', actionLabel = null, onAction = null, duration = 2800 } =
    typeof options === 'string' ? { type: options } : options;
  const node = document.createElement('div');
  node.className = 'toast' + (type === 'error' ? ' error' : '');
  const text = document.createElement('span');
  text.textContent = message;
  node.appendChild(text);
  if (actionLabel && onAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      node.remove();
      onAction();
    });
    node.appendChild(btn);
  }
  dom.toasts.appendChild(node);
  setTimeout(() => node.remove(), duration);
}

const short = (s, n = 38) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

async function run(promiseFactory, fallbackMessage) {
  try {
    return await promiseFactory();
  } catch (err) {
    console.error(err);
    showToast(`${fallbackMessage}: ${err.message || err}`, 'error');
    return undefined;
  }
}

const nextOrder = () => state.tasks.reduce((max, t) => Math.max(max, Number(t.order) || 0), 0) + 1;

function defaultListId() {
  if (state.view.type === 'list') return state.view.id;
  return 'inbox';
}

function listName(id) {
  if (!id || id === 'inbox') return 'Inbox';
  const found = state.lists.find((l) => l.id === id);
  return found ? found.name : 'Inbox';
}

/* --------------------------------------------------------------- queries */
/** Does the task belong to the current view? (done state handled separately) */
function scopeMatch(task) {
  const today = todayISO();
  switch (state.view.type) {
    case 'inbox':
      return (task.listId || 'inbox') === 'inbox';
    case 'today': {
      const diff = daysFromToday(task.due, today);
      return diff !== null && diff <= 0;
    }
    case 'upcoming': {
      const diff = daysFromToday(task.due, today);
      return diff !== null && diff > 0;
    }
    case 'list':
      return task.listId === state.view.id;
    default:
      return true;
  }
}

const searching = () => Boolean(state.search.trim());

function matchesSearch(task) {
  const q = state.search.trim().toLowerCase();
  if (!q) return true;
  const haystack = [task.title, task.notes, (task.labels || []).join(' '), listName(task.listId)]
    .join(' ')
    .toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

function sortTasks(list) {
  const byOrder = (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0);
  const arr = [...list];
  switch (state.sort) {
    case 'due':
      return arr.sort((a, b) => String(a.due || '9999-12-31').localeCompare(String(b.due || '9999-12-31')) || byOrder(a, b));
    case 'priority':
      return arr.sort((a, b) => (Number(a.priority) || 4) - (Number(b.priority) || 4) || byOrder(a, b));
    case 'created':
      return arr.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    default:
      return arr.sort(byOrder);
  }
}

const activeTasks = () => sortTasks(state.tasks.filter((t) => scopeMatch(t) && !t.done && matchesSearch(t)));
const doneTasks = () => sortTasks(state.tasks.filter((t) => scopeMatch(t) && t.done && matchesSearch(t)));

/** What the main list shows right now: done matches are folded in while searching. */
function mainTasks() {
  const done = doneTasks();
  if (state.view.type === 'completed') return done;
  if (searching()) return sortTasks([...activeTasks(), ...done]);
  return activeTasks();
}

/* -------------------------------------------------------------- rendering */
function render() {
  renderNav();
  renderHeader();
  renderTasks();
}

function renderNav() {
  const today = todayISO();
  const open = state.tasks.filter((t) => !t.done);
  const counts = {
    inbox: open.filter((t) => (t.listId || 'inbox') === 'inbox').length,
    today: open.filter((t) => {
      const d = daysFromToday(t.due, today);
      return d !== null && d <= 0;
    }).length,
    upcoming: open.filter((t) => {
      const d = daysFromToday(t.due, today);
      return d !== null && d > 0;
    }).length,
    completed: state.tasks.filter((t) => t.done).length,
  };

  dom.smartNav.innerHTML = VIEWS.map(
    (v) => `<button class="nav-item${state.view.type === v.id ? ' active' : ''}" data-view="${v.id}" type="button">
        <span class="nav-icon">${icon(v.icon)}</span>
        <span class="nav-label">${v.label}</span>
        ${counts[v.id] ? `<span class="nav-count">${counts[v.id]}</span>` : ''}
      </button>`,
  ).join('');

  const lists = [...state.lists].sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  dom.listNav.innerHTML =
    lists
      .map((l) => {
        const n = open.filter((t) => t.listId === l.id).length;
        const active = state.view.type === 'list' && state.view.id === l.id;
        return `<div class="nav-row">
        <button class="nav-item${active ? ' active' : ''}" data-list="${l.id}" type="button">
          <span class="nav-icon">${icon('list')}</span>
          <span class="nav-label">${escapeHtml(l.name)}</span>
          ${n ? `<span class="nav-count">${n}</span>` : ''}
        </button>
        <button class="mini-btn nav-edit" data-edit-list="${l.id}" type="button" title="Rename or delete list" aria-label="Edit list ${escapeHtml(l.name)}">✎</button>
      </div>`;
      })
      .join('') || '<div class="nav-empty">No lists yet</div>';
}

function viewTitleText() {
  if (state.view.type === 'list') return listName(state.view.id);
  const found = VIEWS.find((v) => v.id === state.view.type);
  return found ? found.label : 'Tasks';
}

function renderHeader() {
  const total = mainTasks().length;
  const done = state.view.type === 'completed' || searching() ? [] : doneTasks();
  dom.viewTitle.textContent = viewTitleText();
  dom.viewCount.textContent = total ? `${total} task${total === 1 ? '' : 's'}` : '';
  dom.sort.value = state.sort;
  dom.completedLabel.textContent = `Completed${done.length ? ` (${done.length})` : ''}`;
  dom.completedWrap.hidden = done.length === 0;
  dom.clearCompletedBtn.hidden = !(state.view.type === 'completed' && total > 0);
  const open = state.tasks.filter((t) => !t.done).length;
  document.title = open ? `(${open}) To-Do` : 'To-Do — lists, due dates, labels';
}

function taskRow(task) {
  const due = formatDue(task.due);
  const chips = [];
  if (due) chips.push(`<span class="chip due ${due.cls}">${escapeHtml(due.text)}</span>`);
  if (Number(task.priority) < 4) chips.push(`<span class="chip prio p${Number(task.priority)}">P${Number(task.priority)}</span>`);
  (task.labels || []).forEach((l) => chips.push(`<span class="chip label">#${escapeHtml(l)}</span>`));
  if (state.view.type !== 'list' && task.listId && task.listId !== 'inbox') {
    chips.push(`<span class="chip">${escapeHtml(listName(task.listId))}</span>`);
  }
  const draggable = state.sort === 'manual' && state.view.type !== 'completed' && !state.search;
  return `<article class="task${task.done ? ' done' : ''}" data-id="${task.id}" draggable="${draggable}">
      <button class="task-check" data-act="toggle" type="button" aria-label="${task.done ? 'Mark as not done' : 'Mark as done'}" aria-pressed="${task.done}">✓</button>
      <div class="task-body" data-act="edit" role="button" tabindex="0">
        <div class="task-title">${escapeHtml(task.title)}</div>
        ${task.notes ? `<div class="task-notes">${escapeHtml(task.notes)}</div>` : ''}
        ${chips.length ? `<div class="task-meta">${chips.join('')}</div>` : ''}
      </div>
      <div class="task-actions">
        <button class="mini-btn" data-act="edit" type="button" title="Edit task" aria-label="Edit task">✎</button>
        <button class="mini-btn del" data-act="delete" type="button" title="Delete task" aria-label="Delete task">✕</button>
      </div>
    </article>`;
}

function renderTasks() {
  const list = mainTasks();
  const done = state.view.type === 'completed' || searching() ? [] : doneTasks();

  dom.taskList.innerHTML = list.map(taskRow).join('');
  dom.completedList.innerHTML = state.showCompleted ? done.map(taskRow).join('') : '';
  dom.completedToggle.setAttribute('aria-expanded', String(state.showCompleted));

  const isEmpty = list.length === 0 && done.length === 0;
  dom.empty.hidden = !isEmpty;
  if (isEmpty) {
    if (state.loading) {
      dom.emptyTitle.textContent = 'Loading your tasks…';
      dom.emptyText.textContent = 'Connecting to Firebase.';
    } else if (state.search) {
      dom.emptyTitle.textContent = 'No matches';
      dom.emptyText.textContent = `Nothing found for “${state.search}”.`;
    } else if (state.view.type === 'completed') {
      dom.emptyTitle.textContent = 'Nothing completed yet';
      dom.emptyText.textContent = 'Tasks you tick off show up here.';
    } else if (state.view.type === 'today') {
      dom.emptyTitle.textContent = 'Nothing due today';
      dom.emptyText.textContent = 'Add a task above, or enjoy the clear day.';
    } else {
      dom.emptyTitle.textContent = 'No tasks here';
      dom.emptyText.textContent = 'Add your first task above — type “tomorrow p1 #work” to set a due date and priority.';
    }
  }
}

/* ------------------------------------------------------------ task write */
async function toggleTask(task) {
  await run(
    () => store.updateTask(task.id, { done: !task.done, doneAt: task.done ? null : new Date().toISOString() }),
    'Could not update the task',
  );
}

async function deleteTask(task) {
  const snapshot = { ...task };
  try {
    await store.removeTask(task.id);
  } catch (err) {
    console.error(err);
    showToast(`Could not delete the task: ${err.message || err}`, { type: 'error' });
    return;
  }
  showToast(`Deleted “${short(snapshot.title)}”`, {
    actionLabel: 'Undo',
    duration: 5000,
    onAction: () => run(() => store.addTask({ ...snapshot, id: undefined }), 'Could not restore the task'),
  });
}

async function clearCompleted() {
  const targets = doneTasks();
  if (!targets.length) return;
  const ok = window.confirm(`Delete ${targets.length} completed task${targets.length === 1 ? '' : 's'}? This cannot be undone.`);
  if (!ok) return;
  try {
    await Promise.all(targets.map((t) => store.removeTask(t.id)));
  } catch (err) {
    console.error(err);
    showToast(`Could not clear completed tasks: ${err.message || err}`, { type: 'error' });
    return;
  }
  showToast(`Cleared ${targets.length} completed task${targets.length === 1 ? '' : 's'}`);
}

/* --------------------------------------------------------------- editor */
function openEditor(taskId = null) {
  state.editingId = taskId;
  const task = taskId ? state.tasks.find((t) => t.id === taskId) : null;
  dom.taskDialogTitle.textContent = task ? 'Edit task' : 'New task';
  dom.fTitle.value = task ? task.title : '';
  dom.fNotes.value = task ? task.notes || '' : '';
  dom.fDue.value = task ? task.due || '' : state.view.type === 'today' ? todayISO() : '';
  dom.fPriority.value = String(task ? Number(task.priority) || 4 : 4);
  dom.fLabels.value = task ? (task.labels || []).join(', ') : '';
  dom.deleteTaskBtn.hidden = !task;

  const options = [{ id: 'inbox', name: 'Inbox' }, ...state.lists].map(
    (l) => `<option value="${l.id}">${escapeHtml(l.name)}</option>`,
  );
  dom.fList.innerHTML = options.join('');
  dom.fList.value = task ? task.listId || 'inbox' : defaultListId();

  dom.taskDialog.showModal();
  dom.fTitle.focus();
  dom.fTitle.select();
}

async function saveTask() {
  const title = dom.fTitle.value.trim();
  if (!title) {
    dom.fTitle.focus();
    return;
  }
  const labels = dom.fLabels.value
    .split(',')
    .map((l) => l.trim().replace(/^#/, '').toLowerCase())
    .filter(Boolean);
  const payload = {
    title,
    notes: dom.fNotes.value.trim(),
    listId: dom.fList.value || 'inbox',
    due: dom.fDue.value || null,
    priority: Number(dom.fPriority.value) || 4,
    labels,
  };
  const editingId = state.editingId;
  dom.taskDialog.close();
  if (editingId) {
    await run(() => store.updateTask(editingId, payload), 'Could not save the task');
  } else {
    await run(() => store.addTask({ ...payload, order: nextOrder() }), 'Could not add the task');
    showToast('Task added');
  }
}

/* ----------------------------------------------------------- quick add */
function quickAdd() {
  const raw = dom.quickInput.value.trim();
  if (!raw) return;
  const parsed = parseQuickAdd(raw);
  let due = parsed.due;
  if (!due && state.view.type === 'today') due = todayISO();
  if (!due && state.view.type === 'upcoming') {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    due = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  dom.quickInput.value = '';
  dom.parseHint.textContent = '';
  run(
    () =>
      store.addTask({
        title: parsed.title,
        due,
        priority: parsed.priority,
        labels: parsed.labels,
        listId: defaultListId(),
        order: nextOrder(),
      }),
    'Could not add the task',
  );
}

/* ------------------------------------------------------------ list edit */
function openListEditor(listId = null) {
  state.editingListId = listId;
  const list = listId ? state.lists.find((l) => l.id === listId) : null;
  dom.listDialogTitle.textContent = list ? 'Edit list' : 'New list';
  dom.listName.value = list ? list.name : '';
  dom.deleteListBtn.hidden = !list;
  dom.listDialog.showModal();
  dom.listName.focus();
  dom.listName.select();
}

async function saveList() {
  const name = dom.listName.value.trim();
  if (!name) {
    dom.listName.focus();
    return;
  }
  const id = state.editingListId;
  dom.listDialog.close();
  if (id) {
    await run(() => store.updateList(id, { name }), 'Could not rename the list');
  } else {
    const newId = await run(() => store.addList(name), 'Could not create the list');
    if (newId) {
      state.view = { type: 'list', id: newId };
      render();
    }
  }
}

async function deleteList() {
  const id = state.editingListId;
  if (!id) return;
  const name = listName(id);
  const ok = window.confirm(`Delete “${name}”? Its tasks move to Inbox.`);
  if (!ok) return;
  dom.listDialog.close();
  state.view = { type: 'inbox', id: null };
  await run(() => store.removeList(id), 'Could not delete the list');
  showToast('List deleted');
}

/* --------------------------------------------------------------- backup */
function exportJson() {
  const payload = { app: 'to-do', version: APP_VERSION, exportedAt: new Date().toISOString(), tasks: state.tasks, lists: state.lists };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `todo-backup-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Backup downloaded');
}

async function importJson(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.tasks)) throw new Error('This file has no "tasks" array.');
    const ok = window.confirm(`Replace all current tasks with ${data.tasks.length} task(s) from this file?`);
    if (!ok) return;
    await store.replaceAll({ tasks: data.tasks, lists: Array.isArray(data.lists) ? data.lists : [] });
    dom.dataDialog.close();
    showToast('Backup restored');
  } catch (err) {
    console.error(err);
    showToast(`Import failed: ${err.message}`, 'error');
  }
}

/* ---------------------------------------------------------------- theme */
function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  dom.themeBtn.textContent = theme === 'dark' ? 'Light theme' : 'Dark theme';
  try {
    localStorage.setItem('todo-app.theme', theme);
  } catch (err) {
    console.warn('Theme could not be saved', err);
  }
}

/* ------------------------------------------------------------- nav/help */
function setView(type, id = null) {
  state.view = { type, id };
  state.showCompleted = false;
  closeNav();
  render();
}

function openNav() {
  document.body.classList.add('nav-open');
  dom.scrim.hidden = false;
}

function closeNav() {
  document.body.classList.remove('nav-open');
  dom.scrim.hidden = true;
}

/* --------------------------------------------------------------- events */
function bindEvents() {
  dom.smartNav.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) setView(btn.dataset.view);
  });

  dom.listNav.addEventListener('click', (e) => {
    const edit = e.target.closest('[data-edit-list]');
    if (edit) {
      openListEditor(edit.dataset.editList);
      return;
    }
    const btn = e.target.closest('[data-list]');
    if (btn) setView('list', btn.dataset.list);
  });

  $('#newTaskBtn').addEventListener('click', () => openEditor(null));
  $('#addListBtn').addEventListener('click', () => openListEditor(null));
  $('#menuBtn').addEventListener('click', openNav);
  $('#closeSidebar').addEventListener('click', closeNav);
  dom.scrim.addEventListener('click', closeNav);

  dom.themeBtn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
  dom.clearCompletedBtn.addEventListener('click', clearCompleted);
  $('#dataBtn').addEventListener('click', () => dom.dataDialog.showModal());
  $('#closeDataBtn').addEventListener('click', () => dom.dataDialog.close());
  $('#exportBtn').addEventListener('click', exportJson);
  $('#importBtn').addEventListener('click', () => dom.importFile.click());
  dom.importFile.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) importJson(file);
  });
  $('#resetBtn').addEventListener('click', async () => {
    if (!window.confirm('Reset to the sample tasks? Your current tasks in this browser are replaced.')) return;
    dom.dataDialog.close();
    await run(() => store.reset(), 'Could not reset');
    showToast('Demo data restored');
  });

  dom.search.addEventListener('input', (e) => {
    state.search = e.target.value;
    render();
  });

  dom.sort.addEventListener('change', (e) => {
    state.sort = e.target.value;
    render();
  });

  dom.quickForm.addEventListener('submit', (e) => {
    e.preventDefault();
    quickAdd();
  });

  dom.quickInput.addEventListener('input', (e) => {
    const raw = e.target.value.trim();
    if (!raw) {
      dom.parseHint.textContent = '';
      return;
    }
    const parsed = parseQuickAdd(raw);
    const summary = describeParse(parsed);
    dom.parseHint.textContent = summary ? `${summary} → “${parsed.title}”` : '';
  });

  dom.completedToggle.addEventListener('click', () => {
    state.showCompleted = !state.showCompleted;
    renderTasks();
  });

  dom.taskList.addEventListener('click', onTaskClick);
  dom.completedList.addEventListener('click', onTaskClick);
  dom.taskList.addEventListener('keydown', onTaskKey);
  dom.completedList.addEventListener('keydown', onTaskKey);

  dom.taskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    saveTask();
  });
  $('#cancelTaskBtn').addEventListener('click', () => dom.taskDialog.close());
  dom.deleteTaskBtn.addEventListener('click', async () => {
    const id = state.editingId;
    dom.taskDialog.close();
    const task = state.tasks.find((t) => t.id === id);
    if (task) await deleteTask(task);
  });

  dom.listForm.addEventListener('submit', (e) => {
    e.preventDefault();
    saveList();
  });
  $('#cancelListBtn').addEventListener('click', () => dom.listDialog.close());
  dom.deleteListBtn.addEventListener('click', deleteList);

  bindDragAndDrop();

  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
    if (e.key === 'Escape' && !typing) closeNav();
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      dom.quickInput.focus();
    } else if (e.key === '/') {
      e.preventDefault();
      dom.search.focus();
    }
  });
}

function onTaskClick(e) {
  const actionEl = e.target.closest('[data-act]');
  const row = e.target.closest('.task');
  if (!actionEl || !row) return;
  const task = state.tasks.find((t) => t.id === row.dataset.id);
  if (!task) return;
  const act = actionEl.dataset.act;
  if (act === 'toggle') toggleTask(task);
  else if (act === 'delete') deleteTask(task);
  else if (act === 'edit') openEditor(task.id);
}

function onTaskKey(e) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const body = e.target.closest('.task-body');
  if (!body) return;
  e.preventDefault();
  const row = body.closest('.task');
  if (row) openEditor(row.dataset.id);
}

/* ------------------------------------------------------- drag to reorder */
function bindDragAndDrop() {
  let dragId = null;

  dom.taskList.addEventListener('dragstart', (e) => {
    const row = e.target.closest('.task');
    if (!row || row.getAttribute('draggable') !== 'true') return;
    dragId = row.dataset.id;
    row.classList.add('dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragId);
    }
  });

  dom.taskList.addEventListener('dragover', (e) => {
    if (!dragId) return;
    e.preventDefault();
    const dragging = dom.taskList.querySelector('.dragging');
    const over = e.target.closest('.task');
    if (!dragging || !over || over === dragging) return;
    const rect = over.getBoundingClientRect();
    const after = e.clientY > rect.top + rect.height / 2;
    over.parentNode.insertBefore(dragging, after ? over.nextSibling : over);
  });

  dom.taskList.addEventListener('dragend', async () => {
    const dragging = dom.taskList.querySelector('.dragging');
    if (dragging) dragging.classList.remove('dragging');
    if (!dragId) return;
    dragId = null;
    const ids = [...dom.taskList.querySelectorAll('.task')].map((n) => n.dataset.id);
    if (!ids.length || !store) return;
    await run(() => store.reorder(ids), 'Could not save the new order');
  });
}

/* ------------------------------------------------------- offline / install */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !local) return; // SW needs a secure context
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('sw.js')
      .catch((err) => console.warn('Offline support not registered:', err));
  });
}

/* ------------------------------------------------------------------ init */
function paintStaticChrome() {
  dom.stamp.textContent = `v${APP_VERSION} · ${BUILD_STAMP}`;
  if (hasFirebaseConfig) {
    dom.modeBadge.className = 'mode fb';
    dom.modeBadge.innerHTML = '<span class="dot"></span>Synced to Firebase';
  } else {
    dom.modeBadge.className = 'mode';
    dom.modeBadge.innerHTML = '<span class="dot"></span>Demo mode · saved in this browser';
  }
  let saved = null;
  try {
    saved = localStorage.getItem('todo-app.theme');
  } catch (err) {
    console.warn('Theme could not be read', err);
  }
  applyTheme(saved || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
}

async function init() {
  paintStaticChrome();
  bindEvents();
  render();
  registerServiceWorker();

  try {
    store = await createStore();
  } catch (err) {
    console.error(err);
    state.loading = false;
    dom.modeBadge.className = 'mode fb';
    dom.modeBadge.innerHTML = '<span class="dot"></span>Firebase not reachable';
    showToast(`Firebase error: ${err.message}`, 'error');
    render();
    return;
  }

  store.subscribe((snap) => {
    state.tasks = snap.tasks;
    state.lists = snap.lists;
    state.loading = Boolean(snap.loading);
    render();
  });
}

init();
