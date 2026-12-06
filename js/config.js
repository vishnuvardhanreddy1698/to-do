/**
 * Firebase configuration.
 *
 * Paste the values from:
 *   Firebase Console → Project settings (gear) → Your apps → the Web app (</>)
 *   → "SDK setup and configuration" → Config.
 *
 * These web values are public identifiers, not secrets. Access is controlled by
 * firestore.rules, which only lets a signed-in user read and write their own
 * documents.
 *
 * The app is accounts-only: until `apiKey` and `projectId` are filled in it shows
 * "Sign-in is not set up yet" instead of the task list. There is no offline mode.
 */
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

export const hasFirebaseConfig = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export const APP_VERSION = '3.1.0';
export const BUILD_STAMP = '2026-12-06';
