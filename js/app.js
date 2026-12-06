import { APP_VERSION, BUILD_STAMP, hasFirebaseConfig } from './config.js';
import { createFirebaseStore, seedStarterContent } from './store.js';
import { authEnabled, createAuth, friendlyAuthError } from './auth.js';
import { parseQuickAdd, formatDue, daysFromToday, todayISO, addDaysISO, fromISO, toISO } from './dates.js';

const $ = (sel, root = document) => root.querySelector(sel);
const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------------------------------------------------------------- icons */
const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  star: '<path d="M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1L4.5 10l5.2-.8z"/>',
  starFill: '<path d="M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1L4.5 10l5.2-.8z" fill="currentColor"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  home: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  list: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  moon: '<path d="M20 14.6A8.6 8.6 0 0 1 9.4 4a8.6 8.6 0 1 0 10.6 10.6z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5.5 20c0-3.4 3-5.5 6.5-5.5s6.5 2.1 6.5 5.5"/>',
};

const icon = (name, size = 17) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.list}</svg>`;

const LIST_COLORS = ['#4f8ff7', '#e8783c', '#8f6ce0', '#38b2a3', '#e05c8a', '#c9a227', '#5aa9e6', '#8bbf5a'];

const VIEWS = [
  { id: 'myday', label: 'My Day', icon: 'sun' },
  { id: 'important', label: 'Important', icon: 'star' },
  { id: 'planned', label: 'Planned', icon: 'calendar' },
  { id: 'tasks', label: 'Tasks', icon: 'home' },
];

const state = {
  tasks: [],
  lists: [],
  view: { type: 'tasks', id: null },
  search: '',
  sort: 'manual',
  selectedId: null,
  showCompleted: false,
  listsOpen: true,
  theme: 'dark',
  loading: true,
  loadError: '',
  authResolved: false,
  authUser: null,
  pendingSeed: false,
};

let store = null;
let authApi = null;
let unsubscribeStore = null;
let authMode = 'signin';
let authReady = false;
let authFailed = false;
let authFailureMessage = '';

/* ------------------------------------------------------------- elements */
const dom = {
  app: $('#app'),
  rail: $('#rail'),
  scrim: null,
  smartNav: $('#smartNav'),
  listNav: $('#listNav'),
  listsToggle: $('#listsToggle'),
  viewTitle: $('#viewTitle'),
  search: $('#search'),
  sort: $('#sort'),
  quickForm: $('#quickAdd'),
  quickInput: $('#quickInput'),
  paneScroll: $('#paneScroll'),
  taskList: $('#taskList'),
  completedWrap: $('#completedWrap'),
  completedList: $('#completedList'),
  completedToggle: $('#completedToggle'),
  completedLabel: $('#completedLabel'),
  clearCompletedBtn: $('#clearCompletedBtn'),
  empty: $('#empty'),
  emptyTitle: $('#emptyTitle'),
  emptyText: $('#emptyText'),
  stamp: $('#stamp'),
  themeBtn: $('#themeBtn'),
  accountBtn: $('#accountBtn'),
  accountMore: $('#accountMore'),
  accountMenu: $('#accountMenu'),
  accountName: $('#accountName'),
  accountSub: $('#accountSub'),
  menuName: $('#menuName'),
  menuSub: $('#menuSub'),
  changePwBtn: $('#changePwBtn'),
  backupBtn: $('#backupBtn'),
  themeMenuBtn: $('#themeMenuBtn'),
  signOutBtn: $('#signOutBtn'),
  detail: $('#detail'),
  dCheck: $('#dCheck'),
  dTitle: $('#dTitle'),
  dStar: $('#dStar'),
  dClose: $('#dClose'),
  addStepBtn: $('#addStepBtn'),
  stepList: $('#stepList'),
  dMyDay: $('#dMyDay'),
  dMyDayLabel: $('#dMyDayLabel'),
  dDueRow: $('#dDueRow'),
  dDueLabel: $('#dDueLabel'),
  dDue: $('#dDue'),
  dDueClear: $('#dDueClear'),
  dRepeat: $('#dRepeat'),
  dNotes: $('#dNotes'),
  dCreated: $('#dCreated'),
  dDelete: $('#dDelete'),
  listDialog: $('#listDialog'),
  listForm: $('#listForm'),
  listDialogTitle: $('#listDialogTitle'),
  listName: $('#listName'),
  deleteListBtn: $('#deleteListBtn'),
  dataDialog: $('#dataDialog'),
  importFile: $('#importFile'),
  clearAllBtn: $('#clearAllBtn'),
  toasts: $('#toasts'),
  bootSplash: $('#bootSplash'),
  bootText: $('#bootText'),
  authScreen: $('#authScreen'),
  authForm: $('#authForm'),
  authTitle: $('#authTitle'),
  authSub: $('#authSub'),
  authEmail: $('#authEmail'),
  authNameField: $('#authNameField'),
  authName: $('#authName'),
  authPassword: $('#authPassword'),
  authError: $('#authError'),
  authSubmit: $('#authSubmit'),
  authToggle: $('#authToggle'),
  forgotBtn: $('#forgotBtn'),
  pwDialog: $('#pwDialog'),
  pwForm: $('#pwForm'),
  pwEmail: $('#pwEmail'),
  pwCurrent: $('#pwCurrent'),
  pwNew: $('#pwNew'),
  pwConfirm: $('#pwConfirm'),
  pwError: $('#pwError'),
  pwSaveBtn: $('#pwSaveBtn'),
  resetForm: $('#resetForm'),
  resetEmail: $('#resetEmail'),
  resetError: $('#resetError'),
  resetOk: $('#resetOk'),
  resetSubmit: $('#resetSubmit'),
  resetBack: $('#resetBack'),
};

/* ----------------------------------------------------------------- utils */
function showToast(message, options = {}) {
  const { type = 'info', actionLabel = null, onAction = null, duration = 3000 } =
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

function debounce(fn, ms = 320) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

async function run(promiseFactory, fallbackMessage) {
  try {
    return await promiseFactory();
  } catch (err) {
    console.error(err);
    showToast(`${fallbackMessage}: ${err.message || err}`, { type: 'error' });
    return undefined;
  }
}

const nextOrder = () => state.tasks.reduce((max, t) => Math.max(max, Number(t.order) || 0), 0) + 1;

function listName(id) {
  if (!id || id === 'inbox') return 'Tasks';
  const found = state.lists.find((l) => l.id === id);
  return found ? found.name : 'Tasks';
}

function listColor(id) {
  const index = state.lists.findIndex((l) => l.id === id);
  return LIST_COLORS[(index < 0 ? 0 : index) % LIST_COLORS.length];
}

function dueText(iso) {
  if (!iso) return '';
  const diff = daysFromToday(iso);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  const d = fromISO(iso);
  const weekday = d.toLocaleDateString('en-GB', { weekday: 'short' });
  const dayMonth = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${weekday}, ${dayMonth}`;
}

