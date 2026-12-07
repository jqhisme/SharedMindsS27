import { UMAP } from 'https://cdn.jsdelivr.net/npm/umap-js@1.4.0/+esm';
import { transpose, multiply, inv, norm, divide } from 'https://cdn.jsdelivr.net/npm/mathjs@15.3.0/+esm';

let cnv;
let ctx;
let referenceText = "a happy statement, a cynical statement, a pessimistic statement, a hopeful statement, a provocative statement, a dogmatic statement, an ambiguous statement, an assertive statement, a sarcastic statement, a serious statement"
let referenceField;
let inputField;
let umap;
let labels = [];

// matrix space for reference text
let refEmbeddings;

let nEpochs =0;
let currentEpochs = 0;
let umapFinished = false;
let currentUserCoordinate = null; 
let targetUserCoordinate = null;

// user input
let typingTimer = null; //typing timer for debounce
let latestRequest = 0;
let userName;

function init(){
    userName = prompt("What's your name?")
    referenceField = document.getElementById("reference-text");
    referenceField.style.width = "100%";
    referenceField.value = referenceText;
    inputField = document.getElementById("input-text");
    inputField.placeholder = "UMAP not ready yet..."

    cnv = document.getElementById("main-canvas");
    ctx = cnv.getContext("2d");
    cnv.width = window.innerWidth * 0.8; // 80% of window width
    cnv.height = window.innerHeight * 0.8; // 80% of window height

    let generateButton = document.getElementById("generate-button");
    generateButton.addEventListener("click", async () => {
        drawReferenceText();
    });
    // referenceField.addEventListener("keydown", (event)=>{
    //     if (event.key === "Enter") {
    //         // prevent default behavior of adding a new line
    //         event.preventDefault();
    //         drawReferenceText();
    //     }
    // });

    inputField.addEventListener("input", ()=>{
        clearTimeout(typingTimer);
        typingTimer = setTimeout(updateUserCoordinate, 1000);
    });

    umap = new UMAP({
        nComponents: 2,
        nNeighbors: 5,
        minDist: 0.1
    });
}

async function drawReferenceText(){
    // get the clean adj from the reference text
    let referenceTextArr = referenceField.value.split(",").map(s => s.trim()); // trim so " a hopeful statement" matches typed "a hopeful statement"
    labels = []; // reset so pressing Enter again doesn't duplicate labels
    for (const i of referenceTextArr){
        let label = i.trim().split(" ")[1];
        labels.push(label);
    }

    // get their emb
    const url = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
    let data = {
    version: "beautyyuyanli/multilingual-e5-large:a06276a89f1a902d5fc225a9ca32b6e8e6292b7f3b136518878da97c458e2bad",
    input: {
      texts: JSON.stringify(referenceTextArr),
    },
  };
  console.log("Asking for Embedding Similarities From Replicate via Proxy", data);

  let options = {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(data),
  };

  let response = await fetch(url, options);
  let output = await response.json();
  refEmbeddings = output.output;

  console.log("Reference Embeddings", refEmbeddings);

  // perform umap dim reducntion
  nEpochs = umap.initializeFit(refEmbeddings);
  currentEpochs = 0;
}

function animate(){
    ctx.clearRect(0, 0, cnv.width, cnv.height);
    if (currentEpochs < nEpochs){
        umapFinished = false;
        umap.step();
        currentEpochs++;
        if (currentEpochs === nEpochs){
            console.log("UMAP Finished");
            inputField.placeholder = "Type here to navigate the embedding space...";
            umapFinished = true;
        }
    }
    

    const points = umap.getEmbedding();
    if (points.length > 0){
        // include the user's point so it can't fall outside the view
        const allPoints = currentUserCoordinate ? [...points, currentUserCoordinate] : points;
        const bounds = getBounds(allPoints);
        drawPoints(points, labels, bounds);
        drawUserInput(bounds);

    }
    requestAnimationFrame(animate);
}

// min/max of the UMAP output, used to map UMAP space to canvas pixels
function getBounds(points){
    const xs = points.map(p => p[0]);
    const ys = points.map(p => p[1]);
    return {
        minX: Math.min(...xs), maxX: Math.max(...xs),
        minY: Math.min(...ys), maxY: Math.max(...ys)
    };
}

// convert a UMAP-space point to canvas pixels
function toCanvas(p, b){
    const margin = 60; // keep edge points and their labels inside the canvas
    return [
        margin + (p[0] - b.minX) / (b.maxX - b.minX) * (cnv.width - 2 * margin),
        margin + (p[1] - b.minY) / (b.maxY - b.minY) * (cnv.height - 2 * margin)
    ];
}

