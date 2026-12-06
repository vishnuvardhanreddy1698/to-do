/**
 * One Firebase app for the whole page: auth and Firestore share it.
 * Loaded only when js/config.js has real values, so the app works with no
 * backend at all.
 */

import { firebaseConfig, hasFirebaseConfig } from './config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';

let bundle = null;
let loading = null;

function withTimeout(promise, ms, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);
}

export async function getFirebase() {
  if (!hasFirebaseConfig) return null;
  if (bundle) return bundle;
  if (loading) return loading;

  loading = withTimeout(
    (async () => {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`${SDK}/firebase-app.js`),
        import(`${SDK}/firebase-auth.js`),
        import(`${SDK}/firebase-firestore.js`),
      ]);
      const app = appMod.initializeApp(firebaseConfig);
      bundle = {
        app,
        authMod,
        fsMod,
        auth: authMod.getAuth(app),
        db: fsMod.getFirestore(app),
      };
      return bundle;
    })(),
    12000,
    'Could not reach Firebase. Check your connection, then reload.',
  );

  return loading;
}