const isOverdue = (task) => Boolean(task.due) && daysFromToday(task.due) < 0 && !task.done;

/* --------------------------------------------------------------- queries */
function baseMatch(task) {
  switch (state.view.type) {
    case 'myday':
      return Boolean(task.myDay);
    case 'important':
      return Boolean(task.important);
    case 'planned':
      return Boolean(task.due);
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
    case 'important':
      return arr.sort((a, b) => Number(b.important || 0) - Number(a.important || 0) || byOrder(a, b));
    case 'created':
      return arr.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    case 'alpha':
      return arr.sort((a, b) => String(a.title).localeCompare(String(b.title)));
    default:
      return arr.sort(byOrder);
  }
}

const activeTasks = () => sortTasks(state.tasks.filter((t) => baseMatch(t) && !t.done && matchesSearch(t)));
const doneTasks = () => sortTasks(state.tasks.filter((t) => baseMatch(t) && t.done && matchesSearch(t)));

function mainTasks() {
  if (searching()) return sortTasks([...activeTasks(), ...doneTasks()]);
  return activeTasks();
}

const selectedTask = () => state.tasks.find((t) => t.id === state.selectedId) || null;

/* ------------------------------------------------------------- rendering */
function render() {
  renderRail();
  renderPane();
  renderDetail();
}

function renderRail() {
  const open = state.tasks.filter((t) => !t.done);
  const counts = {
    myday: open.filter((t) => t.myDay).length,
    important: open.filter((t) => t.important).length,
    planned: open.filter((t) => t.due).length,
    tasks: open.length,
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
        return `<button class="nav-item${active ? ' active' : ''}" data-list="${l.id}" type="button">
        <span class="nav-icon" style="color:${listColor(l.id)}">${icon('list')}</span>
        <span class="nav-label">${escapeHtml(l.name)}</span>
        ${n ? `<span class="nav-count">${n}</span>` : ''}
        <span class="nav-edit" data-edit-list="${l.id}" role="button" tabindex="0" aria-label="Edit list ${escapeHtml(l.name)}">⋯</span>
      </button>`;
      })
      .join('') || '<div class="nav-empty" style="padding:6px 10px;font-size:12.5px;color:var(--muted-2)">No lists yet</div>';
}

function viewTitle() {
  if (state.view.type === 'list') return listName(state.view.id);
  const found = VIEWS.find((v) => v.id === state.view.type);
  return found ? found.label : 'Tasks';
}

function renderPane() {
  const main = mainTasks();
  const done = searching() ? [] : doneTasks();

  dom.viewTitle.textContent = viewTitle();
  dom.sort.value = state.sort;
  dom.completedLabel.textContent = `Completed ${done.length ? `(${done.length})` : ''}`.trim();
  dom.completedWrap.hidden = done.length === 0;
  dom.completedList.innerHTML = state.showCompleted ? done.map(taskRow).join('') : '';
  dom.completedToggle.setAttribute('aria-expanded', String(state.showCompleted));

  dom.taskList.innerHTML = main.map(taskRow).join('');

  const isEmpty = main.length === 0 && done.length === 0;
  dom.empty.hidden = !isEmpty;
  if (isEmpty) {
    if (state.loadError) {
      dom.emptyTitle.textContent = 'Could not load your tasks';
      dom.emptyText.textContent = state.loadError;
    } else if (state.loading) {
      dom.emptyTitle.textContent = 'Loading your tasks…';
      dom.emptyText.textContent = 'Connecting to your account.';
    } else if (state.search) {
      dom.emptyTitle.textContent = 'No matches';
      dom.emptyText.textContent = `Nothing found for “${state.search}”.`;
    } else {
      dom.emptyTitle.textContent = 'Nothing here yet';
      dom.emptyText.textContent = 'Add your first task below.';
    }
  }

  const openCount = state.tasks.filter((t) => !t.done).length;
  document.title = openCount ? `(${openCount}) To-Do` : 'To-Do';
}

