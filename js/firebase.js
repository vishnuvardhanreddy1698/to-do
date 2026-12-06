/**
 * One Firebase app for the whole page: auth and Firestore share it.
 *
 * The SDK is bundled into vendor/firebase.bundle.js and served from this repo, so
 * the app never requests gstatic.com — a network filter, an ad-blocker or a school
 * firewall cannot stop it from starting.
 */

import { firebaseConfig, hasFirebaseConfig } from './config.js';

const BUNDLE_URL = '../vendor/firebase.bundle.js';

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
      const mod = await import(BUNDLE_URL);
      const app = mod.initializeApp(firebaseConfig);
      bundle = {
        app,
        authMod: mod.auth,
        fsMod: mod.firestore,
        auth: mod.auth.getAuth(app),
        db: mod.firestore.getFirestore(app),
      };
      return bundle;
    })(),
    12000,
    'Could not start Firebase from the bundled SDK. Reload the page.',
  );

  return loading;
}
