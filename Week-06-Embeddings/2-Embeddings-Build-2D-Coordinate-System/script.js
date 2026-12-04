let cnv;
let ctx;
let activitiesBox;
let referenceBox;
let button;
let all_coords = [];

let activities = ["go to the bar", "go to gym", "go to sleep", "get drunk", "go to gallery", "jogging", "smoking", "talk with friends", "pass out"];
let reference = ["a healthy activity", "a sober activity"];

function init(){
    cnv = document.createElement("canvas");
    cnv.width = window.innerWidth - 20;
    cnv.height = window.innerHeight - 20;
    document.body.appendChild(cnv);
    ctx = cnv.getContext("2d");

    activitiesBox = document.createElement("textarea");
    activitiesBox.type = "text";
    activitiesBox.placeholder = "Enter activities (comma-separated)";
    activitiesBox.value = activities.join(", ");
    document.body.appendChild(activitiesBox);
    activitiesBox.style.position = "absolute";
    activitiesBox.style.top = "10px";
    activitiesBox.style.right = "10px";
    activitiesBox.style.width = "380px";
    activitiesBox.style.height = "50px";
    

    referenceBox = document.createElement("textarea");
    referenceBox.type = "text";
    referenceBox.value = reference.join(", ");
    document.body.appendChild(referenceBox);
    referenceBox.style.position = "absolute";
    referenceBox.style.top = "80px";
    referenceBox.style.right = "10px";
    referenceBox.style.width = "380px";
    referenceBox.style.height = "20px";

    button = document.createElement("button");
    button.textContent = "Submit";
    document.body.appendChild(button);
    button.style.position = "absolute";
    button.style.top = "120px";
    button.style.right = "10px";
    button.addEventListener("click", async function(){
        activities = activitiesBox.value.split(",").map(s => s.trim());
        reference = referenceBox.value.split(",").map(s => s.trim());
        all_coords = await getCoordinates(activities, reference);
        drawEverything();
    });

}

function animate(){

    requestAnimationFrame(animate);
}

function cosineSimilarity(vecA, vecB) {
    if (!vecA || !vecB) return 0;
    let dotProduct = 0;
    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
    }
    return dotProduct;
}

async function getCoordinates(activities, reference){
    // activities: array of string
    // reference: array of string
    console.log("Getting coordinates for activities:");
    let endpoint = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
    let version = "beautyyuyanli/multilingual-e5-large:a06276a89f1a902d5fc225a9ca32b6e8e6292b7f3b136518878da97c458e2bad";

    let all_text = activities.concat(reference);
    let all_text_string = JSON.stringify(all_text);

    let payload = {
        "model": version,
        "input": {
            texts: all_text_string,
            normalize_embeddings: true
        }
    };

    let requestData = {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    }

    let response = await fetch(endpoint, requestData);
    let data = await response.json();
    let reference_embeddings = data.output.slice(activities.length);
    let activities_embeddings = data.output.slice(0, activities.length);

    let all_coords = [];
    for (let i = 0; i < activities.length; i++) {
        let activity_embedding = activities_embeddings[i];
        let x = cosineSimilarity(activity_embedding, reference_embeddings[0]);
        let y = cosineSimilarity(activity_embedding, reference_embeddings[1]);
        all_coords.push({activity: activities[i], x: x, y: y});
    }

    // min-max normalization to scale x and y to [0, 1]
    let xs = all_coords.map(c => c.x);
    let ys = all_coords.map(c => c.y);
    let minX = Math.min(...xs), maxX = Math.max(...xs);
    let minY = Math.min(...ys), maxY = Math.max(...ys);
    all_coords.forEach(c => {
        c.x = (c.x - minX) / (maxX - minX || 1) * 0.9 + 0.05; 
        c.y = (c.y - minY) / (maxY - minY || 1) * 0.9 + 0.05;
    });

    return all_coords;
}

function drawEverything(){
    let offset = Math.min(cnv.width, cnv.height) * 0.1;
    // draw x y axis labelled with activities 
    ctx.clearRect(0, 0, cnv.width, cnv.height);
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset, cnv.height);
    ctx.moveTo(0, cnv.height-offset);
    ctx.lineTo(cnv.width, cnv.height-offset);
    ctx.strokeStyle = "black";
    ctx.stroke();

    // draw the axes arrows
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset-5, 10);
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset+5, 10);
    ctx.moveTo(cnv.width, cnv.height-offset);
    ctx.lineTo(cnv.width-10, cnv.height-offset-5);
    ctx.moveTo(cnv.width, cnv.height-offset);
    ctx.lineTo(cnv.width-10, cnv.height-offset+5);
    ctx.strokeStyle = "black";
    ctx.stroke();


    //label the axes
    ctx.font = "16px Arial";
    ctx.fillStyle = "black";
    // x axis label: centered under the x axis
    ctx.textAlign = "center";
    ctx.fillText(reference[0], cnv.width / 2, cnv.height - offset + 24);

    // y axis label: move the origin to the left of the y axis, rotate, then draw at (0, 0)
    ctx.save();
    ctx.translate(offset - 12, cnv.height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(reference[1], 0, 0);
    ctx.restore();

    let margin = offset; 
    let plotW = cnv.width - offset - margin;
    let plotH = cnv.height - offset - margin;

    // draw the activities
    for (let i = 0; i < all_coords.length; i++) {
        let coord = all_coords[i];
        let px = offset + coord.x * plotW;
        let py = (cnv.height - offset) - coord.y * plotH;    // flip: higher similarity = higher on screen
        ctx.fillStyle = "black";
        ctx.fillText(coord.activity, px, py);

        // draw a small circle at the point
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, 2 * Math.PI);
        ctx.fillStyle = "green";
        ctx.fill();
    }
    ctx.textAlign = "left";
    console.log("Drew everything with coordinates:", all_coords);
}
init();
animate();