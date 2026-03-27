import { initializeApp, getApp, getApps, type FirebaseApp } from "firebase/app";
import { getDatabase, type Database } from "firebase/database";

// Firebase configuration — shared with ctin-workhub project
const firebaseConfig = {
  apiKey: "AIzaSyDRUWbrIpkU4xA1UHcwUXeix1bPnu3hIRM",
  authDomain: "ctin-workhub.firebaseapp.com",
  projectId: "ctin-workhub",
  databaseURL: "https://ctin-workhub-default-rtdb.firebaseio.com",
  storageBucket: "ctin-workhub.firebasestorage.app",
  messagingSenderId: "31745236758",
  appId: "1:31745236758:web:c9bd89119d819a517d3a37",
  measurementId: "G-1RE6BLV27S",
};

// Initialize Firebase (singleton pattern)
let firebaseApp: FirebaseApp | undefined;
let database: Database | undefined;

try {
  if (getApps().length === 0) {
    firebaseApp = initializeApp(firebaseConfig);
    console.log("Firebase initialized successfully");
  } else {
    firebaseApp = getApp();
    console.log("Firebase app already initialized");
  }

  if (firebaseApp) {
    database = getDatabase(firebaseApp);
  }
} catch (error) {
  console.error("Error initializing Firebase:", error);
}

export { firebaseApp, database };

export const getFirebaseApp = (): FirebaseApp => {
  if (!firebaseApp) {
    throw new Error("Firebase app not initialized");
  }
  return firebaseApp;
};

export const getFirebaseDatabase = (): Database => {
  if (!database) {
    throw new Error("Firebase database not initialized");
  }
  return database;
};

export default firebaseApp;
