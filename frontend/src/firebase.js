import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

// --- PASTE YOUR FIREBASE CONFIG FROM THE WEBSITE HERE ---
const firebaseConfig = {
  apiKey: "AIzaSyBhBtO2SyAT1-MsVN_EIUCaBeT9npx7oCQ",
  authDomain: "safety-shield-212a5.firebaseapp.com",
  projectId: "safety-shield-212a5",
  storageBucket: "safety-shield-212a5.firebasestorage.app",
  messagingSenderId: "19609629858",
  appId: "1:19609629858:web:bf669939e2b41d7ef793fb",
  measurementId: "G-FQNSBGMJYG"
};


// -----------------------------------------------------

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);