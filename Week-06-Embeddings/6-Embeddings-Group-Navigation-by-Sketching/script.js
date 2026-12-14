import { UMAP } from 'https://cdn.jsdelivr.net/npm/umap-js@1.4.0/+esm';
import { multiply, norm, divide } from 'https://cdn.jsdelivr.net/npm/mathjs@15.3.0/+esm';
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore, collection, addDoc, onSnapshot, setDoc, doc} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";


// TODO
// Make it multiuser w/ firebase

let sketchCnv;
let displayCnv;
let generateButton;
let progressText;

const ENDPOINT = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
const EMB_MODEL = "openai/clip";
const LLM_MODEL = "openai/gpt-4o-mini";

let referenceArr;
let referenceEmbeddings;
let reference2D = null;
let referenceUmap;

let userName;
// let currentUser2D = null;
// let targetUser2D = null;

let allUsersTarget = {};
let allUsersCurrent = {};
let app;
let db;
let directory = "embeddings-navigation-by-sketching/";
let dbRef;

const firebaseConfig = {
    apiKey: "AIzaSyDOnEkF5egFIYfV6GFwGXsE58XqHEycYBk",
    authDomain: "sharedminds-s27.firebaseapp.com",
    projectId: "sharedminds-s27",
    storageBucket: "sharedminds-s27.firebasestorage.app",
    messagingSenderId: "527791549884",
    appId: "1:527791549884:web:93e8d572f3bfe2c3230fb9"
};

function initFirebase(){
    app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    dbRef = collection(db, directory);

    onSnapshot(dbRef, (snapshot) => {
        snapshot.forEach((childSnapshot) => {
            if (childSnapshot.id === "umap-key-SPECIAL-DOC") {
                let data = childSnapshot.data();
                reference2D = JSON.parse(data.reference2D);
                referenceEmbeddings = JSON.parse(data.referenceEmbeddings);
                referenceArr = JSON.parse(data.referenceArr);
            } else {
                let data = childSnapshot.data();
                let userId = childSnapshot.id;
                let targetEmbedding2D = data.targetEmbedding2D;
                allUsersTarget[userId] = targetEmbedding2D;
            }
        });
    });
    

}


function init(){
    userName = prompt("Please enter your name:", "User");

    initFirebase();



    sketchCnv = document.getElementById("sketch-canvas");
    displayCnv = document.getElementById("main-canvas");
    displayCnv.width = window.innerWidth - window.innerHeight/2 -50;
    displayCnv.height = window.innerHeight;
    //displayCnv.style.border = "1px solid black";

    sketchCnv.width = window.innerHeight/2;
    sketchCnv.height =window.innerHeight/2;
    //sketchCnv.style.border = "1px solid black";

    const top = displayCnv.getBoundingClientRect().top;
    displayCnv.height = Math.floor(window.innerHeight - top - 2);


    generateButton = document.getElementById("generate-button");
    progressText = document.getElementById("progress-display").getElementsByTagName("p")[0];
    let clearButton = document.getElementById("clear-button");
    clearButton.addEventListener("click", () => {
        const sketchCtx = sketchCnv.getContext("2d");
        sketchCtx.clearRect(0, 0, sketchCnv.width, sketchCnv.height);
        sketchCtx.fillStyle = "#c5cbd4";
        sketchCtx.fillRect(0, 0, sketchCnv.width, sketchCnv.height);

    });

    generateButton.addEventListener("click", async () => {
        progressText.innerText = "generating references...";
        let references = await askForReferences();
        document.getElementById("reference-text").value =references;
        progressText.innerText = "references generated, getting embeddings...";
        referenceArr = references.split(",");
        referenceEmbeddings = await askEmbeddings(referenceArr);
        progressText.innerText = "drawing references...";
        updateReferences();
        progressText.innerText = "done drawing references.";
    });

    setupSketching();
}

async function askForReferences(){
    let model = LLM_MODEL;
    let prompt = "Give me an array of 12 strings describing a sketch, following the structure of 'a/an <adj.> sketch'. Include simple and common terms or themes, such as happy, say, family-related, nature-related, etc.  Only return the array and not include any other text or explanation.";

    let data = {
        model: model,
        input:{
            prompt: prompt,
            temperature: 0.7
        }
    }

    let options = {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    }

    let response = await fetch(ENDPOINT, options);
    let responseJson = await response.json();
    // gpt-oss-120b returns an array of strings, join them and parse them to an array
    console.log("Response JSON: ", responseJson.output);
    let references = JSON.parse(responseJson.output).join(","); 

    return references;
}

