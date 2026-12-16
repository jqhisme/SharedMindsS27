import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

let camera, scene, renderer;
let controls;
let light;
let cnv3d;

let bgGeometry, bgMaterial, bgSphere;

const URL = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
const MODEL_VERSION = "igorriti/flux-360:d26037255a2b298408505e2fbd0bf7703521daca8f07e8c8f335ba874b4aa11a";



function init3D() { 
    scene = new THREE.Scene();
    scene.background = new THREE.Color("#ffffff");
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    renderer = new THREE.WebGLRenderer();
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);
    cnv3d = renderer.domElement;


    light = new THREE.PointLight(0xFF00);
    light.position.set(0, 0, 0);

    scene.add(light);
    // Face the center of the mirrored sphere texture (the negative X direction).
    camera.position.set(5, 0, 0);

    controls = new OrbitControls(camera, renderer.domElement);

    //background geometry
    bgGeometry = new THREE.SphereGeometry(950, 60, 40);
    bgGeometry.scale(-1, 1, 1);

    // create a temporary canvas with text, get that as a texture and apply it to the background sphere
    let canvas = document.createElement("canvas");
    canvas.width = 2048;
    canvas.height = 1024;
    let ctx = canvas.getContext("2d");
    // CanvasTexture uses painted pixels, not the canvas element's CSS background.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000000";
    ctx.font = "60px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Drop an image here", canvas.width / 2, canvas.height / 2);

    let defaultTexture = new THREE.CanvasTexture(canvas);
    bgMaterial = new THREE.MeshBasicMaterial({ map: defaultTexture });
    bgSphere = new THREE.Mesh(bgGeometry, bgMaterial);
    scene.add(bgSphere);
}


function animate() {
    controls.update();  //orbit controls
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
}



init3D();
cnv3d.addEventListener('dragover', (event)=> {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
    });

cnv3d.addEventListener('drop', async (event)=> {
        event.preventDefault();
        // check if the dropped file is an image
        if (event.dataTransfer.files.length > 0 && event.dataTransfer.files[0].type.startsWith('image/')) {

            const file = event.dataTransfer.files[0];

            const imageData = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(file);
            });

            let data = {
                version: MODEL_VERSION,
                fieldToConvertBase64ToURL: "image",
                fileFormat:"jpg",
                input: {
                    prompt:"A panoramic image of the uploaded image, 360 view in the style of TOK",
                    image: imageData.split(',')[1], // remove the data:image/jpeg;base64, part
                }
            }

            let options = {
                method: 'POST',
                headers:{
                   "Content-Type": "application/json"
                },
                body: JSON.stringify(data),
            }
            // get the current bgMaterial, and draw "asking image to generate panorama..." on it, then set it back to the bgSphere
            let canvas = document.createElement("canvas");
            canvas.width = 2048;
            canvas.height = 1024;
            let ctx = canvas.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = "#000000";
            ctx.font = "60px Arial";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("Asking panorama...", canvas.width / 2, canvas.height / 2);
            let askingTexture = new THREE.CanvasTexture(canvas);
            bgSphere.material.map = askingTexture;
            bgSphere.material.needsUpdate = true;

            // make the request to the API
            let response = await fetch(URL, options);
            let result = await response.json();
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}, ${JSON.stringify(result)}`);
            }
            let bgImg = result.output[0];

            // map the image to a texture and apply it to the background sphere by setting bgSphere.material.map to the new texture
            let panoTexture = new THREE.TextureLoader().load(bgImg);
            panoTexture.encoding = THREE.sRGBEncoding;
            bgSphere.material.map = panoTexture;
            bgSphere.material.needsUpdate = true;
        }
    });

animate();
