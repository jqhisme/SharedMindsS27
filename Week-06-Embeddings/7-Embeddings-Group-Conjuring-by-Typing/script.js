import { UMAP } from 'https://cdn.jsdelivr.net/npm/umap-js@1.4.0/+esm';
import { multiply, norm, divide } from 'https://cdn.jsdelivr.net/npm/mathjs@15.3.0/+esm';
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore, collection, doc, setDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyDOnEkF5egFIYfV6GFwGXsE58XqHEycYBk",
    authDomain: "sharedminds-s27.firebaseapp.com",
    projectId: "sharedminds-s27",
    storageBucket: "sharedminds-s27.firebasestorage.app",
    messagingSenderId: "527791549884",
    appId: "1:527791549884:web:93e8d572f3bfe2c3230fb9"
};
let directory = "embeddings-group-navigation/";
let db;
let auth;
let googleAuthProvider;

let cnv;
let ctx;
let referenceText = "a happy statement, a cynical statement, a pessimistic statement, a hopeful statement, a provocative statement, a dogmatic statement, an ambiguous statement, an assertive statement, a sarcastic statement, a serious statement"
let referenceField;
let inputField;
let authButton;
let saveButton;

// ---- shared state ----
let layout = null;      // { refEmbeddings, ref2D, labels } from the shared "umap" doc
let refCurrent = [];    // reference points as drawn right now (glide when the layout changes)
let users = {};         // docId -> { userName, userColor, embedding, text, current: [x,y] | null }

// user input
let typingTimer = null; // typing timer for debounce
let latestRequest = 0;

const TEMPERATURE = 0.01; // lower temperature makes the softmax sharper

const EMBEDDING_URL = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
const EMBEDDING_MODEL = "beautyyuyanli/multilingual-e5-large:a06276a89f1a902d5fc225a9ca32b6e8e6292b7f3b136518878da97c458e2bad";


function initFirebase() {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
    googleAuthProvider = new GoogleAuthProvider();

    // onSnapshot only stores 
    onSnapshot(collection(db, directory), (snapshot) => {
        snapshot.docChanges().forEach((change) => {
            const id = change.doc.id;
            const d = change.doc.data();

            if (id === "umap") {
                // if the umap doc is deleted, clear the layoout and refCurrent so it is empty for everyone
                if (change.type === "removed") { layout = null; refCurrent = []; return; }

                // nested arrays aren't allowed in Firestore, so store them as strings
                layout = {
                    refEmbeddings: JSON.parse(d.refEmbeddings),
                    ref2D: JSON.parse(d.ref2D),
                    labels: d.referenceText.map(toLabel)
                };
                referenceField.value = d.referenceText.join(", "); // everyone sees the shared references
                if (refCurrent.length !== layout.ref2D.length) {
                    refCurrent = layout.ref2D.map(p => [...p]);  // first load / count changed: start in place
                }
                console.log("Layout updated by", d.setBy);
            } else if (change.type === "removed") {
                delete users[id];
            } else {
                let user = users[id];

                // first time seeing this user, create a new object
                if (user === undefined) {
                    user = {current:null};
                    users[id] = user;
                }
                user.userName = d.userName;
                user.userColor = d.userColor;
                user.embedding = d.embedding;
                user.text = d.text;
            }
        });
        updatePlaceholder();
    });

    // runs on login, logout, and on page reload while still logged in
    onAuthStateChanged(auth, (user) => {
        authButton.style.display = user ? "none" : "block";
        updatePlaceholder();
    });
}


