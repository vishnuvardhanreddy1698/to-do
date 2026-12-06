/**
 * Data layer. One interface, two backends:
 *
 *   DemoStore     - localStorage, no account, no network (default)
 *   FirebaseStore - anonymous sign-in + Firestore, realtime
 *
 * The UI only talks to the methods below, so switching backends changes nothing
 * in app.js. Every method resolves when the write has been accepted.
 */

import { firebaseConfig, hasFirebaseConfig } from './config.js';
import { todayISO, addDaysISO } from './dates.js';

const LS_KEY = 'todo-app.v1';
const FB_SDK = 'https://www.gstatic.com/firebasejs/10.12.2';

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
    ...data,
    id: data.id || uid(),
    createdAt: data.createdAt || nowISO(),
    updatedAt: nowISO(),
  };
}

/** First-run sample content, only in demo mode, only when storage is empty. */
function seedData() {
  const t = todayISO();
  const lists = [
    { id: 'work', name: 'Work', order: 0 },
    { id: 'personal', name: 'Personal', order: 1 },
  ];
  const tasks = [
    emptyTask({ title: 'Set up the Firebase project', listId: 'work', due: addDaysISO(t, -2), done: true, doneAt: nowISO(), order: 0, priority: 3 }),
    emptyTask({ title: 'Finish the task list UI', listId: 'work', due: t, priority: 1, labels: ['dev'], order: 1 }),
    emptyTask({ title: 'Review pull requests', listId: 'work', due: addDaysISO(t, 1), priority: 2, labels: ['dev'], order: 2, notes: 'Two open PRs from the weekend.' }),
    emptyTask({ title: 'Buy groceries', listId: 'inbox', due: t, priority: 3, order: 3 }),
    emptyTask({ title: 'Call home', listId: 'inbox', due: t, priority: 2, order: 4 }),
    emptyTask({ title: 'Read 20 pages', listId: 'inbox', priority: 4, labels: ['habit'], order: 5 }),
    emptyTask({ title: 'Renew the bike insurance', listId: 'inbox', due: addDaysISO(t, 6), priority: 3, order: 6 }),
    emptyTask({ title: 'Plan the weekend trip', listId: 'personal', due: addDaysISO(t, 4), priority: 4, order: 7 }),
  ];
  return { lists, tasks };
}

/* ------------------------------------------------------------------ demo */

class DemoStore {
  mode = 'demo';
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
      console.warn('Saved data could not be read, starting fresh.', err);
    }
    const seeded = seedData();
    this.#tasks = seeded.tasks;
    this.#lists = seeded.lists;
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

  async init() {
    return this;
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
    const task = emptyTask({ ...data, order: this.#tasks.length });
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

  async reset() {
    const seeded = seedData();
    this.#tasks = seeded.tasks;
    this.#lists = seeded.lists;
    this.#save();
    this.#emit();
  }
}

/* -------------------------------------------------------------- firebase */

class FirebaseStore {
  mode = 'firebase';
  #tasks = [];
  #lists = [];
  #subs = new Set();
  #fs = null;
  #db = null;
  #uid = null;
  #loaded = 0;

  async init() {
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${FB_SDK}/firebase-app.js`),
      import(`${FB_SDK}/firebase-auth.js`),
      import(`${FB_SDK}/firebase-firestore.js`),
    ]);
    this.#fs = fsMod;
    const app = appMod.initializeApp(firebaseConfig);
    const auth = authMod.getAuth(app);
    this.#db = fsMod.getFirestore(app);

    const cred = await authMod.signInAnonymously(auth);
    this.#uid = cred.user.uid;

    const tasksCol = fsMod.collection(this.#db, 'users', this.#uid, 'tasks');
    const listsCol = fsMod.collection(this.#db, 'users', this.#uid, 'lists');

    fsMod.onSnapshot(
      tasksCol,
      (snap) => {
        this.#tasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        this.#markLoaded();
      },
      (err) => console.error('Tasks listener failed', err),
    );

    fsMod.onSnapshot(
      listsCol,
      (snap) => {
        this.#lists = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        this.#markLoaded();
      },
      (err) => console.error('Lists listener failed', err),
    );

    return this;
  }

  #markLoaded() {
    this.#loaded += 1;
    this.#emit();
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
      loading: this.#loaded === 0,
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
      const ref = this.#fs.doc(this.#listsCol());
      batch.set(ref, { name: l.name || 'List', order: l.order || 0 });
    });
    (tasks || []).forEach((t) => {
      const ref = this.#fs.doc(this.#tasksCol());
      const task = emptyTask(t);
      delete task.id;
      batch.set(ref, task);
    });
    await batch.commit();
  }

  async reset() {
    throw new Error('Reset is only available in demo mode.');
  }
}

export async function createStore() {
  if (!hasFirebaseConfig) {
    const store = new DemoStore();
    await store.init();
    return store;
  }
  const store = new FirebaseStore();
  await store.init();
  return store;
}