async function askEmbeddingsForSketch(imgBase64){
    let data = {
        model: LLM_MODEL,
        // fieldToConvertBase64ToURL:"image", // replicate clip needs a url, the proxy converts base64 to url and host it
        // fileFormat:"jpg",
        input:{
            prompt:"Describe this sketch in 2-3 sentences. Focusing on what might be drawn, the complexity, and the mood. Do not include any other text or explanation.",
            image_input: [imgBase64] //remove the base64 header data:image/jpeg;base64,
        }
    }
    let options;
    options = {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    }
    let response = await fetch(ENDPOINT, options);
    

    let responseJson = await response.json();

    if (!response.ok) {
    throw new Error(
        `Sketch request failed (${response.status}): ${JSON.stringify(responseJson)}`
        );
    }

    let description = responseJson.output;
    console.log("Description from sketch: ", description);

    // then use the description to get the embedding
    let embeddingData = {
        model:EMB_MODEL,
        input:{
            text: description
        }
    }
    options = {
        method: "POST",
        headers: {
            "Content-Type": "application/json" 
        },
        body: JSON.stringify(embeddingData)
    }
    let embeddingResponse = await fetch(ENDPOINT, options);
    let embeddingResponseJson = await embeddingResponse.json();
    if (!embeddingResponse.ok) {
        throw new Error(
            `Embedding request failed (${embeddingResponse.status}): ${JSON.stringify(embeddingResponseJson)}`
        );
    }
    
    return embeddingResponseJson.output.embedding;
}

async function askEmbeddings(arr){
    console.log("Asking for embeddings for: ", arr);
    let outputEmbeddings = [];

    for (let i = 0; i < arr.length; i++) {
        let t = arr[i].trim();
        if (arr[i].length === 0) {
            continue; // skip empty strings
        }

        let data = {
            model:EMB_MODEL,
            input:{
                text: t
            }
        }

        let requestOptions = {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        };
        let response = await fetch(ENDPOINT, requestOptions);
        let responseJson = await response.json();
        let output = responseJson.output.embedding;
        outputEmbeddings.push(output);
    }
    
    return outputEmbeddings;
}

function updateReferences(){
    referenceUmap = new UMAP({nComponents: 2, nNeighbors: 5, minDist: 0.1});
    console.log("Reference Embeddings: ", referenceEmbeddings);
    const nEpochs = referenceUmap.initializeFit(referenceEmbeddings);
    for (let i = 0; i < nEpochs; i++) {
        referenceUmap.step();
    }
    let ref2D = referenceUmap.getEmbedding();
    // scale the 2D coordinates to fit the canvas

    console.log("Reference 2D Coordinates: ", ref2D);
    let minX = Math.min(...ref2D.map(p => p[0]));
    let maxX = Math.max(...ref2D.map(p => p[0]));
    let minY = Math.min(...ref2D.map(p => p[1]));
    let maxY = Math.max(...ref2D.map(p => p[1]));

    for (let i = 0; i < ref2D.length; i++) {
        ref2D[i][0] = (ref2D[i][0] - minX) / (maxX - minX);
        ref2D[i][1] = (ref2D[i][1] - minY) / (maxY - minY);
    }
    reference2D = ref2D;
    // save the reference 2D coordinates to firebase as a string of nestedarray
    let umapKey = "umap-key-SPECIAL-DOC";
    setDoc(doc(db, directory, umapKey), {
        reference2D: JSON.stringify(reference2D), // for drawing
        referenceArr: JSON.stringify(referenceArr), // for labeling the points on the canvas
        referenceEmbeddings: JSON.stringify(referenceEmbeddings) // full embeddings, for each individual user to calculate similarities
    });
}

