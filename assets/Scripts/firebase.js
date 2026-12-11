/* ============================================================
   SEEK CARE — FIREBASE INITIALIZATION
   Project: benfra-3d6ac (display name: Seek Care)
   ============================================================ */

import { initializeApp } from
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
  getAuth,
  setPersistence,
  browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  getStorage
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

/* =========================
   FIREBASE CONFIG — Seek Care
========================= */
const firebaseConfig = {
  apiKey: "AIzaSyCFO2cHH6MsDHAVt3HgS-PxuQ_N7JuQUyE",
  authDomain: "benfra-3d6ac.firebaseapp.com",
  projectId: "benfra-3d6ac",
  storageBucket: "benfra-3d6ac.firebasestorage.app",
  messagingSenderId: "545971011682",
  appId: "1:545971011682:web:280e51f3d4a42575a0d13b"
};

/* =========================
   INITIALIZE
========================= */
const app = initializeApp(firebaseConfig);

/* =========================
   AUTH (PERSISTENT LOGIN)
========================= */
const auth = getAuth(app);

setPersistence(auth, browserLocalPersistence)
  .catch(err => console.error("Auth persistence error:", err));

/* =========================
   FIRESTORE
========================= */
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});

/* =========================
   STORAGE
========================= */
const storage = getStorage(app);

/* =========================
   EXPORTS
========================= */
export { auth, db, storage };