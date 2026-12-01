// make sure the firebase version matches **13.4.0**
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {getAuth, signOut,GoogleAuthProvider,signInWithPopup, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyDOnEkF5egFIYfV6GFwGXsE58XqHEycYBk",
    authDomain: "sharedminds-s27.firebaseapp.com",
    projectId: "sharedminds-s27",
    storageBucket: "sharedminds-s27.firebasestorage.app",
    messagingSenderId: "527791549884",
    appId: "1:527791549884:web:93e8d572f3bfe2c3230fb9"
};

let directory = "shared-messaging/";
let db;
let auth;
let googleAuthProvider;
let status;

let canvas;
let ctx;
let inputBox;
let authDiv;


let allText = [];
let userName = "";


let isSignedIn = false;


function initFirebase() {
    const app = initializeApp(firebaseConfig);

    db = getFirestore(app);
    let dbRef = collection(db, directory);

    onSnapshot(dbRef, (snapshot) => {
        allText = [];
        snapshot.forEach((childSnapshot) => {
            allText.push(childSnapshot.data());
        });
        drawAll();
    });

    // init the authentication
    auth = getAuth(app);
    googleAuthProvider = new GoogleAuthProvider();
}

function initInterface(){
    canvas = document.createElement("canvas");
    document.body.appendChild(canvas);
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    ctx = canvas.getContext("2d");
    ctx.font = '20px Inter';
    ctx.textBaseline = "top";  
    ctx.fillStyle = 'black';

    inputBox = document.createElement("input");
    inputBox.type = "text";
    //change input box font size
    inputBox.style.fontSize = "15px";
    // inputBox.style.width = 200 + "px";
    // inputBox.style.height = 200 + "px";
    document.body.appendChild(inputBox);
    inputBox.value = "";
    inputBox.style.position = "absolute";
    inputBox.style.left = "50%";
    inputBox.style.top = "50%";
    //inputBox.style.transform = "translate(-50%, -50%)";

    inputBox.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            if (!isSignedIn) {
                alert("Please sign in to send messages.");
                return;
            }
            let text = inputBox.value;
            let x = inputBox.offsetLeft;
            let y = inputBox.offsetTop + inputBox.offsetHeight + 4;   
            setTextInFirebase(text, x, y);
            inputBox.value = "";
        }
    });

    document.addEventListener("click", (event) => {
        // check if the click is inside authDiv
        if (authDiv.contains(event.target)) {
            return;
        }
        inputBox.focus();
        inputBox.style.left = event.clientX  + "px";
        inputBox.style.top = event.clientY   + "px";
    });


    // add authentication GUI
    authDiv = document.createElement("div");
    authDiv.setAttribute("id", "authDiv");
    authDiv.style.position = "absolute";
    authDiv.style.left = "10px";
    authDiv.style.top = "10px";
    document.body.appendChild(authDiv);

    status = document.createElement("div");

    // onAuthStateChanged runs once on page load and again whenever the user signs in or out,
    // so we swap between the sign-in form and the sign-out button here
    onAuthStateChanged(auth, (user) => {
        if (user) {
            // email/password users have no displayName, so fall back to the part of the email before @
            userName = user.displayName || user.email.split("@")[0];
            isSignedIn = true;
            buildSignoutInterface();
            status.innerText = "Signed in as " + userName;
        } else {
            userName = "";
            isSignedIn = false;
            buildSigninInterface();
            status.innerText = "Please sign in";
        }
    });

    
}

function buildSignoutInterface(){
    authDiv.innerHTML = "";
    authDiv.appendChild(status);

    let signOutButton = document.createElement("button");
    signOutButton.innerHTML = "Sign Out";
    signOutButton.setAttribute("class", "authButton");
    authDiv.appendChild(signOutButton);

    signOutButton.addEventListener("click", function (event) {
        signOut(auth).catch((error) => {
            console.error("Sign out failed:", error.code, error.message);
        });
        event.stopPropagation();
    });
}