function taskRow(task) {
  const overdue = isOverdue(task);
  const due = task.due ? `<div class="task-meta${overdue ? ' overdue' : ''}">${icon('calendar', 13)}<span>${escapeHtml(dueText(task.due))}</span></div>` : '';
  const steps = (task.subtasks || []).length;
  const stepsDone = (task.subtasks || []).filter((s) => s.done).length;
  const stepsLine = steps ? `<div class="task-steps">${stepsDone} of ${steps} steps</div>` : '';
  return `<div class="task${task.done ? ' done' : ''}${task.id === state.selectedId ? ' selected' : ''}" data-id="${task.id}" role="listitem" draggable="${state.sort === 'manual' && !state.search}">
    <button class="task-check" data-act="toggle" type="button" aria-label="${task.done ? 'Mark as not done' : 'Mark as done'}" aria-pressed="${task.done}">${icon('check', 12)}</button>
    <div class="task-body" data-act="select" role="button" tabindex="0">
      <div class="task-title">${escapeHtml(task.title)}</div>
      ${due}${stepsLine}
    </div>
    <button class="icon-btn star-btn${task.important ? ' on' : ''}" data-act="star" type="button" aria-label="Mark important" aria-pressed="${Boolean(task.important)}">${icon(task.important ? 'starFill' : 'star', 16)}</button>
  </div>`;
}

function renderDetail() {
  const task = selectedTask();
  const open = Boolean(task);
  dom.app.classList.toggle('detail-open', open);
  dom.detail.hidden = !open;
  if (!task) return;

  if (document.activeElement !== dom.dTitle) dom.dTitle.value = task.title;
  dom.dTitle.classList.toggle('done', Boolean(task.done));
  dom.dCheck.classList.toggle('done', Boolean(task.done));
  dom.dCheck.setAttribute('aria-pressed', String(Boolean(task.done)));

  dom.dStar.classList.toggle('on', Boolean(task.important));
  dom.dStar.innerHTML = icon(task.important ? 'starFill' : 'star', 17);
  dom.dStar.setAttribute('aria-pressed', String(Boolean(task.important)));

  dom.dMyDayLabel.textContent = task.myDay ? 'Added to My Day' : 'Add to My Day';
  dom.dMyDay.classList.toggle('due-set', Boolean(task.myDay));

  dom.dDue.value = task.due || '';
  dom.dDueLabel.textContent = task.due ? `Due ${dueText(task.due)}` : 'Add due date';
  dom.dDueRow.classList.toggle('due-set', Boolean(task.due));
  dom.dDueRow.classList.toggle('overdue', isOverdue(task));
  dom.dDueClear.hidden = !task.due;

  dom.dRepeat.value = task.repeat || 'none';
  if (document.activeElement !== dom.dNotes) dom.dNotes.value = task.notes || '';

  const created = task.createdAt ? new Date(task.createdAt) : null;
  if (created && !Number.isNaN(created.getTime())) {
    const weekday = created.toLocaleDateString('en-GB', { weekday: 'short' });
    const dayMonth = created.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    dom.dCreated.textContent = `Created on ${weekday}, ${dayMonth}`;
  } else {
    dom.dCreated.textContent = '';
  }

  renderSteps(task);
}

function renderSteps(task) {
  const steps = task.subtasks || [];
  dom.stepList.innerHTML = steps
    .map(
      (s, i) => `<div class="step${s.done ? ' done' : ''}" data-step="${s.id}">
      <button class="task-check" data-step-act="toggle" type="button" aria-label="Toggle step">${icon('check', 10)}</button>
      <input class="step-input" value="${escapeHtml(s.title)}" data-step-act="rename" data-index="${i}" aria-label="Step">
      <button class="icon-btn tiny step-del" data-step-act="delete" type="button" aria-label="Delete step">${icon('x', 13)}</button>
    </div>`,
    )
    .join('');
}

/* --------------------------------------------------------------- writes */
async function updateTask(id, patch) {
  if (!store) return;
  await run(() => store.updateTask(id, patch), 'Could not save the task');
}

function repeatNextDue(iso, repeat) {
  if (!iso) return null;
  if (repeat === 'daily') return addDaysISO(iso, 1);
  if (repeat === 'weekly') return addDaysISO(iso, 7);
  if (repeat === 'monthly') {
    const d = fromISO(iso);
    d.setMonth(d.getMonth() + 1);
    return toISO(d);
  }
  return null;
}

async function toggleTask(task) {
  if (!store) return;
  const done = !task.done;
  await updateTask(task.id, { done, doneAt: done ? new Date().toISOString() : null });

  if (done && task.repeat && task.repeat !== 'none') {
    const nextDue = repeatNextDue(task.due, task.repeat);
    if (nextDue) {
      await run(
        () =>
          store.addTask({
            title: task.title,
            notes: task.notes || '',
            listId: task.listId,
            due: nextDue,
            important: task.important,
            myDay: false,
            repeat: task.repeat,
            labels: task.labels || [],
            subtasks: (task.subtasks || []).map((s) => ({ ...s, done: false, id: Math.random().toString(36).slice(2, 9) })),
            order: nextOrder(),
          }),
        'Could not repeat the task',
      );
      showToast(`Repeated for ${dueText(nextDue)}`);
    }
  }
}

