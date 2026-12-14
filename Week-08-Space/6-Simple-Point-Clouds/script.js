import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FlyControls } from "three/addons/controls/FlyControls.js";


let camera, scene, renderer, controls;
let cube, light;

let version = "vufinder/vggt-1b:8f588e57226dc37aecdfceda935eac3ab3f8632b48d385a6c2d86cf6bf73cd23";
const URL = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
let cnv;
let draggingStarted = false;
const timer = new THREE.Timer();
timer.connect(document);

function init3D() { 
    // Three things you will need: A Scene, a Camera, and a Renderer
    scene = new THREE.Scene();
    scene.background = new THREE.Color("#0f0f0f");
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    renderer = new THREE.WebGLRenderer();

    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    // to build a mesh: geometery + material
    const geometry = new THREE.BoxGeometry();
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true });
    cube = new THREE.Mesh(geometry, material);
    cube.position.set(0, 0, -50);
    cube.scale.set(10, 10, 10);
    scene.add(cube);


    light = new THREE.PointLight(0xffffff,10000);
    light.position.set(10,10,0);
    scene.add(light);

    camera.position.set(0, 0, 0);


    cnv = renderer.domElement;
    cnv.addEventListener('dragover', (event)=> {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
    });

    cnv.addEventListener('drop', (event)=> {
        // prevent the browser from opening the file
        event.preventDefault();
        // get the coordinates of the dropped

        const file = event.dataTransfer.files[0];
        const dragX = event.clientX;
        const dragY = event.clientY;
        // raise error if it is not an image file 
        if (!file.type.startsWith('image/')) {
            alert('Please drop an image file.');
            return;
        }
        // if file larger than 10MB, throw an error
        if (file.size > 10 * 1024 * 1024) {
            alert('Please drop an image file smaller than 10MB.');
            return;
        }

        // read this file as a b64 encoded string
        const reader = new FileReader();
        console.log("image file received");

        // create a on load callback
        reader.onload = async (event) => {
            console.log('image data loaded');
            const imageB64 = event.target.result;
            let pointCloudSrc = await imageToPointCloud(imageB64);

            // user raycasting to determine the position of the point cloud from the drag release coordinates
            const raycaster = new THREE.Raycaster();
            const mouse = new THREE.Vector2();
            // map to (-1, 1)
            mouse.x = (dragX / window.innerWidth) * 2 - 1;
            mouse.y = -(dragY / window.innerHeight) * 2 + 1;
            raycaster.setFromCamera(mouse, camera);
            
            const pointCloudPosition = new THREE.Vector3();
            raycaster.ray.at(5, pointCloudPosition); // set the position of the point cloud 30 units along the ray
            
            drawPointCloud(pointCloudSrc, pointCloudPosition);
        }
        reader.readAsDataURL(file);  // start reading the file as a data url

    });

    setupControls();

}


function animate(timestamp) {  //like draw
    cube.rotation.x += 0.01;
    cube.rotation.y += 0.01;
    renderer.render(scene, camera);

    timer.update(timestamp);
    const delta = timer.getDelta();
    controls.update(delta);
    requestAnimationFrame(animate);  //call it self, almost recursive
}

function setupControls() {
    controls = new FlyControls(camera, cnv);
    controls.dragToLook = true;
    controls.movementSpeed = 1; // world units per second
    controls.rollSpeed = 0.5; // turning speed
}

async function imageToPointCloud(b64String) {
    //console.log(b64String);
    console.log("asking point cloud");
    // change cursor to indicate processing
    document.body.style.cursor = 'progress';

    let data = {
        version:version,
        input:{
            inputs: [b64String], 
            return_pcd: true,
            pcd_source:"point_head"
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
    if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}, ${JSON.stringify(result)}`);
    }

    // // extract the point cloud
    let pointCloudSrc = result.output.point_cloud
    return pointCloudSrc;

}

function initInterface() {
    let textGuide = "Drag and drop an image";
    let textDiv = document.createElement('div');
    textDiv.textContent = textGuide;
    document.body.appendChild(textDiv);
    textDiv.style.position = 'absolute';
    textDiv.style.top = '5%';
    textDiv.style.left = '50%';
    textDiv.style.transform = 'translate(-50%, -50%)';
    textDiv.style.fontSize = '16px';
    textDiv.style.color = 'white';
    textDiv.style.textAlign = 'center';
}
    

async function drawPointCloud(pointCloudSrc, pointCloudPosition) {
    // reading glb
    const loader = new GLTFLoader();
    let pointCloud = await loader.loadAsync(pointCloudSrc);
    pointCloud.scene.position.copy(pointCloudPosition);

    scene.add(pointCloud.scene); 
}

init3D(); 
initInterface();
animate();
