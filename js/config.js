/**
 * Firebase configuration.
 *
 * Leave `apiKey` empty  ->  the app runs in DEMO MODE: everything is saved in
 *                           this browser's localStorage. No account needed.
 *
 * Fill it in            ->  the app signs in anonymously and syncs to Firestore.
 *
 * Where to get these values:
 *   Firebase Console -> Project settings (gear) -> Your apps -> Web app (</>)
 *   -> "SDK setup and configuration" -> Config.
 *
 * These web values are public identifiers, not secrets. Access is controlled by
 * firestore.rules, which only lets a signed-in user touch their own documents.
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

export const APP_VERSION = '2.0.0';
export const BUILD_STAMP = '2026-12-06';