let sketchTimer;
function setupSketching(){
    const sketchCtx = sketchCnv.getContext("2d");
    sketchCtx.fillStyle = "#c5cbd4";
    sketchCtx.fillRect(0, 0, sketchCnv.width, sketchCnv.height);

    let isDrawing = false;
    sketchCnv.addEventListener("mousedown", (e) => {
        clearTimeout(sketchTimer); // clear the timer if the user starts drawing again
        isDrawing = true;
        sketchCtx.beginPath();
        sketchCtx.moveTo(e.offsetX, e.offsetY);
    });

    sketchCnv.addEventListener("mousemove", (e) => {
        if (isDrawing) {
            sketchCtx.lineTo(e.offsetX, e.offsetY);
            sketchCtx.stroke();
        }
    });

    sketchCnv.addEventListener("mouseup", () => {
        isDrawing = false;
        sketchTimer = setTimeout(async () => {
            console.log("User finished sketching, getting embedding...");
            let imgData = sketchCnv.toDataURL("image/jpeg");
            progressText.innerText = "getting embedding for sketch...";
            let sketchEmbedding = await askEmbeddingsForSketch(imgData);
            let sketch2D = mapToSubspace(referenceEmbeddings, sketchEmbedding, reference2D);

            console.log("Sketch 2D Coordinates: ", sketch2D);
            // targetUser2D = sketch2D;

            // save the sketch emb to firebase
            // userID is lower case user name with spaces replaced by underscores
            let userID = userName.toLowerCase().replace(/\s+/g, '_');
            setDoc(doc(dbRef, userID), {
                userName: userName,
                targetEmbedding2D: sketch2D
            });

        }, 1000);
    });

}

// ======Math Functions =====
function mapToSubspace(W, v, ref2D){
    let W_normalized = W.map(row => divide(row, norm(row)));
    let v_normalized = divide(v, norm(v));
    let cosSim = multiply(W_normalized, v_normalized);
    console.log("Cosine Similarities: ", cosSim);
    let softmaxScores = softmax(cosSim);
    return multiply(softmaxScores, ref2D);
}

function softmax(arr, temperature=0.01){
    const maxVal = Math.max(...arr);
    const expArr = arr.map(x => Math.exp((x - maxVal) / temperature));
    const sumExp = expArr.reduce((a, b) => a + b, 0);
    return expArr.map(x => x / sumExp);
}
// ======Math Functions =====


function animate(){
    // draw the umap reference if reference2D is available
    let ctx = displayCnv.getContext("2d");

    let margin = 50;
    if (reference2D) {
        ctx.clearRect(0, 0, displayCnv.width, displayCnv.height);
        ctx.fillStyle = "black";

        for (let i = 0; i < reference2D.length; i++) {
            let x = margin + reference2D[i][0] * (displayCnv.width-2*margin);
            let y = margin + reference2D[i][1] * (displayCnv.height-2*margin);
            ctx.beginPath();
            ctx.arc(x, y, 5, 0, 2 * Math.PI);
            ctx.fill();

            ctx.font = "12px Helvetica";

            let displayText;
            if(referenceArr[i].split(" ").length === 3){
                displayText = referenceArr[i].split(" ")[1];
            } else {
                displayText = referenceArr[i].split(" ").slice(3).join(" "); // remove the 'a skech about prefix'
            }
            
            ctx.fillText(displayText, x, y-5);
        }
    }

    // draw each user's position
    for(let user in allUsersTarget){
        let target2D = allUsersTarget[user];
        if (!allUsersCurrent[user]){ // if there is no record of the user's current position, init it at the target position
            allUsersCurrent[user] = target2D;
        }else{
            allUsersCurrent[user][0] = allUsersCurrent[user][0] + (target2D[0] - allUsersCurrent[user][0]) * 0.1; // move 10% of the distance towards the target position
            allUsersCurrent[user][1] = allUsersCurrent[user][1] + (target2D[1] - allUsersCurrent[user][1]) * 0.1;
        }
        let x = margin + allUsersCurrent[user][0] * (displayCnv.width-2*margin);
        let y = margin + allUsersCurrent[user][1] * (displayCnv.height-2*margin);
        ctx.fillStyle = "red";
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.font = "12px Helvetica";
        ctx.fillText(user, x + 10, y);
    }
    // if(targetUser2D){
    //     if (!currentUser2D){
    //         currentUser2D = targetUser2D;
    //     }else{
    //         currentUser2D[0] = currentUser2D[0] + (targetUser2D[0] - currentUser2D[0]) * 0.1;
    //         currentUser2D[1] = currentUser2D[1] + (targetUser2D[1] - currentUser2D[1]) * 0.1;
    //     }
    //     let x = margin + currentUser2D[0] * (displayCnv.width-2*margin);
    //     let y = margin + currentUser2D[1] * (displayCnv.height-2*margin);
    //     ctx.fillStyle = "blue";
    //     ctx.beginPath();
    //     ctx.arc(x, y, 5, 0, 2 * Math.PI);
    //     ctx.fill();

    //     ctx.font = "12px Helvetica";
    //     ctx.fillText(userName, x + 10, y);
    //     progressText.innerText = "Done calcuating user embeddings.";
        
    // }
    requestAnimationFrame(animate);


}

init();
animate();
