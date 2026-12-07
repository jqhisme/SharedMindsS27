import { UMAP } from 'https://cdn.jsdelivr.net/npm/umap-js@1.4.0/+esm';
import { multiply, norm, divide } from 'https://cdn.jsdelivr.net/npm/mathjs@15.3.0/+esm';

// TODO
// instead of using a image/text shared embeddings model
// we only use a text embeddings model

// For the sketch, we first send it to a language model to generate a description
// then we use the text embeddings, calculate the relationship
// and map it to the 2D space

// Also add the firebase so this can be multiuser

let sketchCnv;
let displayCnv;
let generateButton;
let progressText;

const ENDPOINT = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";

let referencesArr;
let referenceEmbeddings;
let reference2D = null;
let referenceUmap;

let userName;
let currentUser2D = null;
let targetUser2D = null;


function init(){
    userName = prompt("Please enter your name:", "User");

    sketchCnv = document.getElementById("sketch-canvas");
    displayCnv = document.getElementById("main-canvas");
    displayCnv.width = window.innerWidth - window.innerHeight/2 -50;
    displayCnv.height = window.innerHeight/3*2;
    displayCnv.style.border = "1px solid black";

    sketchCnv.width = window.innerHeight/2;
    sketchCnv.height =window.innerHeight/2;
    sketchCnv.style.border = "1px solid black";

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
        referencesArr = references.split(",");
        referenceEmbeddings = await askEmbeddings(referencesArr);
        progressText.innerText = "drawing references...";
        updateReferences();
        progressText.innerText = "done drawing references.";
    });

    setupSketching();
}

async function askForReferences(){
    let model = "openai/gpt-oss-120b";
    let prompt = "Give me an array of 12 strings describing a sketch, following the structure of 'a/an <adj.> sketch'. Use simple and common terms, include positive, negative, and neutral terms.  Only return the array and not include any other text or explanation.";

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

async function askEmbeddingsForSketch(imgData){
    let data = {
        model: "openai/clip",
        fieldToConvertBase64ToURL:"image", // replicate clip needs a url, the proxy converts base64 to url and host it
        fileFormat:"jpg",
        input:{
            image: imgData.split(",")[1], //remove the base64 header data:image/jpeg;base64,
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

    if (!response.ok) {
    throw new Error(
        `Sketch request failed (${response.status}): ${JSON.stringify(responseJson)}`
        );
    }
    return responseJson.output.embedding;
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
            model:"openai/clip",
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
    
    // draw the 2D points on the display canvas
    

    console.log("done drawing");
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
            targetUser2D = sketch2D;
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
            if(referencesArr[i].split(" ").length === 3){
                displayText = referencesArr[i].split(" ")[1];
            } else {
                displayText = referencesArr[i].split(" ").slice(3).join(" "); // remove the 'a skech about prefix'
            }
            
            ctx.fillText(displayText, x, y-5);
        }
    }

    if(targetUser2D){
        if (!currentUser2D){
            currentUser2D = targetUser2D;
        }else{
            currentUser2D[0] = currentUser2D[0] + (targetUser2D[0] - currentUser2D[0]) * 0.1;
            currentUser2D[1] = currentUser2D[1] + (targetUser2D[1] - currentUser2D[1]) * 0.1;
        }
        let x = margin + currentUser2D[0] * (displayCnv.width-2*margin);
        let y = margin + currentUser2D[1] * (displayCnv.height-2*margin);
        ctx.fillStyle = "blue";
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, 2 * Math.PI);
        ctx.fill();

        ctx.font = "12px Helvetica";
        ctx.fillText(userName, x + 10, y);
        progressText.innerText = "Done calcuating user embeddings.";
        
    }
    requestAnimationFrame(animate);


}

init();
animate();