function init(){
    authButton = document.getElementById("auth-button");
    saveButton = document.getElementById("save-button");
    referenceField = document.getElementById("reference-text");
    referenceField.style.width = "100%";
    referenceField.value = referenceText;
    inputField = document.getElementById("input-text");

    cnv = document.getElementById("main-canvas");
    ctx = cnv.getContext("2d");
    cnv.width = window.innerWidth * 0.8; // 80% of window width
    cnv.height = window.innerHeight * 0.8; // 80% of window height

    initFirebase();

    authButton.addEventListener("click", ()=>{
        if (auth.currentUser){
            console.log("User is already logged in");
            return;
        }
        signInWithPopup(auth, googleAuthProvider)
            .then((result) => console.log("User logged in", result.user.displayName))
            .catch((error) => console.error("Error logging in", error));
    });

    inputField.addEventListener("input", ()=>{
        clearTimeout(typingTimer);
        typingTimer = setTimeout(updateUserCoordinate, 1000);
    });

    saveButton.addEventListener("click", ()=>{
        // run the umap and save the reference text, their embeddings, and reduced 2D emb to firebase
        processReferenceText();
    });
}

function updatePlaceholder(){
    if (!auth.currentUser) inputField.placeholder = "Log in to join...";
    else if (!layout) inputField.placeholder = "No reference layout yet: click Calculate and Save";
    else inputField.placeholder = "Type here to navigate the embedding space...";
}

// retrieve the adj from the phrse, falls back to the whole text for single words
function toLabel(s){
    const parts = s.trim().split(" ");
    if (!parts[1]){
        return parts[0]; // single word, no adj
    }
    return parts[1];
}


async function getEmbeddings(texts){
    let data = {
        version: EMBEDDING_MODEL,
        input: {
            texts: JSON.stringify(texts),
        },
    };
    console.log("Asking for Embeddings From Replicate via Proxy", data);

    let options = {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data),
    };

    let response = await fetch(EMBEDDING_URL, options);
    let output = await response.json();
    return output.output; // one 1024-d vector per text
}

// Only the person who clicks Save runs UMAP. Everyone else just reads ref2D,
async function processReferenceText(){
    let referenceTextArr = referenceField.value.split(",").map(s => s.trim()).filter(s => s.length > 0);
    if (referenceTextArr.length < 5){
        console.warn("Please enter at least 5 reference texts to compute a meaningful layout.");
        return;
    }

    saveButton.disabled = true;
    try {
        const refEmbeddings = await getEmbeddings(referenceTextArr);

        // fresh UMAP each time; nNeighbors must be smaller than the number of points
        const umap = new UMAP({
            nComponents: 2,
            nNeighbors: 5,
            minDist: 0.1
        });
        const nEpochs = umap.initializeFit(refEmbeddings);
        for (let i = 0; i < nEpochs; i++) {
            umap.step();
        }
        const ref2D = umap.getEmbedding();

        await setDoc(doc(db, directory, "umap"), {
            setBy: auth.currentUser ? auth.currentUser.displayName : "anonymous",
            referenceText: referenceTextArr,
            refEmbeddings: JSON.stringify(refEmbeddings), // nested arrays -> string
            ref2D: JSON.stringify(ref2D),
            updatedAt: serverTimestamp()
        });
    } catch (err) {
        console.error("Failed to compute or save the layout", err);
    } finally {
        saveButton.disabled = false;
    }
}

// Each user writes only their own doc, and only the raw embedding:
// it stays valid when the references change, so nobody has to rewrite it.
async function updateUserCoordinate(){
    const text = inputField.value.trim();
    const user = auth.currentUser;
    if (!text || !user) return;

    const myRequest = ++latestRequest;
    const [v] = await getEmbeddings([text]);
    if (myRequest !== latestRequest) return; // a newer request already started; drop this one

    try {
        await setDoc(doc(db, directory, user.uid), {
            userName: user.displayName,
            userColor: userNameToColor(user.displayName),
            text: text,
            embedding: v, // 1d array
        });
    } catch (err) {
        console.error("Failed to save", err);
    }
}

function userNameToColor(name){
    //use the sum of the char codes of the name to generate a hue value for HSL color
    let val = 0;
    for (let i = 0; i < name.length; i++) {
        val += name.charCodeAt(i);
    }
    const hue = Math.abs(val) % 360;
    return `hsl(${hue}, 70%, 50%)`;
}