function drawPoints(points, labels, bounds){
    for(let i = 0; i < points.length; i++){
        let [x, y] = toCanvas(points[i], bounds);
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, 2 * Math.PI);
        ctx.fillStyle = "black";
        ctx.fill();
        ctx.strokeStyle = "black";
        ctx.stroke();
        ctx.fillStyle = "black";
        ctx.font = "12px Arial";
        ctx.fillText(labels[i], x + 10, y);
    }
}

async function getUserInputCoordinate(userInput){
    // fetch url to get the embeddings
    const url = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
    let data = {
        version: "beautyyuyanli/multilingual-e5-large:a06276a89f1a902d5fc225a9ca32b6e8e6292b7f3b136518878da97c458e2bad",
        input: {
            texts: JSON.stringify([userInput]),
        },
    };
    console.log("Asking for Embedding Similarities From Replicate via Proxy", data);

    let options = {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data),
    };

    let response = await fetch(url, options);
    let output = await response.json();
    let v = output.output[0];
    let W = refEmbeddings;

    // transform the user embeddings to a vector that is projected on the reference embeddings space

    // ----METHOD 1: orthogonal projection onto the plane + umap transform only----
    // W has one embedding per ROW (10 x 1024), so the formula is:
    // v_proj = W^T * (W * W^T)^-1 * W * v
    // let W_T = transpose(W);                          // 1024 x 10
    // let W_W_T = multiply(W, W_T);                    // 10 x 10
    // let coeffs = multiply(inv(W_W_T), multiply(W, v)); // 10: weight of each reference
    // let v_proj = multiply(W_T, coeffs);              // 1024

    // then transform the projected vector to the 2D space using the umap transform
    // let v_2D = umap.transform([v_proj])[0];

    // ----METHOD 2: reuse the projection weights on the 2D reference positions----
    // an input identical to a reference gets coeffs ~ one-hot, so it lands right on that reference
    // const ref2D = umap.getEmbedding();
    // let v_2D = [0, 0];
    // for (let i = 0; i < ref2D.length; i++) {
    //     v_2D[0] += coeffs[i] * ref2D[i][0];
    //     v_2D[1] += coeffs[i] * ref2D[i][1];
    // }
    // console.log("Projection weights", coeffs);
    // console.log("User Input 2D Coordinate", v_2D);

    // ----METHOD 3: calculate the pairwise cosine similarity, then use that to rreconstruct v---
    let W_normalized = W.map(row => divide(row, norm(row))); // normalize each row of W
    let v_normalized = divide(v, norm(v)); // normalize v
    let cosSim = multiply(W_normalized, v_normalized); 
    console.log("Cosine Similarities", cosSim);
    let temperature = 0.01; // lower temperature makes the softmax sharper
    let softmaxScores = softmax(cosSim, temperature); 
    console.log("Softmax Scores", softmaxScores);
    let ref2D = umap.getEmbedding(); // 2D coordinates of the reference embeddings
    let v_2D = multiply(softmaxScores, ref2D); // weighted sum of 2D reference points
    console.log(v_2D);
    return v_2D;
}


function softmax(arr, temperature = 0.05){
    const maxVal = Math.max(...arr);
    const expArr = arr.map(x => Math.exp((x - maxVal) / temperature));
    const sumExp = expArr.reduce((a, b) => a + b, 0);
    return expArr.map(x => x / sumExp);
}

function drawUserInput(bounds){
    if (targetUserCoordinate === null) return;

    // ease 10% of the remaining distance each frame (in UMAP space): smooth, no overshoot
    currentUserCoordinate[0] += (targetUserCoordinate[0] - currentUserCoordinate[0]) * 0.1;
    currentUserCoordinate[1] += (targetUserCoordinate[1] - currentUserCoordinate[1]) * 0.1;

    let [x, y] = toCanvas(currentUserCoordinate, bounds);
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, 2 * Math.PI);
    ctx.fillStyle = "blue";
    ctx.fill();
    ctx.strokeStyle = "blue";
    ctx.stroke();
    ctx.fillStyle = "blue";
    ctx.font = "12px Arial";
    ctx.fillText(userName, x, y-10);
}


async function updateUserCoordinate(){
    const text = inputField.value.trim();
    if (!text || !umapFinished) return;

    const myRequest = ++latestRequest;
    const coord = await getUserInputCoordinate(text);  // UMAP-space [x, y]
    if (myRequest !== latestRequest) return;           // a newer request already started; drop this one

    targetUserCoordinate = coord;
    if (currentUserCoordinate === null) {
        currentUserCoordinate = [...coord];
    }
}

init();
animate();