let input;
let cnv;
let ctx;
let saveButton;
let clearButton;
const URL = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
const TOKEN = "";
let allTexts = [];
let allLines = [];
let allCircles = [];
let onClickedTextIndex = -1;

let radius = 250;
let maxWidth = 400;

function init(){
    input = document.getElementById("input");
    input.style.width = '400px';
    input.style.height = '50px';
    input.style.fontSize = '18px';
    // input.style.textAlign = 'center';
    input.style.position = 'absolute';
    input.style.top = window.innerHeight / 2 + 'px';
    input.style.left = window.innerWidth / 5*4 + 'px';
    input.style.transform = 'translate(-50%, -50%)';
    saveButton = document.getElementById("saveButton");
    clearButton = document.getElementById("clearButton");

    cnv = document.getElementById("canvas");
    ctx = cnv.getContext("2d");
    cnv.width = window.innerWidth;
    cnv.height = window.innerHeight-150;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, cnv.width, cnv.height);

    input.addEventListener("keydown", (event) => {
        if (event.key == 'Enter') {
           askText(input.value, parseFloat(input.style.left), parseFloat(input.style.top)+input.offsetHeight/2);
        }
    });

    saveButton.addEventListener("click", () => {
        localStorage.setItem("allTexts", JSON.stringify(allTexts));
        localStorage.setItem("allLines", JSON.stringify(allLines));
        localStorage.setItem("allCircles", JSON.stringify(allCircles));
        localStorage.setItem("onClickedTextIndex", JSON.stringify(onClickedTextIndex));
        alert("Texts, lines, and circles saved to local storage.");
    });


    clearButton.addEventListener("click", () => {
        localStorage.removeItem("allTexts");
        localStorage.removeItem("allLines");
        localStorage.removeItem("allCircles");
        localStorage.removeItem("onClickedTextIndex");
        allTexts = [];
        allLines = [];
        allCircles = [];
        onClickedTextIndex = -1;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, cnv.width, cnv.height);
        alert("Texts, lines, and circles cleared.");
    });

    // load texts from local storage
    let savedTexts = localStorage.getItem("allTexts");
    if (savedTexts) {
        allTexts = JSON.parse(savedTexts);
        allLines = JSON.parse(localStorage.getItem("allLines") || "[]");
        allCircles = JSON.parse(localStorage.getItem("allCircles") || "[]");
        onClickedTextIndex = JSON.parse(localStorage.getItem("onClickedTextIndex") || "-1");
        for (let circle of allCircles) {
            drawCircle(circle);
        }
        for (let line of allLines) {
            drawLine(line);
        }
        for (let text of allTexts) {
            ctx.fillStyle = "black";
            ctx.font = "16px Arial";
            ctx.textAlign = "center";
            ctx.fillText(text.sentence, text.xCoord, text.yCoord, maxWidth);
        }
    }
}



async function askText(text,drawPositionX, drawPositionY){
    let systemPrompt = "You are a helpful assistant. We are backtracing a conversation.";
    let prompt = `If the ${text} is a statement, come up with five possible questions that satisfy [Question: ___ Answer: ${text}]
    Else if the ${text} is a question, come up with five possible statements that satisfy [Answer:___ FollowUpQuestion: ${text}]
    separate the answers with semicolons. No other text should be included.`

    let requestData = {
        model: "openai/gpt-5.2",
        input: {
            system_prompt: systemPrompt, //system_prompt
            prompt: prompt,
            temperature: 1,
            reasoning_effort:"low"
        }
    }

    let payload = {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": `Bearer ${TOKEN}`
        },
        body: JSON.stringify(requestData)
    }

    let response = await fetch(URL, payload);
    let data = await response.json();
    console.log(data.output);

    ctx.fillStyle = "black";
    ctx.font = "16px Arial";
    ctx.textAlign = "center";

    let generatedTexts = data.output.split(";");

    for (let sentence of generatedTexts) {
        let angle = (2 * Math.PI / generatedTexts.length) * generatedTexts.indexOf(sentence);
        let xCoord = drawPositionX + radius * Math.cos(angle);
        let yCoord = drawPositionY + radius * Math.sin(angle);
        ctx.fillText(sentence, xCoord, yCoord,maxWidth);
        allTexts.push({sentence, xCoord, yCoord});

    }

    // Store the circle's geometry so it can be drawn again after reloading.
    let circle = { x: drawPositionX, y: drawPositionY, radius };
    allCircles.push(circle);
    drawCircle(circle);
}

function drawCircle(circle) {
    ctx.beginPath();
    ctx.setLineDash([5, 5]);
    ctx.arc(circle.x, circle.y, circle.radius, 0, 2 * Math.PI);
    ctx.strokeStyle = "rgb(150, 150, 150)";
    ctx.stroke();
    ctx.setLineDash([]); // reset to solid line after drawing the dashed circle
}

function drawLine(line) {
    ctx.beginPath();
    ctx.setLineDash([]);
    ctx.moveTo(line.x1, line.y1);
    ctx.lineTo(line.x2, line.y2);
    ctx.strokeStyle = "rgb(35, 35, 35)";
    ctx.stroke();
    ctx.fillStyle = "rgb(35, 35, 35)";
    ctx.beginPath();
    ctx.arc(line.x1, line.y1, 5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(line.x2, line.y2, 5, 0, 2 * Math.PI);
    ctx.fill();
}

document.addEventListener("mousedown", (event) => {
    // Clicking Save, Clear, or the input should not select canvas text.
    if (event.target !== cnv) return;
    let canvasRect = cnv.getBoundingClientRect();
    let mouseX = (event.clientX - canvasRect.left) * cnv.width / canvasRect.width;
    let mouseY = (event.clientY - canvasRect.top) * cnv.height / canvasRect.height;

    let closestText = null;
    let minDistance = Infinity;
    for (let i = 0; i < allTexts.length; i++) {
        let text = allTexts[i];
        let dx = text.xCoord - mouseX;
        let dy = text.yCoord - mouseY;
        let distance = Math.sqrt(dx * dx + dy * dy);
        // from all the text with distance less than 150, find the closest one
        if (distance < 150 && distance < minDistance) {
            minDistance = distance;
            closestText = text;
        }
    }

    if (!closestText) return;

    let newOnClickedTextIndex = allTexts.indexOf(closestText);
    askText(closestText.sentence, closestText.xCoord, closestText.yCoord);

    //draw a line from the old clicked text to the new clicked text
    if (onClickedTextIndex !== -1 && newOnClickedTextIndex !== -1) {
        let oldText = allTexts[onClickedTextIndex];
        let newText = allTexts[newOnClickedTextIndex];
        let line = {
            x1: oldText.xCoord, y1: oldText.yCoord,
            x2: newText.xCoord, y2: newText.yCoord
        };
        allLines.push(line);
        drawLine(line);

    }

    // Remember this selection, including the first click.
    onClickedTextIndex = newOnClickedTextIndex;
});

init();
