import { initializeApp, getApps, deleteApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { auth, firebaseConfig } from "./firebase";

export function doSignInWithEmailAndPassword(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export function doSignOut() {
  return signOut(auth);
}

export async function doCreateUserWithEmailAndPassword(email, password) {
  const secondaryAppName = "AccountCreationApp";
  const existingApp = getApps().find((a) => a.name === secondaryAppName);
  const secondaryApp =
    existingApp || initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const userCredential = await createUserWithEmailAndPassword(
      secondaryAuth,
      email,
      password
    );
    await signOut(secondaryAuth);
    return userCredential;
  } finally {
    await deleteApp(secondaryApp);
  }
}

export function doPasswordReset(email) {
  return sendPasswordResetEmail(auth, email);
}