/**
 * Data layer. One interface, two backends:
 *
 *   LocalStore     - localStorage, one device, no account
 *   FirebaseStore  - Firestore under users/{uid}, one account, realtime
 *
 * app.js only talks to the methods below, so the UI does not care which one is
 * active. The sample tasks are ordinary tasks that a new account (or a fresh
 * browser) starts with.
 */

import { todayISO, addDaysISO } from './dates.js';
import { getFirebase } from './firebase.js';

const LS_KEY = 'todo-app.v1';

export const uid = () =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

const nowISO = () => new Date().toISOString();

function emptyTask(data = {}) {
  return {
    title: '',
    notes: '',
    listId: 'inbox',
    due: null,
    priority: 4,
    labels: [],
    done: false,
    doneAt: null,
    order: 0,
    important: false,
    myDay: false,
    repeat: 'none',
    subtasks: [],
    ...data,
    id: data.id || uid(),
    createdAt: data.createdAt || nowISO(),
    updatedAt: nowISO(),
  };
}

/** Starter content: 3 lists and 13 tasks, dated relative to today. */
export function starterContent() {
  const t = todayISO();
  const lists = [
    { name: 'Work', order: 0 },
    { name: 'Personal', order: 1 },
    { name: 'College', order: 2 },
  ];
  const tasks = [
    emptyTask({ title: 'Set up the Firebase project', listId: 'work', due: addDaysISO(t, -2), done: true, doneAt: nowISO(), order: 0, priority: 3 }),
    emptyTask({ title: 'Finish the task list UI', listId: 'work', due: t, priority: 1, labels: ['dev'], order: 1, important: true, myDay: true }),
    emptyTask({ title: 'Review pull requests', listId: 'work', due: addDaysISO(t, 1), priority: 2, labels: ['dev'], order: 2, notes: 'Two open PRs from the weekend.' }),
    emptyTask({ title: 'Write the project report', listId: 'college', due: addDaysISO(t, 2), priority: 1, labels: ['college'], order: 3 }),
    emptyTask({ title: 'Submit the assignment', listId: 'college', due: addDaysISO(t, 5), priority: 2, labels: ['college'], order: 4, important: true }),
    emptyTask({ title: 'Prepare the viva slides', listId: 'college', due: addDaysISO(t, 6), priority: 3, labels: ['college'], order: 5 }),
    emptyTask({ title: 'Buy groceries', listId: 'inbox', due: t, priority: 3, order: 6, myDay: true }),
    emptyTask({ title: 'Call home', listId: 'inbox', due: t, priority: 2, order: 7 }),
    emptyTask({ title: 'Read 20 pages', listId: 'inbox', priority: 4, labels: ['habit'], order: 8 }),
    emptyTask({ title: 'Renew the bike insurance', listId: 'inbox', due: addDaysISO(t, 6), priority: 3, order: 9 }),
    emptyTask({ title: 'Book a dentist appointment', listId: 'inbox', due: addDaysISO(t, 3), priority: 3, order: 10, notes: 'Ask for a morning slot.' }),
    emptyTask({ title: 'Plan the weekend trip', listId: 'personal', due: addDaysISO(t, 4), priority: 4, order: 11 }),
    emptyTask({ title: 'Pay the electricity bill', listId: 'personal', due: addDaysISO(t, 8), priority: 2, order: 12 }),
  ];
  return { lists, tasks };
}

/** Add the starter lists and tasks through whichever store is active. */
export async function seedStarterContent(store) {
  const { lists, tasks } = starterContent();
  const idMap = new Map();
  for (const list of lists) {
    const id = await store.addList(list.name);
    if (id) idMap.set(list.name.toLowerCase(), id);
  }
  for (const task of tasks) {
    const { id, ...rest } = task;
    const listId = idMap.get(String(task.listId).toLowerCase()) || 'inbox';
    await store.addTask({ ...rest, listId });
  }
}