function buildSigninInterface(){
    authDiv.innerHTML = "";
    authDiv.appendChild(status);
    let signUpWithGoogleButton = document.createElement("button");
    signUpWithGoogleButton.innerHTML = "Google Login";
    signUpWithGoogleButton.setAttribute("id", "signInWithGoogle");
    signUpWithGoogleButton.setAttribute("class", "authButton");
    authDiv.appendChild(signUpWithGoogleButton);

    authDiv.appendChild(document.createElement("br"));
    authDiv.appendChild(document.createElement("br"));

    let emailDiv = document.createElement("div");
    emailDiv.innerHTML = "Email";
    authDiv.appendChild(emailDiv);

    let emailInput = document.createElement("input");
    emailInput.setAttribute("id", "email");
    emailInput.setAttribute("class", "authInput");
    emailInput.setAttribute("type", "text");
    emailInput.setAttribute("placeholder", "email@email.com");
    authDiv.appendChild(emailInput);

    let passwordInput = document.createElement("input");
    passwordInput.setAttribute("id", "password");
    passwordInput.setAttribute("type", "password");
    passwordInput.setAttribute("class", "authInput");
    passwordInput.setAttribute("placeholder", "password");
    passwordInput.setAttribute("suggest", "current-password");
    passwordInput.setAttribute("autocomplete", "on");
    authDiv.appendChild(passwordInput);

    let signUpWithEmailButton = document.createElement("button");
    signUpWithEmailButton.innerHTML = "Sign Up";
    signUpWithEmailButton.setAttribute("id", "signUpWithEmail");
    signUpWithEmailButton.setAttribute("class", "authButton");
    authDiv.appendChild(signUpWithEmailButton);

    let signInWithEmailButton = document.createElement("button");
    signInWithEmailButton.innerHTML = "Sign In";
    signInWithEmailButton.setAttribute("id", "signInWithEmail");
    signInWithEmailButton.setAttribute("class", "authButton");
    authDiv.appendChild(signInWithEmailButton);

    document.getElementById("signInWithGoogle").addEventListener("click", function (event) {
        signInWithPopup(auth, googleAuthProvider)
            .then((result) => {
                // This gives you a Google Access Token. You can use it to access the Google API.
                const credential = GoogleAuthProvider.credentialFromResult(result);
                const token = credential.accessToken;
                // The signed-in user info.
                const user = result.user;
                // IdP data available using getAdditionalUserInfo(result)
                // ...
            }).catch((error) => {
                // Handle Errors here.
                const errorCode = error.code;
                const errorMessage = error.message;
                // The email of the user's account used.
                const email = error.customData.email;
                // The AuthCredential type that was used.
                const credential = GoogleAuthProvider.credentialFromError(error);
                // ...
            });
        event.stopPropagation();
    });

    document.getElementById("signInWithEmail").addEventListener("click", function (event) {
        let email = document.getElementById("email").value;
        let password = document.getElementById("password").value;
        signInWithEmailAndPassword(auth, email, password)
            .then((userCredential) => {
                // Signed in 
                const user = userCredential.user;
                // ...
            })
            .catch((error) => {
                const errorCode = error.code;
                const errorMessage = error.message;
                console.error("Sign in failed:", errorCode, errorMessage);
                alert("Sign in failed: " + errorMessage);
            });
        event.stopPropagation();
    });

    document.getElementById("signUpWithEmail").addEventListener("click", function (event) {
        let email = document.getElementById("email").value;
        let password = document.getElementById("password").value;
        createUserWithEmailAndPassword(auth, email, password)
            .then((userCredential) => {
                // Signed up 
                const user = userCredential.user;
                // save a display name on the new account so it shows up next time too
                let name = email.split("@")[0];
                return updateProfile(user, { displayName: name }).then(() => {
                    userName = name;
                    status.innerText = "Signed in as " + userName;
                });
            })
            .catch((error) => {
                const errorCode = error.code;
                const errorMessage = error.message;
                console.error("Sign up failed:", errorCode, errorMessage);
                alert("Sign up failed: " + errorMessage);
            });
        event.stopPropagation();
    });


}

function setTextInFirebase(text,x,y){
    let dbRef = collection(db, directory);
    let data = {
        text: text,
        x: x,
        y: y,
        userName: userName
    }
    addDoc(dbRef, data); 
}

function drawAll(){
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for(const obj of allText){
        ctx.fillText(obj.userName + ": " + obj.text, obj.x, obj.y);
    }
}

initFirebase();
initInterface();