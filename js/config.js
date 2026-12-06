/**
 * Firebase configuration for the to-do project (Spark plan).
 *
 * These web values are public identifiers, not secrets — they ship in the page
 * anyway. What protects the data is firestore.rules: a signed-in user can only
 * read and write documents under users/{their own uid}.
 *
 * Analytics is deliberately not included: this app never calls getAnalytics().
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyDl3oZrIEohUoLyPuHAxZnu06U5WLQV0pQ',
  authDomain: 'to-do-d47ef.firebaseapp.com',
  projectId: 'to-do-d47ef',
  storageBucket: 'to-do-d47ef.firebasestorage.app',
  messagingSenderId: '352370035313',
  appId: '1:352370035313:web:ea07da8e715dd21a9c29d0',
};

export const hasFirebaseConfig = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

export const APP_VERSION = '3.5.0';
export const BUILD_STAMP = '2026-12-06';