/* ------------------------------------------------------------ this device */

export class LocalStore {
  mode = 'local';
  #tasks = [];
  #lists = [];
  #subs = new Set();

  constructor() {
    this.#load();
  }

  #load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        this.#tasks = Array.isArray(data.tasks) ? data.tasks : [];
        this.#lists = Array.isArray(data.lists) ? data.lists : [];
        return;
      }
    } catch (err) {
      console.warn('Saved tasks could not be read, starting fresh.', err);
    }
    const { lists, tasks } = starterContent();
    this.#lists = lists.map((l) => ({ ...l, id: uid() }));
    this.#tasks = tasks.map((t) => {
      const listId = t.listId === 'inbox' ? 'inbox' : this.#lists.find((l) => l.name.toLowerCase() === String(t.listId).toLowerCase())?.id || 'inbox';
      return { ...t, listId };
    });
    this.#save();
  }

  #save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ tasks: this.#tasks, lists: this.#lists }));
    } catch (err) {
      console.warn('Could not save to localStorage (quota or private mode).', err);
    }
  }

  #emit() {
    const snap = this.snapshot();
    this.#subs.forEach((fn) => fn(snap));
  }

  snapshot() {
    return {
      tasks: this.#tasks.map((t) => ({ ...t })),
      lists: this.#lists.map((l) => ({ ...l })),
    };
  }

  subscribe(fn) {
    this.#subs.add(fn);
    fn(this.snapshot());
    return () => this.#subs.delete(fn);
  }

  async addTask(data) {
    const task = emptyTask({ ...data, order: data.order ?? this.#tasks.length });
    this.#tasks.push(task);
    this.#save();
    this.#emit();
    return task.id;
  }

  async updateTask(id, patch) {
    const task = this.#tasks.find((t) => t.id === id);
    if (!task) return;
    Object.assign(task, patch, { updatedAt: nowISO() });
    this.#save();
    this.#emit();
  }

  async removeTask(id) {
    this.#tasks = this.#tasks.filter((t) => t.id !== id);
    this.#save();
    this.#emit();
  }

  async addList(name) {
    const list = { id: uid(), name, order: this.#lists.length };
    this.#lists.push(list);
    this.#save();
    this.#emit();
    return list.id;
  }

  async updateList(id, patch) {
    const list = this.#lists.find((l) => l.id === id);
    if (!list) return;
    Object.assign(list, patch);
    this.#save();
    this.#emit();
  }

  async removeList(id) {
    this.#lists = this.#lists.filter((l) => l.id !== id);
    this.#tasks.forEach((t) => {
      if (t.listId === id) t.listId = 'inbox';
    });
    this.#save();
    this.#emit();
  }

  async reorder(ids) {
    ids.forEach((id, index) => {
      const task = this.#tasks.find((t) => t.id === id);
      if (task && task.order !== index) task.order = index;
    });
    this.#save();
    this.#emit();
  }

  async replaceAll({ tasks, lists }) {
    this.#tasks = (tasks || []).map((t) => emptyTask(t));
    this.#lists = (lists || []).map((l) => ({ id: l.id || uid(), name: l.name || 'List', order: l.order || 0 }));
    this.#save();
    this.#emit();
  }

  async clearAll() {
    this.#tasks = [];
    this.#save();
    this.#emit();
  }
}

/* --------------------------------------------------------------- account */

export class FirebaseStore {
  mode = 'firebase';
  #tasks = [];
  #lists = [];
  #subs = new Set();
  #fs;
  #db;
  #uid;
  #unsubs = [];
  #loaded = 0;

  constructor({ db, fsMod, uid: userId }) {
    this.#db = db;
    this.#fs = fsMod;
    this.#uid = userId;
  }

