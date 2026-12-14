import * as THREE from "three";
import { FlyControls } from "three/addons/controls/FlyControls.js";


let camera, scene, renderer, controls;
let cube, light;

let version = "vufinder/vggt-1b:8f588e57226dc37aecdfceda935eac3ab3f8632b48d385a6c2d86cf6bf73cd23";
let inpaintModel = "ideogram-ai/ideogram-v3-balanced";
// Each RGB channel must be at or below this value to count as near-black.
// 20 includes the scene background #0f0f0f (15, 15, 15).
const INPAINT_BLACK_THRESHOLD = 20;
const URL = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
let cnv;
const timer = new THREE.Timer();
timer.connect(document);

let flattenButton;

function init3D() { 
    // Three things you will need: A Scene, a Camera, and a Renderer
    scene = new THREE.Scene();
    scene.background = new THREE.Color("#0f0f0f");
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    renderer = new THREE.WebGLRenderer();

    let threeContainer = document.getElementById('three-container');
    // set the renderer height to three.container's height, while cap the ratio tO 16:9
    const ratio = threeContainer.clientWidth / threeContainer.clientHeight;
    const cappedRatio = Math.min(ratio, 16 / 9);
    const height = threeContainer.clientHeight;
    const width = height * cappedRatio;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    threeContainer.appendChild(renderer.domElement);
    renderer.domElement.id = 'three-canvas';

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
            // crop the image to square
            const imageB64 = await cropImageToSquare(event.target.result);
            let { points, confidence, cameraPose, rgb} = await imageToPointCloud(imageB64);

            // user raycasting to determine the position of the point cloud from the drag release coordinates
            const raycaster = new THREE.Raycaster();
            const mouse = new THREE.Vector2();
            // map to (-1, 1)
            mouse.x = (dragX / window.innerWidth) * 2 - 1;
            mouse.y = -(dragY / window.innerHeight) * 2 + 1;
            raycaster.setFromCamera(mouse, camera);
            
            const pointCloudPosition = new THREE.Vector3();
            raycaster.ray.at(5, pointCloudPosition); // set the position of the point cloud 30 units along the ray
            
            drawPointCloud(points, confidence, cameraPose, rgb);
        }
        reader.readAsDataURL(file);  // start reading the file as a data url

    });

    setupControls();

}
function cropImageToSquare(imageB64) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            const size = Math.min(img.width, img.height);
            canvas.width = size;
            canvas.height = size;
            const offsetX = (img.width - size) / 2;
            const offsetY = (img.height - size) / 2;
            ctx.drawImage(img, offsetX, offsetY, size, size, 0, 0, size, size);
            resolve(canvas.toDataURL('image/png'));
        };
        img.onerror = reject;
        img.src = imageB64;
    });
}
function initInterface() {
    let textGuide = "Drag and drop an image";
    let textDiv = document.createElement('div');
    textDiv.textContent = textGuide;
    document.body.appendChild(textDiv);
    textDiv.style.position = 'absolute';
    textDiv.style.top = '5%';
    textDiv.style.left = '5%';
    //textDiv.style.transform = 'translate(-50%, -50%)';
    textDiv.style.fontSize = '16px';
    textDiv.style.color = 'white';
    textDiv.style.textAlign = 'center';

    flattenButton = document.getElementById('flatten-button');
    flattenButton.addEventListener('click', async () => {
        flattenButton.disabled = true;
        flattenButton.textContent = 'Generating…';
        try {
            await flattenTo2D();
        } catch (error) {
            console.error('Flatten failed:', error);
            const message = document.createElement('p');
            message.textContent = `Flatten failed: ${error.message}`;
            document.getElementById('img-container').appendChild(message);
        } finally {
            flattenButton.disabled = false;
            flattenButton.textContent = 'Flatten!';
        }
    });
}

function appendImagePreview(src, label) {
    const figure = document.createElement('figure');
    const caption = document.createElement('figcaption');
    caption.textContent = label;
    const img = document.createElement('img');
    img.src = src;
    img.alt = label;
    figure.append(caption, img);
    document.getElementById('img-container').appendChild(figure);
    return { img, caption };
}

function createInpaintMask(snapshot, threshold = INPAINT_BLACK_THRESHOLD) {
    const mask = document.createElement('canvas');
    mask.width = snapshot.width;
    mask.height = snapshot.height;
    const ctx = mask.getContext('2d');
    ctx.drawImage(snapshot, 0, 0);
    const pixels = ctx.getImageData(0, 0, mask.width, mask.height);
    const rgba = pixels.data;

    for (let i = 0; i < rgba.length; i += 4) {
        const isBlack = rgba[i] <= threshold &&
            rgba[i + 1] <= threshold && rgba[i + 2] <= threshold;
        // Ideogram: black = inpaint, white = preserve. Keep the mask opaque.
        const value = isBlack || rgba[i + 3] === 0 ? 0 : 255;
        rgba[i] = value;
        rgba[i + 1] = value;
        rgba[i + 2] = value;
        rgba[i + 3] = 255;
    }

    ctx.putImageData(pixels, 0, 0);
    return mask.toDataURL('image/png');
}

