
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

// New YourTube Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyB3vgsfZ6y0Df050FjGMwNNhpCoChccjEg",
  authDomain: "yourtube-11a6b.firebaseapp.com",
  projectId: "yourtube-11a6b",
  storageBucket: "yourtube-11a6b.firebasestorage.app",
  messagingSenderId: "887099211338",
  appId: "1:887099211338:web:434460c936019145aab0b3",
};

// Initialize Firebase
const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

// Initialize Authentication
const auth = getAuth(app);

// Google Authentication Provider
const provider = new GoogleAuthProvider();

export { app, auth, provider };
