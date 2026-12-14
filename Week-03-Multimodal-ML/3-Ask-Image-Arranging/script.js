const URL = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
const AUTH_TOKEN = ""
let inputBox;
let canvas;
let inputBoxXDirection = 1;
let inputBoxYDirection = 1;
let allImages = [];
let isDragging = false;
let draggingImg = null;
let drawImageWidth = 300;
let drawImageHeight = 300;

function init() {
    inputBox = document.createElement("input");
    inputBox.style.position = "absolute";
    inputBox.style.top = window.innerHeight / 2 + "px";
    inputBox.style.left = window.innerWidth / 2 + "px";
    document.body.append(inputBox);
    inputBox.addEventListener("keydown", (event) => {
        if (event.key == 'Enter') {
            generateImage(inputBox.value);
        }
    })

    canvas = document.createElement("canvas");
    document.body.append(canvas);
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    
}

async function generateImage(text) {
    console.log("generating image");


    // send data to the URL end point to generate an image
    let requestData = {
        model: "black-forest-labs/flux-2-flex",
        input: {
            prompt: text,
            steps: 15
        }
    }

    let payload = {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Accept: 'application/json',
            "Authorization": `Bearer ${AUTH_TOKEN}`
        },
        body: JSON.stringify(requestData)
    }

    let response = await fetch(URL, payload);
    let data = await response.json();
    let outputImageURL = data.output;  //output image is a webp url
    console.log(outputImageURL)

    let img = new Image();
    img.src = outputImageURL;

    img.onload = () => {
        // ctx.drawImage(img, parseInt(inputBox.style.left), parseInt(inputBox.style.top), 250, 250);
        allImages.push({
            image: img,
            x: parseInt(inputBox.style.left)-30,
            y: parseInt(inputBox.style.top)-30,
        })
    }
}

function checkCollision(r1x, r1y, r1w, r1h, r2x, r2y, r2w, r2h) {
    let areCollided = r1x <= r2x + r2w && r2x <= r1x + r1w && r1y <= r2y + r2h && r2y <= r1y + r1h
    // if collided, determine if collision happened on the horizontal or vertical side
    let horizontalCollision = r1x <= r2x + r2w && r2x <= r1x + r1w;
    let verticalCollision = r1y <= r2y + r2h && r2y <= r1y + r1h;
    return {areCollided, horizontalCollision, verticalCollision}
}

function animate() {
    // check if the input box reaches the border
    let inputBoxX = parseInt(inputBox.style.left);
    let inputBoxY = parseInt(inputBox.style.top);
    let inputBoxWidth = inputBox.offsetWidth;
    let inputBoxHeight = inputBox.offsetHeight;

    // bounce of the generated images
    for (let i = 0; i < allImages.length; i++) {
        let imgX = allImages[i].x;
        let imgY = allImages[i].y;

        let collisionChecker = checkCollision(inputBoxX, inputBoxY, inputBoxWidth, inputBoxHeight, imgX, imgY, drawImageWidth, drawImageHeight);
        if (collisionChecker.areCollided) {
            if (collisionChecker.horizontalCollision) {
                inputBoxXDirection = -inputBoxXDirection;
            }
            if (collisionChecker.verticalCollision) {
                inputBoxYDirection = -inputBoxYDirection;
            }
        }
    }

    // boucne of the window edges
    if (inputBoxX + inputBoxWidth > window.innerWidth || inputBoxX < 0) {
        inputBoxXDirection = -inputBoxXDirection;
    }
    if (inputBoxY + inputBoxHeight > window.innerHeight || inputBoxY < 0) {
        inputBoxYDirection = -inputBoxYDirection;
    }


    inputBox.style.left = inputBoxX + 1 * inputBoxXDirection + 'px';
    inputBox.style.top = inputBoxY + 1 * inputBoxYDirection + 'px';

    // clear the canvas
    ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgb(255, 255, 255)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // redraw all images
    for (let i = 0; i < allImages.length; i++) {
        let img = allImages[i];
        ctx.drawImage(img.image, img.x, img.y, drawImageWidth, drawImageHeight);
    }

    requestAnimationFrame(animate);
}


// dragging generated image
document.addEventListener('mousedown', (event) => {
    for (let i = 0; i < allImages.length; i++) {
        let img = allImages[i];
        if (event.x > img.x && event.x < img.x + img.image.width && event.y > img.y && event.y < img.y + img.image.height) {
            isDragging = true;
            draggingImg = img;
            break;
        }
    }
})

document.addEventListener('mousemove', (event) => {
    if (isDragging) {
        draggingImg.x = event.x - drawImageWidth / 2;
        draggingImg.y = event.y - drawImageHeight / 2;
    }
})

document.addEventListener('mouseup', () => {
    isDragging = false;
    draggingImg = null;
})


init();
animate();