async function flattenTo2D() {
    // Render and capture synchronously, before WebGL can clear the drawing buffer.
    renderer.render(scene, camera);
    const snapshot = document.createElement('canvas');
    snapshot.width = cnv.width;
    snapshot.height = cnv.height;
    snapshot.getContext('2d').drawImage(cnv, 0, 0);
    // Build both PNGs from the same frozen frame, at identical dimensions.
    const imgB64 = snapshot.toDataURL('image/png');
    const maskB64 = createInpaintMask(snapshot);
    const preview = appendImagePreview(imgB64, '3D snapshot');
    let data = {
        model: inpaintModel,
        input:{
            image: imgB64,
            mask: maskB64,
            prompt: 'Complete the missing regions of this scene seamlessly, continuing the visible objects, surfaces, colors, lighting, and perspective. Preserve the existing composition and camera viewpoint.'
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
    console.log("result:", result);
    const imageUrl = Array.isArray(result.output) ? result.output[0] : result.output;
    if (typeof imageUrl !== 'string' || !imageUrl) {
        throw new Error('The model did not return an image URL.');
    }
    preview.img.src = imageUrl;
    preview.img.alt = 'Generated image';
    preview.caption.textContent = 'Generated image';
    return imageUrl;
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
        // fieldToConvertBase64ToURL:"inputs", // replicate clip needs a url, the proxy converts base64 to url and host it
        // fileFormat:"jpg",
        input:{
            inputs: [b64String], 
            return_pcd: false,
            pcd_source:"point_head",
            // only keet the pose_enc in json to accelerate json decoding
            keys_to_exclude: "depth,depth_conf",
            to_base64: true // since we only have a small array specifying camera position, b64 encoding is not necessary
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
    console.log("result:", result);
    const jsonData = await fetch(result.output.data[0]);
    const predictions = await jsonData.json();
    console.log("predictions:", predictions);
    const points = decodeFloat32(predictions.world_points);
    const confidence = decodeFloat32(predictions.world_points_conf);
    const cameraPose = decodeFloat32(predictions.pose_enc);
    const rgb = Uint8Array.from(
        atob(predictions.image.data),
        char => char.charCodeAt(0)
    );
    // // extract the point cloud
    // let pointCloudSrc = result.output.point_cloud

    // // extract the camera pose
    // let jsonData = JSON.parse(result.output.data[0]);
    // console.log("Camera pose:", jsonData);
    // let cameraPose = jsonData.pose_enc.data;
    // console.log("Camera pose data:", cameraPose);


    // document.body.style.cursor = 'default';
    // return { pointCloudSrc, cameraPose };
    return { points, confidence, cameraPose, rgb };

}

function decodeFloat32(field) {
    const bytes = Uint8Array.from(
        atob(field.data),
        char => char.charCodeAt(0)
    );

    const view = new DataView(bytes.buffer);
    const values = new Float32Array(bytes.length / 4);

    for (let i = 0; i < values.length; i++) {
        values[i] = view.getFloat32(i * 4, true);
    }

    return values;
}

async function drawPointCloud(points, confidence, cameraPose, rgb) {
    console.log("drawing point cloud");
    
    // VGGT's pose_enc is a 9 el array with [tx,ty,tz,qx,qy,qz,qw,verticalFOV, horizontalFOV]
    // tx, ty, tz are world to camera translation
    // qx, qy, qz, qw are the camera's orientation as a quaternion
    // verticalFOV and horizontalFOV are the camera's field of view angles
    // Refer to https://github.com/facebookresearch/vggt/blob/main/vggt/utils/pose_enc.py for more details

    // create a point cloud geometry
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3, true));
    const material = new THREE.PointsMaterial({ size: 0.001, vertexColors: true, sizeAttenuation: true });
    const pointCloud = new THREE.Points(geometry, material);
    
    // align the cloud with my camera
    const [tx, ty, tz, qx, qy, qz, qw] = cameraPose;
    let placement = camera.matrixWorld.clone();
    const worldToCamera = new THREE.Matrix4().compose(
        new THREE.Vector3(tx, ty, tz),
        new THREE.Quaternion(qx, qy, qz, qw).normalize(),
        new THREE.Vector3(1, 1, 1)
    );
    const axisConversion = new THREE.Matrix4().makeScale(1,-1,-1);
    placement = placement.multiply(axisConversion).multiply(worldToCamera);
    pointCloud.matrixAutoUpdate = false;
    pointCloud.matrix.copy(placement);

    scene.add(pointCloud);   
}

init3D(); 
initInterface();
animate();
