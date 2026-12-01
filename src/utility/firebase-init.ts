// src/utility/firebase-init.ts

import { initializeApp } from "firebase/app";
import { localAuth, localSignIn, localSignOut } from './local-auth';

const local = import.meta.env.MODE === 'offline' && import.meta.env.VITE_LOCAL_ONLY === 'true';
import {
  getAuth as _getAuth,
  signInWithCustomToken as _signInWithCustomToken,
  onAuthStateChanged as _onAuthStateChanged,
  signOut as _signOut,
} from "firebase/auth";

let app: any = null;

function ensureFirebase() {
  if (!app) {
    app = initializeApp({
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: "pvmebackend.firebaseapp.com",
      projectId: "pvmebackend",
    });
  }
}

export function getAuth() {
  if (local) return localAuth;
  ensureFirebase();
  return _getAuth();
}

export function signInWithCustomToken(auth: any, token: string) {
  if (local) return localSignIn(token);
  ensureFirebase();
  return _signInWithCustomToken(auth, token);
}

export function signOut(auth: any) {
  if (local) return localSignOut();
  ensureFirebase();
  return _signOut(auth);
}

export function onAuthStateChanged(auth: any, callback: (user: any) => void) {
  if (local) return localAuth.onIdTokenChanged(callback);
  ensureFirebase();
  return _onAuthStateChanged(auth, callback);
}