async function deleteTask(task) {
  if (!store) return;
  const snapshot = { ...task };
  try {
    await store.removeTask(task.id);
  } catch (err) {
    console.error(err);
    showToast(`Could not delete the task: ${err.message || err}`, { type: 'error' });
    return;
  }
  if (state.selectedId === task.id) state.selectedId = null;
  render();
  showToast(`Deleted “${short(snapshot.title)}”`, {
    actionLabel: 'Undo',
    duration: 5000,
    onAction: () => run(() => store.addTask({ ...snapshot, id: undefined }), 'Could not restore the task'),
  });
}

async function clearCompleted() {
  if (!store) return;
  const targets = doneTasks();
  if (!targets.length) return;
  if (!window.confirm(`Delete ${targets.length} completed task${targets.length === 1 ? '' : 's'}? This cannot be undone.`)) return;
  try {
    await Promise.all(targets.map((t) => store.removeTask(t.id)));
  } catch (err) {
    console.error(err);
    showToast(`Could not clear completed tasks: ${err.message || err}`, { type: 'error' });
    return;
  }
  showToast(`Cleared ${targets.length} completed task${targets.length === 1 ? '' : 's'}`);
}

function addTaskFromInput() {
  const raw = dom.quickInput.value.trim();
  if (!raw || !store) return;
  const parsed = parseQuickAdd(raw);
  let due = parsed.due;
  if (!due && state.view.type === 'planned') due = todayISO();
  if (!due && state.view.type === 'myday') due = todayISO();
  const listId = state.view.type === 'list' ? state.view.id : 'inbox';

  dom.quickInput.value = '';
  run(
    () =>
      store.addTask({
        title: parsed.title,
        due,
        labels: parsed.labels,
        important: state.view.type === 'important' ? true : parsed.priority <= 2,
        myDay: state.view.type === 'myday',
        listId,
        order: nextOrder(),
      }),
    'Could not add the task',
  );
  dom.quickInput.focus();
}

/* ---------------------------------------------------------------- steps */
async function addStep(task) {
  if (!task) return;
  const step = { id: Math.random().toString(36).slice(2, 9), title: '', done: false };
  await updateTask(task.id, { subtasks: [...(task.subtasks || []), step] });
  const input = dom.stepList.querySelector(`.step[data-step="${step.id}"] .step-input`);
  if (input) input.focus();
}

async function onStepAction(event) {
  const task = selectedTask();
  if (!task) return;
  const el = event.target.closest('[data-step-act]');
  if (!el) return;
  const row = el.closest('.step');
  const stepId = row.dataset.step;
  const steps = (task.subtasks || []).map((s) => ({ ...s }));
  const index = steps.findIndex((s) => s.id === stepId);
  if (index < 0) return;

  if (el.dataset.stepAct === 'toggle') {
    steps[index].done = !steps[index].done;
    await updateTask(task.id, { subtasks: steps });
  } else if (el.dataset.stepAct === 'delete') {
    steps.splice(index, 1);
    await updateTask(task.id, { subtasks: steps });
  }
}

const saveStepTitle = debounce(async (taskId, index, value) => {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  const steps = (task.subtasks || []).map((s) => ({ ...s }));
  if (!steps[index]) return;
  steps[index].title = value;
  await updateTask(taskId, { subtasks: steps });
}, 400);

/* ---------------------------------------------------------------- lists */
function openListDialog(listId = null) {
  state.editingListId = listId;
  const list = listId ? state.lists.find((l) => l.id === listId) : null;
  dom.listDialogTitle.textContent = list ? 'Rename list' : 'New list';
  dom.listName.value = list ? list.name : '';
  dom.deleteListBtn.hidden = !list;
  dom.listDialog.showModal();
  dom.listName.focus();
  dom.listName.select();
}

async function saveList() {
  const name = dom.listName.value.trim();
  if (!name || !store) return;
  const id = state.editingListId;
  dom.listDialog.close();
  if (id) {
    await run(() => store.updateList(id, { name }), 'Could not rename the list');
  } else {
    const newId = await run(() => store.addList(name), 'Could not create the list');
    if (newId) setView('list', newId);
  }
}

async function deleteList() {
  const id = state.editingListId;
  if (!id || !store) return;
  if (!window.confirm(`Delete “${listName(id)}”? Its tasks move to Tasks.`)) return;
  dom.listDialog.close();
  state.view = { type: 'tasks', id: null };
  await run(() => store.removeList(id), 'Could not delete the list');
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
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.tasks)) throw new Error('This file has no "tasks" array.');
    if (!window.confirm(`Replace all current tasks with ${data.tasks.length} task(s) from this file?`)) return;
    await store.replaceAll({ tasks: data.tasks, lists: Array.isArray(data.lists) ? data.lists : [] });
    dom.dataDialog.close();
    showToast('Backup restored');
  } catch (err) {
    console.error(err);
    showToast(`Import failed: ${err.message}`, { type: 'error' });
  }
}

/* ---------------------------------------------------------------- theme */
function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  const next = theme === 'dark' ? 'light' : 'dark';
  dom.themeBtn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon', 17);
  dom.themeBtn.setAttribute('aria-label', `Switch to ${next} theme`);
  dom.themeBtn.title = `Switch to ${next} theme`;
  try {
    localStorage.setItem('todo-app.theme', theme);
  } catch (err) {
    console.warn('Theme could not be saved', err);
  }
}

