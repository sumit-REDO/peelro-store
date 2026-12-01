import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyCOyQzUPOJ2e6zCkU37VdIBA4-XVV5zebM',
  authDomain: 'peelro-store.firebaseapp.com',
  projectId: 'peelro-store',
  storageBucket: 'peelro-store.firebasestorage.app',
  messagingSenderId: '83231742199',
  appId: '1:83231742199:web:d3a51868009757e1a59bf2',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
