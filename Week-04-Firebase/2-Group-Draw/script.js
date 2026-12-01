// make sure the firebase version matches **13.4.0**
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore, collection, addDoc, doc,setDoc,onSnapshot } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDOnEkF5egFIYfV6GFwGXsE58XqHEycYBk",
    authDomain: "sharedminds-s27.firebaseapp.com",
    projectId: "sharedminds-s27",
    storageBucket: "sharedminds-s27.firebasestorage.app",
    messagingSenderId: "527791549884",
    appId: "1:527791549884:web:93e8d572f3bfe2c3230fb9"
};

let directory = "shared-drawing/";
let app;
let db;
let dbRef;

let canvas;
let ctx;
let userName = "";
let userId;
let isDrawing = false;
let lastX = 0;
let lastY = 0;
let currentTrail = [];


function initFirebase() {
    app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    dbRef = collection(db, directory);

    
}

function initInterface(){
    userName = prompt("Please enter your name:", "");
    while (userName == null || userName == "") {
        userName = prompt("Please re-enter your name, it cannot be empty:", "");
    }
    userId = userName.toLowerCase().replace(/\s/g, '-');

    canvas = document.createElement("canvas");
    document.body.appendChild(canvas);
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    ctx = canvas.getContext("2d");
    ctx.fillStyle = 'black';
    
    document.addEventListener("mousedown", (event) => {
        let x = event.clientX;
        let y = event.clientY;
        ctx.beginPath();
        ctx.moveTo(x, y);
        isDrawing = true;
        lastX = x;
        lastY = y;
        currentTrail.push({x: x, y: y});

        const userDocRef = doc(db, directory, userId);
        setDoc(userDocRef, {userName: userName, trail: currentTrail});
    });

    document.addEventListener("mousemove", (event) => {
        if (isDrawing) {
            let x = event.clientX;
            let y = event.clientY;
            let amountMoved = Math.sqrt((x - lastX) ** 2 + (y - lastY) ** 2);
            if (amountMoved > 2) {
                ctx.lineTo(x, y);
                lastX = x;
                lastY = y;
                currentTrail.push({x: x, y: y});

                const userDocRef = doc(db, directory, userId);
                setDoc(userDocRef, {userName: userName, trail: currentTrail});
            }
        }
    });

    document.addEventListener("mouseup", (event) => {
        if (isDrawing) {
            isDrawing = false;  
            currentTrail = [];
        }
    });

    onSnapshot(dbRef, (snapshot) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = 'black';
        ctx.lineWidth = 2;

        snapshot.forEach((childSnapshot) => {
            let data = childSnapshot.data();
            ctx.beginPath();
            ctx.moveTo(data.trail[0].x, data.trail[0].y);
            ctx.fillStyle = 'orange';
            ctx.font = '15px Arial';
            ctx.fillText(data.userName, data.trail[0].x + 5, data.trail[0].y + 5);

            ctx.strokeStyle = 'black';
            ctx.lineWidth = 2;
            ctx.fillStyle = 'black';
            for (let i = 1; i < data.trail.length; i++) {
                ctx.lineTo(data.trail[i].x, data.trail[i].y);
            }
            ctx.stroke();
        });
    });
}


initFirebase();
initInterface();
