/**
 * Email + password auth on Firebase.
 *
 * Two ways to change a password:
 *   - "Forgot password" on the sign-in screen emails a reset link (Firebase
 *     sends it; no SMTP is configured or needed here).
 *   - "Change password" in the account menu asks for the current password and
 *     sets a new one, with no email at all.
 *
 * When js/config.js has no Firebase values, createAuth() returns null and the
 * app keeps everything on the device instead of showing a login screen.
 */

import { hasFirebaseConfig } from './config.js';
import { getFirebase } from './firebase.js';

const MESSAGES = {
  'auth/invalid-email': 'That email address does not look right.',
  'auth/missing-email': 'Enter your email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/weak-password': 'Use at least 6 characters for the password.',
  'auth/email-already-in-use': 'An account with this email already exists. Sign in instead.',
  'auth/user-not-found': 'No account with this email.',
  'auth/wrong-password': 'That password is not correct.',
  'auth/invalid-credential': 'Email or password is not correct.',
  'auth/invalid-login-credentials': 'Email or password is not correct.',
  'auth/too-many-requests': 'Too many attempts. Wait a minute and try again.',
  'auth/network-request-failed': 'No connection to Firebase. Check your network.',
  'auth/operation-not-allowed':
    'Email/password sign-in is turned off in Firebase. Enable it under Authentication → Sign-in method.',
  'auth/unauthorized-domain':
    'This domain is not authorised in Firebase. Add it under Authentication → Settings → Authorized domains.',
  'auth/requires-recent-login': 'Please enter your current password again.',
  'auth/user-disabled': 'This account has been disabled.',
};

export function friendlyAuthError(err) {
  const code = (err && (err.code || err.message)) || '';
  const key = Object.keys(MESSAGES).find((k) => code.includes(k));
  if (key) return MESSAGES[key];
  return (err && err.message) || 'Something went wrong. Try again.';
}

export const authEnabled = hasFirebaseConfig;

export async function createAuth() {
  if (!hasFirebaseConfig) return null;
  const fb = await getFirebase();
  const { auth, authMod } = fb;

  return {
    /** cb(user | null) on every auth change; returns an unsubscribe function. */
    onChange(cb) {
      return authMod.onAuthStateChanged(auth, (user) => cb(user));
    },

    currentUser() {
      return auth.currentUser;
    },

    async signIn(email, password) {
      const cred = await authMod.signInWithEmailAndPassword(auth, email.trim(), password);
      return cred.user;
    },

    async signUp(email, password, name) {
      const cred = await authMod.createUserWithEmailAndPassword(auth, email.trim(), password);
      const clean = (name || '').trim();
      if (clean) {
        await authMod.updateProfile(cred.user, { displayName: clean });
        await cred.user.reload();
      }
      return auth.currentUser || cred.user;
    },

    async signOut() {
      await authMod.signOut(auth);
    },

    /** Firebase sends the reset email itself; no SMTP is involved on our side. */
    async sendReset(email) {
      await authMod.sendPasswordResetEmail(auth, email.trim());
    },

    /**
     * Change the password by proving the current one. Works from the login
     * screen (no session yet) and from the account menu.
     */
    async changePassword(email, currentPassword, newPassword) {
      const clean = email.trim();
      const user = auth.currentUser;

      if (user && (user.email || '').toLowerCase() === clean.toLowerCase()) {
        const credential = authMod.EmailAuthProvider.credential(clean, currentPassword);
        await authMod.reauthenticateWithCredential(user, credential);
        await authMod.updatePassword(user, newPassword);
        return;
      }

      const cred = await authMod.signInWithEmailAndPassword(auth, clean, currentPassword);
      await authMod.updatePassword(cred.user, newPassword);
    },
  };
}
