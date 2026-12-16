import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GaussianSplatPLYLoader } from "three/addons/loaders/GaussianSplatPLYLoader.js";
import { GaussianSplat } from "three/addons/objects/GaussianSplat.js";

let scene, camera, renderer;
let controls;
let cube;
let cnv3d;
let showTestCube = true; // only show test cube before everything started

const MODEL_VERSION = "kfarr/sharp-ml:2be5eda5c0ed5eee96e94f7391fe407d070be0d0aa567437fe7940133c789c21";
const URL = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";

async function init() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000); // fov, aspect, near, far
    camera.position.z = 5;
    renderer = new THREE.WebGPURenderer({ antialias: true }); // must use WebGPU for GaussianSplat
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    // create a simple cube
    let cubeGeometry = new THREE.BoxGeometry();
    let cubeMaterial = new THREE.MeshBasicMaterial({ color: 0x00ff00 });
    cube = new THREE.Mesh(cubeGeometry, cubeMaterial);
    scene.add(cube);

    controls = new OrbitControls(camera, renderer.domElement);

    await renderer.init();
    renderer.setAnimationLoop(animate);

    cnv3d = renderer.domElement;
    cnv3d.addEventListener("dragover", (event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
    });
    cnv3d.addEventListener("drop", async (event) => {
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (!file || !file.type.startsWith("image/")) {
            return;
        }
        const reader = new FileReader();
        let imageData = await new Promise((resolve, reject) => {
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
        let plyFile = await askSharpML(imageData);
        await drawPly(plyFile);
    });
}

function animate() {
    cube.rotation.x += 0.01;   
    controls.update();
    renderer.render(scene, camera);
}

async function askSharpML(imageData) {
    console.log("Sending image to SharpML...");
    let data = {
        version: MODEL_VERSION,
        input: {
            image:imageData
        }
    }

    let options = {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    }

    let response = await fetch(URL, options);
    let result = await response.json();
    if(!response.ok) {
        console.log("Error from SharpML:", result);
        return;
    }
    console.log("Received response from SharpML:", result);
    let outputPly  = result.output; 
    console.log("Received output from SharpML:", outputPly);
    return outputPly;
}

async function drawPly(plyFile){
    const loader = new GaussianSplatPLYLoader();
    const geometry = await loader.loadAsync(plyFile);
    const splat = new GaussianSplat(geometry);
    scene.add(splat);
    
    // get the current camera position and rotation
    const cameraPosition = camera.position.clone();
    const cameraRotation = camera.rotation.clone();
    // put the splat in front of the camera
    splat.position.copy(cameraPosition);
    splat.rotation.copy(cameraRotation);
    splat.translateZ(5); // move the splat 5 units in front of the camera

    if (showTestCube) {
        scene.remove(cube);
        showTestCube = false;
    }
}   

await init();
animate();