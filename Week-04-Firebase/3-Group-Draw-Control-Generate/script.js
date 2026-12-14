// make sure the firebase version matches **13.4.0**
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore, collection, addDoc, doc,setDoc,onSnapshot, deleteDoc, getDocs } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyDOnEkF5egFIYfV6GFwGXsE58XqHEycYBk",
    authDomain: "sharedminds-s27.firebaseapp.com",
    projectId: "sharedminds-s27",
    storageBucket: "sharedminds-s27.firebasestorage.app",
    messagingSenderId: "527791549884",
    appId: "1:527791549884:web:93e8d572f3bfe2c3230fb9"
};

let directory = "shared-drawing-control-generate/";
let app;
let db;
let dbRef;

let drawCanvas;
let drawCtx;

let genCanvas;
let genCtx;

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

// Convert a mouse event into drawCanvas pixel coordinates.
// Accounts for where the canvas sits on the page, its border,
// and the difference between its on-screen size and its internal width/height.
function getCanvasMousePos(event) {
    const rect = drawCanvas.getBoundingClientRect();
    const scaleX = drawCanvas.width / drawCanvas.clientWidth;
    const scaleY = drawCanvas.height / drawCanvas.clientHeight;
    return {
        x: (event.clientX - rect.left - drawCanvas.clientLeft) * scaleX,
        y: (event.clientY - rect.top - drawCanvas.clientTop) * scaleY
    };
}

function initInterface(){
    userName = prompt("Please enter your name:", "");
    while (userName == null || userName == "") {
        userName = prompt("Please re-enter your name, it cannot be empty:", "");
    }
    userId = userName.toLowerCase().replace(/\s/g, '-');

    drawCanvas = document.getElementById("drawCanvas");
    drawCtx = drawCanvas.getContext("2d");
    drawCtx.strokeStyle = 'black';
    drawCtx.lineWidth = 2;
    drawCtx.fillStyle = 'blue';
    drawCtx.fillRect(0, 0, drawCanvas.width, drawCanvas.height);

    // add border to draw canvas
    drawCanvas.style.border = "2px solid black";

    genCanvas = document.getElementById("generateCanvas");
    genCtx = genCanvas.getContext("2d");

    drawCanvas.addEventListener("mousedown", (event) => {
        let { x, y } = getCanvasMousePos(event);
        isDrawing = true;
        lastX = x;
        lastY = y;
        currentTrail.push({x: x, y: y});

        const userDocRef = doc(db, directory, userId);
        setDoc(userDocRef, {userName: userName, trail: currentTrail});
    });

    drawCanvas.addEventListener("mousemove", (event) => {
        if (isDrawing) {
            let { x, y } = getCanvasMousePos(event);
            let amountMoved = Math.sqrt((x - lastX) ** 2 + (y - lastY) ** 2);
            if (amountMoved > 2) {
                drawCtx.lineTo(x, y);
                lastX = x;
                lastY = y;
                currentTrail.push({x: x, y: y});

                const userDocRef = doc(db, directory, userId);
                setDoc(userDocRef, {userName: userName, trail: currentTrail});
            }
        }
    });

    drawCanvas.addEventListener("mouseup", (event) => {
        if (isDrawing) {
            isDrawing = false;  
            currentTrail = [];
        }
    });

    onSnapshot(dbRef, (snapshot) => {
        drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
        drawCtx.strokeStyle = 'black';
        drawCtx.lineWidth = 2;

        snapshot.forEach((childSnapshot) => {
            let data = childSnapshot.data();
            drawCtx.beginPath();
            drawCtx.moveTo(data.trail[0].x, data.trail[0].y);
            drawCtx.fillStyle = 'orange';
            drawCtx.font = '15px Arial';
            //drawCtx.fillText(data.userName, data.trail[0].x + 5, data.trail[0].y + 5);

            drawCtx.strokeStyle = 'black';
            drawCtx.lineWidth = 2;
            drawCtx.fillStyle = 'black';
            for (let i = 1; i < data.trail.length; i++) {
                drawCtx.lineTo(data.trail[i].x, data.trail[i].y);
            }
            drawCtx.stroke();
        });
    });

    let snapButton = document.getElementById("snapButton");
    snapButton.addEventListener("click", async () => {
        // randomly remove a trail from the database
        const snapshot = await getDocs(dbRef);
        if (snapshot.empty) {
            console.log("No trails to remove.");
            return;
        }
        const randomDoc = snapshot.docs[Math.floor(Math.random() * snapshot.docs.length)];
        await deleteDoc(randomDoc.ref);
    });
}

async function generateImage(){
    const url = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
    let authToken = "";

    let referenceImage = drawCanvas.toDataURL("image/png");

    let requestData = {
        "version":"jagilley/controlnet-scribble:435061a1b5a4c1e26740464bf786efdfa9cb3a3ac488595a2de23e143fdb0117",
        "input": {
            "prompt": document.getElementById("inputText").value ,
            "image":referenceImage
        }
    };

    let payload = {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${authToken}`
        },
        body: JSON.stringify(requestData)
    };

    let response = await fetch(url, payload);
    let output = await response.json();
    let generatedImage = new Image();
    generatedImage.src = output.output[1]; // array, 0: controlled scribble, 1: generated image
    console.log("Generated image URL:", output.output[1]);

    //draw the generated image on genCanvas
    generatedImage.onload = function() {
        genCtx.clearRect(0, 0, genCanvas.width, genCanvas.height);
        genCtx.drawImage(generatedImage, 0, 0, genCanvas.width, genCanvas.height);
    }

}

async function animate() {
    console.log("Generating image...");
    await generateImage();
    // wait for 3 seconds before generating the next image

    console.log("Waiting for 5 seconds before generating the next image...");
    await new Promise(resolve => setTimeout(resolve, 5000));
    requestAnimationFrame(animate);
}
initFirebase();
initInterface();
animate();