// Drawing: runs every frame, eases everything toward its target
function lerp(current, target, t){
    current[0] += (target[0] - current[0]) * t;
    current[1] += (target[1] - current[1]) * t;
}

function animate(){
    ctx.clearRect(0, 0, cnv.width, cnv.height);

    if (layout){
        // reference points glide to the new layout when someone hits Save
        layout.ref2D.forEach((p, i) => lerp(refCurrent[i], p, 0.05));

        const bounds = getBounds(refCurrent);
        // Update everyone in shared layout space before positioning this user's view.
        for (const id in users){
            const u = users[id];
            if (!u.embedding) continue;
            // recomputed every frame from refCurrent, so dots follow the references as they move
            const target = mapToSubspace(u.embedding, layout.refEmbeddings, refCurrent);
            if (!u.current) u.current = [...target];
            lerp(u.current, target, 0.1);
        }

        ctx.save();
        const me = auth.currentUser ? users[auth.currentUser.uid] : null;
        if (me && me.embedding && me.current) {
            // Shift the whole world so my eased position stays at the canvas center.
            // This is only a local view transform; Firebase coordinates stay shared.
            const [myX, myY] = toCanvas(me.current, bounds);
            ctx.translate(cnv.width / 2 - myX, cnv.height / 2 - myY);
        }

        drawPoints(refCurrent, layout.labels, bounds);
        for (const id in users) {
            const u = users[id];
            if (!u.embedding || !u.current) continue;
            drawUserCoordinate(u.current, u.userName, u.userColor, bounds);
        }
        ctx.restore(); // clear the next frame in unshifted canvas coordinates
    }
    requestAnimationFrame(animate);
}

// min/max of the 2D layout, used to map layout space to canvas pixels
function getBounds(points){
    const xs = points.map(p => p[0]);
    const ys = points.map(p => p[1]);
    return {
        minX: Math.min(...xs), maxX: Math.max(...xs),
        minY: Math.min(...ys), maxY: Math.max(...ys)
    };
}

// convert a layout-space point to canvas pixels
function toCanvas(p, b){
    const margin = 60; // keep edge points and their labels inside the canvas
    return [
        margin + (p[0] - b.minX) / (b.maxX - b.minX) * (cnv.width - 2 * margin),
        margin + (p[1] - b.minY) / (b.maxY - b.minY) * (cnv.height - 2 * margin)
    ];
}

function drawPoints(points, labels, bounds){
    ctx.font = "14px Arial";
    for(let i = 0; i < points.length; i++){
        let [x, y] = toCanvas(points[i], bounds);
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, 2 * Math.PI);
        ctx.fillStyle = "black";
        ctx.fill();
        ctx.fillText(labels[i], x + 10, y);
    }
}

function drawUserCoordinate(position, userName, userColor, bounds){
    let [x, y] = toCanvas(position, bounds); // same bounds as the reference points
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, 2 * Math.PI);
    ctx.fillStyle = userColor;
    ctx.fill();
    ctx.font = "16px Arial";
    ctx.fillText(userName, x + 10, y);
}

// softmax over cosine similarity weighted average of the 2D reference points
function mapToSubspace(v, W, ref2D){
    // v is a 1d vector with size 1024, W is a 2d matrix with size n x 1024, ref2D is n x 2
    let W_normalized = W.map(row => divide(row, norm(row))); // normalize each row of W
    let v_normalized = divide(v, norm(v)); // normalize v
    let cosSim = multiply(W_normalized, v_normalized);
    let softmaxScores = softmax(cosSim, TEMPERATURE);
    return multiply(softmaxScores, ref2D); // weighted sum of 2D reference points
}

function softmax(arr, temperature = 0.05){
    const maxVal = Math.max(...arr);
    const expArr = arr.map(x => Math.exp((x - maxVal) / temperature));
    const sumExp = expArr.reduce((a, b) => a + b, 0);
    return expArr.map(x => x / sumExp);
}

init();
animate();
