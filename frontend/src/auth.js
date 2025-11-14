import { auth } from './firebase.js';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  onAuthStateChanged
} from "firebase/auth";

const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const loginButton = document.getElementById('btn-login');
const signupButton = document.getElementById('btn-signup');
const errorMessage = document.getElementById('error-message');

// Check if user is ALREADY logged in
onAuthStateChanged(auth, (user) => {
  if (user) {
    console.log("User is already logged in. Redirecting to map...");
    window.location.href = 'map.html'; // Send them to the map
  }
});

// Sign Up Button
signupButton.onclick = async () => {
  try {
    await createUserWithEmailAndPassword(auth, emailInput.value, passwordInput.value);
  } catch (error) {
    errorMessage.textContent = error.message;
    errorMessage.style.display = 'block';
  }
};

// Login Button
loginButton.onclick = async () => {
  try {
    await signInWithEmailAndPassword(auth, emailInput.value, passwordInput.value);
  } catch (error) {
    errorMessage.textContent = error.message;
    errorMessage.style.display = 'block';
  }
};