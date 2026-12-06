/**
 * Cloud Functions for the To-Do app.
 *
 * Three functions, none of them depend on an outside service:
 *
 *   cleanupOnUserDelete  auth trigger - when an account is deleted, remove that
 *                        user's tasks and lists from Firestore
 *   resetMyDay           scheduled daily 00:05 Asia/Kolkata - clears the My Day
 *                        flag so the list starts fresh each morning
 *   api                  plain HTTPS endpoint - health check you can open in a
 *                        browser to prove the deploy worked
 *
 * Deploy with:  firebase deploy --only functions
 * Cloud Functions need the Blaze (pay as you go) plan; see the README.
 */

const functionsV1 = require('firebase-functions/v1');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onRequest } = require('firebase-functions/v2/https');
const { logger } = require('firebase-functions');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

initializeApp();
const db = getFirestore();

/* ------------------------------------------------- account deleted -> wipe data */
exports.cleanupOnUserDelete = functionsV1
  .region('asia-south1')
  .auth.user()
  .onDelete(async (user) => {
    const userDoc = db.doc(`users/${user.uid}`);
    try {
      await db.recursiveDelete(userDoc);
      logger.info('Deleted all data for user', { uid: user.uid });
    } catch (err) {
      logger.error('Could not delete data for user', { uid: user.uid, err: err.message });
    }
  });

/* ------------------------------------------------------- My Day resets daily */
exports.resetMyDay = onSchedule(
  { schedule: 'every day 00:05', timeZone: 'Asia/Kolkata', region: 'asia-south1' },
  async () => {
    const users = await db.collection('users').listDocuments();
    let cleared = 0;

    for (const userRef of users) {
      const tasks = await userRef.collection('tasks').where('myDay', '==', true).get();
      if (tasks.empty) continue;

      let batch = db.batch();
      let pending = 0;
      tasks.forEach((doc) => {
        batch.update(doc.ref, { myDay: false, updatedAt: new Date().toISOString() });
        pending += 1;
        if (pending === 400) {
          batch.commit();
          batch = db.batch();
          pending = 0;
        }
      });
      if (pending > 0) await batch.commit();
      cleared += tasks.size;
    }

    logger.info('My Day reset', { users: users.length, tasks: cleared });
  },
);

/* ------------------------------------------------------------------ health */
exports.api = onRequest({ region: 'asia-south1' }, (req, res) => {
  res.json({ ok: true, service: 'to-do', time: new Date().toISOString() });
});