/* -------------------------------------------------------------- account */
function initialsOf(label) {
  const clean = String(label || '').replace(/@.*$/, '').trim();
  if (!clean) return '';
  const words = clean.split(/[\s._-]+/).filter(Boolean);
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('').slice(0, 2);
}

function setAccountUI(user) {
  const name = user ? user.displayName || user.email || '' : '';
  const initials = initialsOf(name);
  dom.accountName.textContent = name;
  dom.accountName.hidden = !name;
  dom.menuName.textContent = name || 'Account';
  dom.menuSub.textContent = user ? user.email || '' : '';
  dom.menuSub.hidden = !(user && user.email);
  dom.accountBtn.innerHTML = initials ? escapeHtml(initials) : icon('user', 18);
  dom.accountBtn.title = name || 'Account';
  dom.changePwBtn.hidden = !user;
  dom.signOutBtn.hidden = !user;
}

function openAccountMenu() {
  const rect = dom.accountBtn.getBoundingClientRect();
  dom.accountMenu.hidden = false;
  dom.accountMenu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 244))}px`;
  dom.accountMenu.style.top = `${rect.bottom + 6}px`;
  dom.accountBtn.setAttribute('aria-expanded', 'true');
}

function closeAccountMenu() {
  dom.accountMenu.hidden = true;
  dom.accountBtn.setAttribute('aria-expanded', 'false');
}

/* ----------------------------------------------------------- sign in flow */
function setAuthMode(mode) {
  authMode = mode;
  const signup = mode === 'signup';
  dom.authTitle.textContent = signup ? 'Create an account' : 'Sign in';
  dom.authSub.textContent = signup
    ? 'Your tasks follow this account on every device.'
    : 'Use your email and password to open your tasks.';
  dom.authNameField.hidden = !signup;
  dom.authToggle.textContent = signup ? 'I already have an account' : 'Create an account';
  dom.authPassword.setAttribute('autocomplete', signup ? 'new-password' : 'current-password');

  if (authFailed) {
    dom.authSubmit.textContent = 'Unavailable';
    dom.authSubmit.disabled = true;
    showAuthError(authFailureMessage);
    return;
  }
  dom.authSubmit.textContent = authReady ? (signup ? 'Create account' : 'Sign in') : 'Connecting…';
  dom.authSubmit.disabled = !authReady;
  showAuthError('');
}

function showAuthError(message) {
  dom.authError.textContent = message || '';
  dom.authError.hidden = !message;
}

function showAuthScreen() {
  setAuthMode('signin');
  dom.authScreen.hidden = false;
  dom.resetForm.hidden = true;
  dom.authForm.hidden = false;
  dom.app.setAttribute('aria-hidden', 'true');
}

function hideAuthScreen() {
  dom.authScreen.hidden = true;
  dom.app.removeAttribute('aria-hidden');
  dom.resetForm.hidden = true;
  dom.authForm.hidden = false;
  showAuthError('');
}

/* ------------------------------------------------------------ boot splash */
function showBootSplash(text = 'Loading your tasks…') {
  if (!dom.bootSplash) return;
  dom.bootText.textContent = text;
  dom.bootSplash.hidden = false;
}

function hideBootSplash() {
  if (dom.bootSplash) dom.bootSplash.hidden = true;
}

/* ------------------------------------------------------- password reset mail */
function openReset() {
  dom.authForm.hidden = true;
  dom.resetForm.hidden = false;
  dom.resetEmail.value = dom.authEmail.value.trim();
  dom.resetError.hidden = true;
  dom.resetOk.hidden = true;
  dom.resetEmail.focus();
}

function closeReset() {
  dom.resetForm.hidden = true;
  dom.authForm.hidden = false;
  dom.authEmail.focus();
}

async function handleResetSubmit(event) {
  event.preventDefault();
  const email = dom.resetEmail.value.trim();
  dom.resetError.hidden = true;
  dom.resetOk.hidden = true;
  const fail = (message) => {
    dom.resetError.textContent = message;
    dom.resetError.hidden = false;
  };
  if (!email) return fail('Enter your email address.');
  if (!authApi) return fail('Still connecting to the sign-in service. Try again in a moment.');

  dom.resetSubmit.disabled = true;
  try {
    await authApi.sendReset(email);
    dom.resetOk.textContent = `If an account exists for ${email}, a reset link is on its way. Check the inbox and the spam folder.`;
    dom.resetOk.hidden = false;
  } catch (err) {
    console.error(err);
    fail(friendlyAuthError(err));
  } finally {
    dom.resetSubmit.disabled = false;
  }
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  if (!authApi) {
    showAuthError('Still connecting to the sign-in service. Try again in a moment.');
    return;
  }
  const email = dom.authEmail.value.trim();
  const password = dom.authPassword.value;
  if (!email) return showAuthError('Enter your email address.');
  if (password.length < 6) return showAuthError('Use at least 6 characters for the password.');

  dom.authSubmit.disabled = true;
  showAuthError('');
  try {
    if (authMode === 'signup') {
      state.pendingSeed = true;
      await authApi.signUp(email, password, dom.authName.value);
      showToast('Account created');
    } else {
      await authApi.signIn(email, password);
    }
    dom.authForm.reset();
  } catch (err) {
    console.error(err);
    state.pendingSeed = false;
    showAuthError(friendlyAuthError(err));
  } finally {
    dom.authSubmit.disabled = false;
  }
}

/* -------------------------------------------------------- change password */
function openPasswordDialog() {
  closeAccountMenu();
  dom.pwEmail.value = (state.authUser && state.authUser.email) || dom.authEmail.value || '';
  dom.pwCurrent.value = '';
  dom.pwNew.value = '';
  dom.pwConfirm.value = '';
  dom.pwError.hidden = true;
  dom.pwDialog.showModal();
  if (state.authUser) dom.pwCurrent.focus();
  else dom.pwEmail.focus();
}

async function savePassword(event) {
  event.preventDefault();
  const fail = (message) => {
    dom.pwError.textContent = message;
    dom.pwError.hidden = false;
  };
  const email = dom.pwEmail.value.trim();
  const current = dom.pwCurrent.value;
  const next = dom.pwNew.value;
  if (!email) return fail('Enter the account email.');
  if (!current) return fail('Enter your current password.');
  if (next.length < 6) return fail('Use at least 6 characters for the new password.');
  if (next !== dom.pwConfirm.value) return fail('The two new passwords do not match.');
  if (next === current) return fail('Choose a password different from the current one.');
  if (!authApi) return fail('Still connecting to the sign-in service. Try again in a moment.');

  dom.pwSaveBtn.disabled = true;
  dom.pwError.hidden = true;
  try {
    await authApi.changePassword(email, current, next);
    dom.pwDialog.close();
    dom.pwForm.reset();
    showToast('Password updated');
    hideAuthScreen();
  } catch (err) {
    console.error(err);
    fail(friendlyAuthError(err));
  } finally {
    dom.pwSaveBtn.disabled = false;
  }
}

/* ----------------------------------------------------------------- stores */
function subscribeToStore() {
  if (unsubscribeStore) unsubscribeStore();
  unsubscribeStore = store.subscribe(async (snap) => {
    state.tasks = snap.tasks;
    state.lists = snap.lists;
    state.loading = Boolean(snap.loading);
    if (state.view.type === 'list' && !snap.loading && !snap.lists.some((l) => l.id === state.view.id)) {
      state.view = { type: 'tasks', id: null };
      saveView();
    }
    if (!snap.loading) state.loadError = '';
    if (state.selectedId && !state.tasks.some((t) => t.id === state.selectedId)) state.selectedId = null;
    render();
    if (state.pendingSeed && !snap.loading) {
      state.pendingSeed = false;
      if (!snap.tasks.length && !snap.lists.length) {
        await run(() => seedStarterContent(store), 'Could not add the starter tasks');
      }
    }
  });
}

function teardownStore() {
  if (unsubscribeStore) {
    unsubscribeStore();
    unsubscribeStore = null;
  }
  if (store && typeof store.stop === 'function') store.stop();
  store = null;
  state.tasks = [];
  state.lists = [];
  state.selectedId = null;
  state.loading = false;
  state.pendingSeed = false;
  state.view = { type: 'tasks', id: null };
  render();
}

/* ------------------------------------------------------- offline / install */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !local) return;

  // A new service worker taking over reloads the page once, so a deploy is never
  // hidden behind an old cached copy.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });

  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      reg.update().catch(() => {});
    } catch (err) {
      console.warn('Offline support not registered:', err);
    }
  });
}

/* ------------------------------------------------------------- navigation */
const VIEW_KEY = 'todo-app.view';

function saveView() {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(state.view));
  } catch (err) {
    /* storage may be unavailable; the view just won't be remembered */
  }
}

function restoreView() {
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved && typeof saved.type === 'string') state.view = { type: saved.type, id: saved.id ?? null };
  } catch (err) {
    /* ignore a corrupt entry */
  }
}

function setView(type, id = null) {
  state.view = { type, id };
  saveView();
  state.showCompleted = false;
  state.search = '';
  dom.search.value = '';
  closeRail();
  render();
}

function openRail() {
  document.body.classList.add('rail-open');
  if (dom.scrim) dom.scrim.hidden = false;
}

function closeRail() {
  document.body.classList.remove('rail-open');
  if (dom.scrim) dom.scrim.hidden = true;
}

function selectTask(id) {
  state.selectedId = id;
  render();
}

/* ----------------------------------------------------------------- events */
function bindEvents() {
  dom.smartNav.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-view]');
    if (btn) setView(btn.dataset.view);
  });

  dom.listNav.addEventListener('click', (event) => {
    const edit = event.target.closest('[data-edit-list]');
    if (edit) {
      event.stopPropagation();
      openListDialog(edit.dataset.editList);
      return;
    }
    const btn = event.target.closest('[data-list]');
    if (btn) setView('list', btn.dataset.list);
  });

  dom.listsToggle.addEventListener('click', () => {
    state.listsOpen = !state.listsOpen;
    dom.listsToggle.setAttribute('aria-expanded', String(state.listsOpen));
  });

  $('#newListBtn').addEventListener('click', () => openListDialog(null));
  $('#menuBtn').addEventListener('click', openRail);
  if (dom.scrim) dom.scrim.addEventListener('click', closeRail);

  dom.themeBtn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
  dom.themeMenuBtn.addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    closeAccountMenu();
  });

  dom.accountBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (dom.accountMenu.hidden) openAccountMenu();
    else closeAccountMenu();
  });
  dom.accountMore.addEventListener('click', (event) => {
    event.stopPropagation();
    if (dom.accountMenu.hidden) openAccountMenu();
    else closeAccountMenu();
  });
  document.addEventListener('click', (event) => {
    if (!event.target.closest('#accountMenu') && !event.target.closest('#accountBtn') && !event.target.closest('#accountMore')) {
      closeAccountMenu();
    }
  });

  dom.changePwBtn.addEventListener('click', openPasswordDialog);
  dom.backupBtn.addEventListener('click', () => {
    closeAccountMenu();
    dom.dataDialog.showModal();
  });
  dom.signOutBtn.addEventListener('click', async () => {
    closeAccountMenu();
    if (!authApi) return;
    await run(() => authApi.signOut(), 'Could not sign out');
  });

  dom.authForm.addEventListener('submit', handleAuthSubmit);
  dom.authToggle.addEventListener('click', () => setAuthMode(authMode === 'signup' ? 'signin' : 'signup'));
  dom.forgotBtn.addEventListener('click', () => {
    setAuthMode('signin');
    openReset();
  });
  dom.resetForm.addEventListener('submit', handleResetSubmit);
  dom.resetBack.addEventListener('click', closeReset);
  dom.pwForm.addEventListener('submit', savePassword);
  $('#pwCancelBtn').addEventListener('click', () => dom.pwDialog.close());

  dom.listForm.addEventListener('submit', (event) => {
    event.preventDefault();
    saveList();
  });
  $('#cancelListBtn').addEventListener('click', () => dom.listDialog.close());
  dom.deleteListBtn.addEventListener('click', deleteList);

  $('#closeDataBtn').addEventListener('click', () => dom.dataDialog.close());
  $('#exportBtn').addEventListener('click', exportJson);
  $('#importBtn').addEventListener('click', () => dom.importFile.click());
  dom.importFile.addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (file) importJson(file);
  });
  dom.clearAllBtn.addEventListener('click', async () => {
    if (!store) return;
    if (!window.confirm('Delete all tasks? Lists and settings stay. This cannot be undone.')) return;
    dom.dataDialog.close();
    state.selectedId = null;
    await run(() => store.clearAll(), 'Could not delete the tasks');
    showToast('All tasks deleted');
  });

  dom.search.addEventListener('input', (event) => {
    state.search = event.target.value;
    render();
  });

  dom.sort.addEventListener('change', (event) => {
    state.sort = event.target.value;
    render();
  });

  dom.quickForm.addEventListener('submit', (event) => {
    event.preventDefault();
    addTaskFromInput();
  });

  dom.completedToggle.addEventListener('click', () => {
    state.showCompleted = !state.showCompleted;
    renderPane();
  });
  dom.clearCompletedBtn.addEventListener('click', clearCompleted);

  dom.taskList.addEventListener('click', onTaskClick);
  dom.completedList.addEventListener('click', onTaskClick);
  dom.taskList.addEventListener('keydown', onTaskKey);

  // detail pane
  dom.dClose.addEventListener('click', () => selectTask(null));
  dom.dCheck.addEventListener('click', () => {
    const task = selectedTask();
    if (task) toggleTask(task);
  });
  dom.dStar.addEventListener('click', () => {
    const task = selectedTask();
    if (task) updateTask(task.id, { important: !task.important });
  });
  dom.dMyDay.addEventListener('click', () => {
    const task = selectedTask();
    if (task) updateTask(task.id, { myDay: !task.myDay });
  });
  dom.dDue.addEventListener('change', () => {
    const task = selectedTask();
    if (task) updateTask(task.id, { due: dom.dDue.value || null });
  });
  dom.dDueClear.addEventListener('click', () => {
    const task = selectedTask();
    if (task) updateTask(task.id, { due: null });
  });
  dom.dRepeat.addEventListener('change', () => {
    const task = selectedTask();
    if (task) updateTask(task.id, { repeat: dom.dRepeat.value });
  });
  dom.dDelete.addEventListener('click', () => {
    const task = selectedTask();
    if (task) deleteTask(task);
  });
  dom.addStepBtn.addEventListener('click', () => addStep(selectedTask()));
  dom.stepList.addEventListener('click', onStepAction);
  dom.stepList.addEventListener('input', (event) => {
    const input = event.target.closest('[data-step-act="rename"]');
    const task = selectedTask();
    if (!input || !task) return;
    saveStepTitle(task.id, Number(input.dataset.index), input.value);
  });

  dom.dTitle.addEventListener(
    'input',
    debounce(() => {
      const task = selectedTask();
      const value = dom.dTitle.value.trim();
      if (task && value && value !== task.title) updateTask(task.id, { title: value });
    }, 400),
  );
  dom.dNotes.addEventListener(
    'input',
    debounce(() => {
      const task = selectedTask();
      if (task) updateTask(task.id, { notes: dom.dNotes.value });
    }, 500),
  );

  bindDragAndDrop();

  document.addEventListener('keydown', (event) => {
    const tag = (event.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || event.target.isContentEditable;
    if (event.key === 'Escape') {
      if (!typing) {
        closeRail();
        closeAccountMenu();
        if (state.selectedId) selectTask(null);
      }
      return;
    }
    if (typing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === '/') {
      event.preventDefault();
      dom.search.focus();
    } else if (event.key === 'n' || event.key === 'N') {
      event.preventDefault();
      dom.quickInput.focus();
    }
  });
}

function onTaskClick(event) {
  const actionEl = event.target.closest('[data-act]');
  const row = event.target.closest('.task');
  if (!actionEl || !row) return;
  const task = state.tasks.find((t) => t.id === row.dataset.id);
  if (!task) return;
  const act = actionEl.dataset.act;
  if (act === 'toggle') toggleTask(task);
  else if (act === 'star') updateTask(task.id, { important: !task.important });
  else if (act === 'select') selectTask(task.id);
}

function onTaskKey(event) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const body = event.target.closest('.task-body');
  if (!body) return;
  event.preventDefault();
  const row = body.closest('.task');
  if (row) selectTask(row.dataset.id);
}

/* ------------------------------------------------------- drag to reorder */
function bindDragAndDrop() {
  let dragId = null;

  dom.taskList.addEventListener('dragstart', (event) => {
    const row = event.target.closest('.task');
    if (!row || row.getAttribute('draggable') !== 'true') return;
    dragId = row.dataset.id;
    row.classList.add('dragging');
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', dragId);
    }
  });

  dom.taskList.addEventListener('dragover', (event) => {
    if (!dragId) return;
    event.preventDefault();
    const dragging = dom.taskList.querySelector('.dragging');
    const over = event.target.closest('.task');
    if (!dragging || !over || over === dragging) return;
    const rect = over.getBoundingClientRect();
    const after = event.clientY > rect.top + rect.height / 2;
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

/* ------------------------------------------------------------------ init */
function paintStaticChrome() {
  if (dom.stamp) dom.stamp.textContent = `v${APP_VERSION} · ${BUILD_STAMP}`;
  restoreView();
  let saved = null;
  try {
    saved = localStorage.getItem('todo-app.theme');
  } catch (err) {
    console.warn('Theme could not be read', err);
  }
  applyTheme(saved === 'light' || saved === 'dark' ? saved : 'dark');
}

async function init() {
  dom.scrim = $('#scrim');
  paintStaticChrome();
  bindEvents();
  render();
  registerServiceWorker();

  if (!authEnabled) {
    // Accounts only: with no Firebase config there is nothing to sign in to.
    hideBootSplash();
    showAuthScreen();
    authFailed = true;
    authFailureMessage = 'Sign-in is not set up yet. Add your Firebase project values to js/config.js, then reload.';
    dom.authSubmit.textContent = 'Unavailable';
    dom.authSubmit.disabled = true;
    showAuthError(authFailureMessage);
    return;
  }

  // The splash must never outlive a failed or hanging SDK load, so the timers
  // start before anything is awaited.
  showBootSplash('Checking your session…');
  let bootSettled = false;
  const bootSlow = setTimeout(() => {
    if (!bootSettled) showBootSplash('Still connecting to Firebase…');
  }, 4000);
  const bootFallback = setTimeout(() => {
    if (bootSettled) return;
    bootSettled = true;
    hideBootSplash();
    showAuthScreen();
    showAuthError(
      'Still connecting to Firebase. If this keeps happening, an ad-blocker, a school/office network or a browser extension may be blocking gstatic.com — try a private window.',
    );
  }, 12000);

  const finishBoot = () => {
    bootSettled = true;
    clearTimeout(bootSlow);
    clearTimeout(bootFallback);
  };

  try {
    authApi = await createAuth();
    authReady = Boolean(authApi);
    setAuthMode(authMode);
  } catch (err) {
    console.error(err);
    finishBoot();
    authReady = false;
    authFailed = true;
    authFailureMessage = /import|fetch|network|reach|module/i.test(String(err.message || ''))
      ? 'Could not load Firebase. An ad-blocker or network filter may be blocking gstatic.com; try a private window, and check the values in js/config.js.'
      : friendlyAuthError(err);
    hideBootSplash();
    dom.authSubmit.disabled = true;
    dom.authSubmit.textContent = 'Unavailable';
    showAuthError(authFailureMessage);
    showAuthScreen();
    return;
  }

  // Never show the sign-in card until Firebase has answered, otherwise every
  // refresh flashes a login page at a user who is already signed in.
  const firstAnswer = setTimeout(() => {
    if (state.authResolved) return;
    state.authResolved = true;
    finishBoot();
    hideBootSplash();
    showAuthScreen();
  }, 9000);

  authApi.onChange(async (user) => {
    state.authResolved = true;
    clearTimeout(firstAnswer);
    finishBoot();
    hideBootSplash();
    state.authUser = user;
    setAccountUI(user);
    if (!user) {
      teardownStore();
      showAuthScreen();
      return;
    }
    hideAuthScreen();
    try {
      store = await createFirebaseStore(user.uid, (err) => {
        const raw = String((err && err.message) || err);
        state.loadError = /permission|insufficient/i.test(raw)
          ? 'Firestore refused the request. Publish the rules from firestore.rules in the Firebase console (Firestore → Rules → Publish), then reload.'
          : /network|unavailable|offline/i.test(raw)
            ? 'No connection to Firestore. Check your network, then reload.'
            : raw;
        render();
      });
      subscribeToStore();
    } catch (err) {
      console.error(err);
      showToast(`Could not load your tasks: ${err.message || err}`, { type: 'error' });
    }
  });
}

init();