  async start() {
    const tasksCol = this.#tasksCol();
    const listsCol = this.#listsCol();

    this.#unsubs.push(
      this.#fs.onSnapshot(
        tasksCol,
        (snap) => {
          this.#tasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          this.#loaded += 1;
          this.#emit();
        },
        (err) => console.error('Tasks listener failed', err),
      ),
    );

    this.#unsubs.push(
      this.#fs.onSnapshot(
        listsCol,
        (snap) => {
          this.#lists = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          this.#loaded += 1;
          this.#emit();
        },
        (err) => console.error('Lists listener failed', err),
      ),
    );

    return this;
  }

  stop() {
    this.#unsubs.forEach((fn) => fn());
    this.#unsubs = [];
    this.#subs.clear();
  }

  #emit() {
    const snap = this.snapshot();
    this.#subs.forEach((fn) => fn(snap));
  }

  #tasksCol() {
    return this.#fs.collection(this.#db, 'users', this.#uid, 'tasks');
  }

  #listsCol() {
    return this.#fs.collection(this.#db, 'users', this.#uid, 'lists');
  }

  snapshot() {
    return {
      tasks: this.#tasks.map((t) => ({ ...t })),
      lists: this.#lists.map((l) => ({ ...l })),
      loading: this.#loaded < 2,
    };
  }

  subscribe(fn) {
    this.#subs.add(fn);
    fn(this.snapshot());
    return () => this.#subs.delete(fn);
  }

  async addTask(data) {
    const task = emptyTask(data);
    delete task.id;
    const ref = await this.#fs.addDoc(this.#tasksCol(), task);
    return ref.id;
  }

  async updateTask(id, patch) {
    await this.#fs.updateDoc(this.#fs.doc(this.#tasksCol(), id), { ...patch, updatedAt: nowISO() });
  }

  async removeTask(id) {
    await this.#fs.deleteDoc(this.#fs.doc(this.#tasksCol(), id));
  }

  async addList(name) {
    const ref = await this.#fs.addDoc(this.#listsCol(), { name, order: this.#lists.length });
    return ref.id;
  }

  async updateList(id, patch) {
    await this.#fs.updateDoc(this.#fs.doc(this.#listsCol(), id), patch);
  }

  async removeList(id) {
    await this.#fs.deleteDoc(this.#fs.doc(this.#listsCol(), id));
    const affected = this.#tasks.filter((t) => t.listId === id);
    await Promise.all(affected.map((t) => this.updateTask(t.id, { listId: 'inbox' })));
  }

  async reorder(ids) {
    const batch = this.#fs.writeBatch(this.#db);
    ids.forEach((id, index) => {
      batch.update(this.#fs.doc(this.#tasksCol(), id), { order: index });
    });
    await batch.commit();
  }

  async replaceAll({ tasks, lists }) {
    const batch = this.#fs.writeBatch(this.#db);
    this.#tasks.forEach((t) => batch.delete(this.#fs.doc(this.#tasksCol(), t.id)));
    this.#lists.forEach((l) => batch.delete(this.#fs.doc(this.#listsCol(), l.id)));
    (lists || []).forEach((l) => {
      batch.set(this.#fs.doc(this.#listsCol()), { name: l.name || 'List', order: l.order || 0 });
    });
    (tasks || []).forEach((t) => {
      const task = emptyTask(t);
      delete task.id;
      batch.set(this.#fs.doc(this.#tasksCol()), task);
    });
    await batch.commit();
  }

  async clearAll() {
    const batch = this.#fs.writeBatch(this.#db);
    this.#tasks.forEach((t) => batch.delete(this.#fs.doc(this.#tasksCol(), t.id)));
    await batch.commit();
  }
}

/* ---------------------------------------------------------------- factory */

export function createLocalStore() {
  return new LocalStore();
}

export async function createFirebaseStore(userId) {
  const fb = await getFirebase();
  if (!fb) throw new Error('Firebase is not configured.');
  const store = new FirebaseStore({ db: fb.db, fsMod: fb.fsMod, uid: userId });
  await store.start();
  return store;
}
