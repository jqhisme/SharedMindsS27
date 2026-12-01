// make sure the firebase version matches **13.4.0**
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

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

let canvas;
let ctx;
let inputBox;

let allText = [];
let userName = "";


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
}

function initInterface(){
    userName = prompt("Please enter your name:", "");
    while (userName == null || userName == "") {
        userName = prompt("Please re-enter your name, it cannot be empty:", "");
    }
    canvas = document.createElement("canvas");
    document.body.appendChild(canvas);
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    ctx = canvas.getContext("2d");
    ctx.font = '30px Arial';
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
            let text = inputBox.value;
            let x = inputBox.offsetLeft;
            let y = inputBox.offsetTop + inputBox.offsetHeight + 4;   
            setTextInFirebase(text, x, y);
            inputBox.value = "";
        }
    });

    document.addEventListener("click", (event) => {
        inputBox.focus();
        
        inputBox.style.left = event.clientX  + "px";
        inputBox.style.top = event.clientY   + "px";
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