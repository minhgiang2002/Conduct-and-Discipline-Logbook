import { getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

const primaryApp = getApps().find((a) => a.name === '[DEFAULT]') || initializeApp(firebaseConfig);
export const db = getFirestore(primaryApp, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(primaryApp);

// Dedicated secondary app instance so Admin can create teacher accounts without signing out
const secondaryApp =
  getApps().find((a) => a.name === 'teacher-provisioning') ||
  initializeApp(firebaseConfig, 'teacher-provisioning');
export const secondaryAuth = getAuth(secondaryApp);

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
