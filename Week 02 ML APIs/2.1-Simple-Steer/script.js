
let inputLocationX = window.innerWidth / 2;
let inputLocationY = window.innerHeight / 2;
let inputBoxDirectionX = 1;
let inputBoxDirectionY = 1;

let canvas;
let inputBox;

let featureSelectionDropdown;
let steeringStrengthSlider;
let modes = {
    none:{"modelId": "gemma-2-9b-it", "layer": "9-gemmascope-res-131k", "index": 62610, "strength": 135.00},
    cats: {"modelId": "gemma-2-9b-it", "layer": "9-gemmascope-res-131k", "index": 62610, "strength": 135.00},
    negative: {"modelId": "gemma-2-9b-it", "layer": "20-gemmascope-res-131k", "index": 120550, "strength": 112.00},
    positive: {"modelId": "gemma-2-9b-it", "layer": "20-gemmascope-res-131k", "index": 111712, "strength": 160.00},
}

let generationRule = {
    "similar words":"similar or related to",
    "describe":"describing"
}

let selectedMode = 'none';
let selectedRule = 'similar words';


init();

function init() {

    // Perform initialization logic here
    initInterface();
    animate();
}

// Animate loop
function animate() {
    // Perform animation logic here
    inputLocationX = inputLocationX + inputBoxDirectionX;
    inputLocationY = inputLocationY + inputBoxDirectionY;
    if (inputLocationX > window.innerWidth || inputLocationX < 0) {
        inputBoxDirectionX = - inputBoxDirectionX;
    }
    if (inputLocationY > window.innerHeight || inputLocationY < 0) {
        inputBoxDirectionY = - inputBoxDirectionY;
    }

    inputBox.style.left = inputLocationX + 'px';
    inputBox.style.top = inputLocationY + 'px';
    requestAnimationFrame(animate);
}

function drawWord(response, location) {
    const ctx = canvas.getContext('2d');
    ctx.font = '30px Arial';
    ctx.fillStyle = 'black';
    let responseWidth = ctx.measureText(response).width;
    ctx.fillText(response, location.x - responseWidth / 2, location.y);
}


async function askWord(word, location) {

    let prompt = `Give me a JSON array of 5 words or phrases ${selectedRule} ` + word + ` no additional text. Enclose them with square brackets. [ ]`;
    document.body.style.cursor = "progress";
    // new steering parameters
    console.log("Selected Mode:", selectedMode, "Steering Parameters:", modes[selectedMode]);
    const data = {
        "prompt": prompt,
        "modelId": "gemma-2-9b-it",
        "features": [modes[selectedMode]], 
        "temperature": 0.5,
        "n_tokens": 48,
        "seed": Math.floor(Math.random() * 1000),
        "presence_penalty": 0,
        "strength_multiplier": 1.0,
        "steer_method": "SIMPLE_ADDITIVE",
    }

    console.log("Making a Fetch Request", data);
    const options = {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Accept: 'application/json',
        },
        body: JSON.stringify(data),
    };
    const raw_response = await fetch('https://steered-minds.web.app/api/steer', options);
    //turn it into json
    const json_response = await raw_response.json();
    //console.log(json_response);
    console.log("Neuronpedia response body:", JSON.stringify(json_response));
    let wordToDraw;
    if(selectedMode === 'none'){
        wordToDraw = json_response.DEFAULT;
    } else {
        wordToDraw = json_response.STEERED;
    }

    let parsedResponse = extractArray(wordToDraw);
    if (parsedResponse) {
        let responseCount = parsedResponse.length;
        let orbit = { x: 0, y: 0 };
        for (let i = 0; i < responseCount; i++) {
            document.body.style.cursor = "auto";
            let textResponse = parsedResponse[i];
            let radius = 100;
            orbit.x = location.x + radius * Math.cos(i * 2 * Math.PI / responseCount);
            orbit.y = location.y + radius * Math.sin(i * 2 * Math.PI / responseCount);
            drawWord(textResponse, orbit);       
        }
        inputBoxDirectionX = 1;
        inputBoxDirectionY = 1;
    } else {
        alert("Error: Could not parse the response. Please try again. Reducing the strength of steering parameter wil help.");
    }
}


function initInterface() {
    // Get the input box and the canvas element

    canvas = document.createElement('canvas');
    canvas.setAttribute('id', 'myCanvas');
    canvas.style.position = 'absolute';
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.style.left = '0';
    canvas.style.top = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    // Let clicks pass through the drawing canvas to the controls.
    canvas.style.pointerEvents = 'none';
    document.body.appendChild(canvas);
    console.log('canvas', canvas.width, canvas.height);

    document.body.append('Steering Mode: ');
    inputBox = document.createElement('input');
    inputBox.setAttribute('type', 'text');
    inputBox.setAttribute('id', 'inputBox');
    inputBox.setAttribute('placeholder', 'Enter text here');
    inputBox.style.position = 'absolute';
    inputBox.style.left = '50%';
    inputBox.style.top = '50%';
    inputBox.style.transform = 'translate(-50%, -50%)';
    inputBox.style.zIndex = '100';
    inputBox.style.fontSize = '30px';
    inputBox.style.fontFamily = 'Arial';
    document.body.appendChild(inputBox);
    inputBox.setAttribute('autocomplete', 'off');

    // Add event listener to the input box
    inputBox.addEventListener('keydown', function (event) {
        // Check if the Enter key is pressed

        if (event.key === 'Enter') {
            const inputValue = inputBox.value;
            askWord(inputValue, { x: inputLocationX, y: inputLocationY });

        }
    });

    // Add event listener to the document for mouse down event
    // document.addEventListener('mousedown', (event) => {
    //     // Set the location of the input box to the mouse location
    //     inputLocationX = event.clientX;
    //     inputLocationY = event.clientY;
    //     inputBoxDirectionX = 0;
    //     inputBoxDirectionY = 0;
    // });

    // create a dropdown for feature selection
    featureSelectionDropdown = document.createElement('select');
    featureSelectionDropdown.setAttribute('id', 'featureSelectionDropdown');
    //featureSelectionDropdown.style.position = 'absolute';
    featureSelectionDropdown.style.margin = '5px';
    featureSelectionDropdown.style.left = '10px';
    featureSelectionDropdown.style.top = '10px';
    featureSelectionDropdown.style.zIndex = '100';
    document.body.appendChild(featureSelectionDropdown);
    // add options to the dropdown
    
    for (const mode in modes) {
        const option = document.createElement('option');
        option.value = mode;
        option.text = mode;
        featureSelectionDropdown.appendChild(option);
    }
    // add event listener to the dropdown
    featureSelectionDropdown.addEventListener('change', (event) => {
        selectedMode = event.target.value;
        // update slider value based on selected mode's strength
        if (selectedMode && modes[selectedMode]) {
            steeringStrengthSlider.value = modes[selectedMode].strength;
        }
    });

    // create a dropdown for generation rule selection
    document.body.appendChild(document.createElement('br'));
    document.body.append('Generation Rule: ');
    const generationRuleDropdown = document.createElement('select');
    generationRuleDropdown.setAttribute('id', 'generationRuleDropdown');
    generationRuleDropdown.style.margin = '5px';
    //generationRuleDropdown.style.position = 'absolute';
    generationRuleDropdown.style.left = '10px';
    generationRuleDropdown.style.top = '30px';
    generationRuleDropdown.style.zIndex = '100';
    document.body.appendChild(generationRuleDropdown);
    for (const rule in generationRule) {
        const option = document.createElement('option');
        option.value = rule;
        option.text = rule;
        generationRuleDropdown.appendChild(option);
    }
    generationRuleDropdown.addEventListener('change', (event) => {
        selectedRule = event.target.value;
    });

    document.body.appendChild(document.createElement('br'));
    // create a slider for steering strength
    steeringStrengthSlider = document.createElement('input');
    steeringStrengthSlider.setAttribute('type', 'range');
    steeringStrengthSlider.setAttribute('id', 'steeringStrengthSlider');
    steeringStrengthSlider.setAttribute('min', '-200');
    steeringStrengthSlider.setAttribute('max', '200');
    steeringStrengthSlider.setAttribute('value', '0');
    steeringStrengthSlider.style.left = '10px';
    steeringStrengthSlider.style.top = '50px';
    steeringStrengthSlider.style.zIndex = '100';
    document.body.appendChild(steeringStrengthSlider);

    const label = document.createElement('label');
    label.textContent = 'Steering Strength: ';
    label.htmlFor = steeringStrengthSlider.id;
    steeringStrengthSlider.before(label);

    steeringStrengthSlider.addEventListener('input', (event) => {
        const newStrength = parseFloat(event.target.value);
        if (modes[selectedMode] !== "none") {
            modes[selectedMode].strength = newStrength;
        }
    });
}


function extractArray(text){
    const regex = /\[([^\]]+)\]/;
    const match = text.match(regex);

    if (match) {
        const arrayString = match[0];
        try {
            const array = JSON.parse(arrayString);
            return array;
        }
        catch (error) {
            console.error("Error parsing JSON array:", error);
            return null;
        }
    }
    return null;
}
