
import * as THREE from 'three';

import Stats from 'three/addons/libs/stats.module.js';

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { Octree } from 'three/addons/math/Octree.js';
import { OctreeHelper } from 'three/addons/helpers/OctreeHelper.js';

import { Capsule } from 'three/addons/math/Capsule.js';

import { GUI } from 'three/addons/libs/lil-gui.module.min.js';

const clock = new THREE.Clock();

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x88ccee);
scene.fog = new THREE.Fog(0x88ccee, 0, 50);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.rotation.order = 'YXZ';

const fillLight1 = new THREE.HemisphereLight(0x8dc1de, 0x00668d, 1.5);
fillLight1.position.set(2, 1, 1);
scene.add(fillLight1);

const directionalLight = new THREE.DirectionalLight(0xffffff, 2.5);
directionalLight.position.set(- 5, 25, - 1);
directionalLight.castShadow = true;
directionalLight.shadow.camera.near = 0.01;
directionalLight.shadow.camera.far = 500;
directionalLight.shadow.camera.right = 30;
directionalLight.shadow.camera.left = - 30;
directionalLight.shadow.camera.top = 30;
directionalLight.shadow.camera.bottom = - 30;
directionalLight.shadow.mapSize.width = 1024;
directionalLight.shadow.mapSize.height = 1024;
directionalLight.shadow.radius = 4;
directionalLight.shadow.bias = - 0.00006;
scene.add(directionalLight);

const container = document.getElementById('gameScreen');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setAnimationLoop(animate);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
container.appendChild(renderer.domElement);

const stats = new Stats();
stats.domElement.style.position = 'absolute';
stats.domElement.style.top = '0px';
container.appendChild(stats.domElement);

const GRAVITY = 40;

const NUM_SPHERES = 100;
const SPHERE_RADIUS = 0.2;

const STEPS_PER_FRAME = 5;

const sphereGeometry = new THREE.IcosahedronGeometry(SPHERE_RADIUS, 5);
const sphereMaterial = new THREE.MeshLambertMaterial({ color: 0xdede8d });

const spheres = [];
let sphereIdx = 0;

for (let i = 0; i < NUM_SPHERES; i++) {

    const sphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
    sphere.castShadow = true;
    sphere.receiveShadow = true;

    scene.add(sphere);

    spheres.push({
        mesh: sphere,
        collider: new THREE.Sphere(new THREE.Vector3(0, - 100, 0), SPHERE_RADIUS),
        velocity: new THREE.Vector3()
    });

}

const worldOctree = new Octree();

const playerCollider = new Capsule(new THREE.Vector3(0, 0.35, 0), new THREE.Vector3(0, 1, 0), 0.35);

const playerVelocity = new THREE.Vector3();
const playerDirection = new THREE.Vector3();

let playerOnFloor = false;
let mouseTime = 0;

const keyStates = {};

const vector1 = new THREE.Vector3();
const vector2 = new THREE.Vector3();
const vector3 = new THREE.Vector3();

document.addEventListener('keydown', (event) => {

    keyStates[event.code] = true;

});

document.addEventListener('keyup', (event) => {

    keyStates[event.code] = false;

});

container.addEventListener('mousedown', () => {

    document.body.requestPointerLock();

    mouseTime = performance.now();

});

document.addEventListener('mouseup', () => {

    if (document.pointerLockElement !== null) throwBall();

});

document.body.addEventListener('mousemove', (event) => {

    if (document.pointerLockElement === document.body) {

        camera.rotation.y -= event.movementX / 500;
        camera.rotation.x -= event.movementY / 500;

    }

});

window.addEventListener('resize', onWindowResize);

function onWindowResize() {

    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize(window.innerWidth, window.innerHeight);

}

function throwBall() {

    const sphere = spheres[sphereIdx];

    camera.getWorldDirection(playerDirection);

    sphere.collider.center.copy(playerCollider.end).addScaledVector(playerDirection, playerCollider.radius * 1.5);

    // throw the ball with more force if we hold the button longer, and if we move forward

    const impulse = 15 + 30 * (1 - Math.exp((mouseTime - performance.now()) * 0.001));

    sphere.velocity.copy(playerDirection).multiplyScalar(impulse);
    sphere.velocity.addScaledVector(playerVelocity, 2);

    sphereIdx = (sphereIdx + 1) % spheres.length;

}

function playerCollisions() {

    const result = worldOctree.capsuleIntersect(playerCollider);

    playerOnFloor = false;

    if (result) {

        playerOnFloor = result.normal.y > 0;

        if (!playerOnFloor) {

            playerVelocity.addScaledVector(result.normal, - result.normal.dot(playerVelocity));

        }

        if (result.depth >= 1e-10) {

            playerCollider.translate(result.normal.multiplyScalar(result.depth));

        }

    }

}

function updatePlayer(deltaTime) {

    let damping = Math.exp(- 4 * deltaTime) - 1;

    if (!playerOnFloor) {

        playerVelocity.y -= GRAVITY * deltaTime;

        // small air resistance
        damping *= 0.1;

    }

    playerVelocity.addScaledVector(playerVelocity, damping);

    const deltaPosition = playerVelocity.clone().multiplyScalar(deltaTime);
    playerCollider.translate(deltaPosition);

    playerCollisions();

    camera.position.copy(playerCollider.end);

}

function playerSphereCollision(sphere) {

    const center = vector1.addVectors(playerCollider.start, playerCollider.end).multiplyScalar(0.5);

    const sphere_center = sphere.collider.center;

    const r = playerCollider.radius + sphere.collider.radius;
    const r2 = r * r;

    // approximation: player = 3 spheres

    for (const point of [playerCollider.start, playerCollider.end, center]) {

        const d2 = point.distanceToSquared(sphere_center);

        if (d2 < r2) {

            const normal = vector1.subVectors(point, sphere_center).normalize();
            const v1 = vector2.copy(normal).multiplyScalar(normal.dot(playerVelocity));
            const v2 = vector3.copy(normal).multiplyScalar(normal.dot(sphere.velocity));

            playerVelocity.add(v2).sub(v1);
            sphere.velocity.add(v1).sub(v2);

            const d = (r - Math.sqrt(d2)) / 2;
            sphere_center.addScaledVector(normal, - d);

        }

    }

}

function spheresCollisions() {

    for (let i = 0, length = spheres.length; i < length; i++) {

        const s1 = spheres[i];

        for (let j = i + 1; j < length; j++) {

            const s2 = spheres[j];

            const d2 = s1.collider.center.distanceToSquared(s2.collider.center);
            const r = s1.collider.radius + s2.collider.radius;
            const r2 = r * r;

            if (d2 < r2) {

                const normal = vector1.subVectors(s1.collider.center, s2.collider.center).normalize();
                const v1 = vector2.copy(normal).multiplyScalar(normal.dot(s1.velocity));
                const v2 = vector3.copy(normal).multiplyScalar(normal.dot(s2.velocity));

                s1.velocity.add(v2).sub(v1);
                s2.velocity.add(v1).sub(v2);

                const d = (r - Math.sqrt(d2)) / 2;

                s1.collider.center.addScaledVector(normal, d);
                s2.collider.center.addScaledVector(normal, - d);

            }

        }

    }

}

function updateSpheres(deltaTime) {

    spheres.forEach(sphere => {

        sphere.collider.center.addScaledVector(sphere.velocity, deltaTime);

        const result = worldOctree.sphereIntersect(sphere.collider);

        if (result) {

            sphere.velocity.addScaledVector(result.normal, - result.normal.dot(sphere.velocity) * 1.5);
            sphere.collider.center.add(result.normal.multiplyScalar(result.depth));

        } else {

            sphere.velocity.y -= GRAVITY * deltaTime;

        }

        const damping = Math.exp(- 1.5 * deltaTime) - 1;
        sphere.velocity.addScaledVector(sphere.velocity, damping);

        playerSphereCollision(sphere);

    });

    spheresCollisions();

    for (const sphere of spheres) {

        sphere.mesh.position.copy(sphere.collider.center);

    }

}

function getForwardVector() {

    camera.getWorldDirection(playerDirection);
    playerDirection.y = 0;
    playerDirection.normalize();

    return playerDirection;

}

function getSideVector() {

    camera.getWorldDirection(playerDirection);
    playerDirection.y = 0;
    playerDirection.normalize();
    playerDirection.cross(camera.up);

    return playerDirection;

}

function controls(deltaTime) {

    // gives a bit of air control
    const speedDelta = deltaTime * (playerOnFloor ? 25 : 8);

    if (keyStates['KeyW']) {

        playerVelocity.add(getForwardVector().multiplyScalar(speedDelta));

    }

    if (keyStates['KeyS']) {

        playerVelocity.add(getForwardVector().multiplyScalar(- speedDelta));

    }

    if (keyStates['KeyA']) {

        playerVelocity.add(getSideVector().multiplyScalar(- speedDelta));

    }

    if (keyStates['KeyD']) {

        playerVelocity.add(getSideVector().multiplyScalar(speedDelta));

    }

    if (playerOnFloor) {

        if (keyStates['Space']) {

            playerVelocity.y = 15;

        }

    }

}

const loader = new GLTFLoader().setPath('./src/models/gltf/');

loader.load('mapa1.glb', (gltf) => {

    scene.add(gltf.scene);

    worldOctree.fromGraphNode(gltf.scene);

    gltf.scene.traverse(child => {

        if (child.isMesh) {

            child.castShadow = true;
            child.receiveShadow = true;

            if (child.material.map) {

                child.material.map.anisotropy = 4;

            }

        }

    });

    const helper = new OctreeHelper(worldOctree);
    helper.visible = false;
    scene.add(helper);

    const gui = new GUI({ width: 200 });
    gui.add({ debug: false }, 'debug')
        .onChange(function (value) {

            helper.visible = value;

        });

});

const coordsDiv = document.createElement('div');
coordsDiv.style.position = 'absolute';
coordsDiv.style.bottom = '10px';
coordsDiv.style.left = '10px';
coordsDiv.style.padding = '6px 10px';
coordsDiv.style.background = 'rgba(0, 0, 0, 0.5)';
coordsDiv.style.color = '#00ff00';
coordsDiv.style.fontFamily = 'monospace';
coordsDiv.style.fontSize = '14px';
coordsDiv.style.borderRadius = '6px';
coordsDiv.style.pointerEvents = 'none'; // que no interfiera con clics
document.body.appendChild(coordsDiv);

// --- FUNCIÓN PARA ACTUALIZAR LAS COORDENADAS ---
function updateCoords() {
    const x = camera.position.x.toFixed(1);
    const y = camera.position.y.toFixed(1);
    const z = camera.position.z.toFixed(1);

    coordsDiv.innerHTML = `XYZ: ${x}, ${y}, ${z}`;
}



const Maintexture = new THREE.TextureLoader();

const geometryTP = new THREE.CylinderGeometry( 0.6, 0.6, 2, 32 );
const materialTP = new THREE.MeshBasicMaterial( { color: 0xffff00 } );
const cylinder = new THREE.Mesh( geometryTP, materialTP );
scene.add( cylinder );

cylinder.position.set(-100, 1, 2.8);
// URL a abrir cuando el jugador "entre" en la geometría del cilindro.
// Cambia este enlace por la página deseada.
const cylinderUrl = 'https://drive.google.com/file/d/1okjY1cRYz9iX02UHdwbNHZ4nsvFsj8fL/view?usp=sharing';
// Flag para evitar redirecciones repetidas
let hasEnteredCylinder = false;

const HV = Maintexture.load('./src/img/HVOF.png');
const geometryHV = new THREE.PlaneGeometry(3, 3);
const materialHV = new THREE.MeshBasicMaterial({ map: HV, side: THREE.DoubleSide, transparent: true });
const planeHV = new THREE.Mesh(geometryHV, materialHV);
scene.add(planeHV);
planeHV.rotation.set(0, (Math.PI) / 2, 0);
planeHV.position.set(-100, 3.5, 2.8);

const Texto1 = Maintexture.load('./src/img/Texto1.png');
const geometry = new THREE.PlaneGeometry(3, 3);
const material = new THREE.MeshBasicMaterial({ map: Texto1, side: THREE.DoubleSide, transparent: true });
const plane = new THREE.Mesh(geometry, material);
scene.add(plane);
plane.rotation.set(0, (Math.PI) / 2, 0);
plane.position.set(-15.2, -4, 2.8);

const Texto2 = Maintexture.load('./src/img/Texto2.png');
const geometry2 = new THREE.PlaneGeometry(5, 3);
const material2 = new THREE.MeshBasicMaterial({ map: Texto2, side: THREE.DoubleSide, transparent: true });
const plane2 = new THREE.Mesh(geometry2, material2);
scene.add(plane2);
plane2.rotation.set(0, (Math.PI) / 2, 0);
plane2.position.set(-24.8, -0.5, 2.8);

const Imagen1 = Maintexture.load('./src/img/Imagen1.png');
const geometry3 = new THREE.PlaneGeometry(5, 3);
const material3 = new THREE.MeshBasicMaterial({ map: Imagen1, side: THREE.DoubleSide, transparent: true });
const plane3 = new THREE.Mesh(geometry3, material3);
scene.add(plane3);
plane3.rotation.set(0, (5*Math.PI) / 6, 0);
plane3.position.set(-21.1, -3.5, 7);

const Imagen2 = Maintexture.load('./src/img/Imagen2.png');
const geometry4 = new THREE.PlaneGeometry(5, 3);
const material4 = new THREE.MeshBasicMaterial({ map: Imagen2, side: THREE.DoubleSide, transparent: true });
const plane4 = new THREE.Mesh(geometry4, material4);
scene.add(plane4);
plane4.rotation.set(0, (Math.PI) / 6, 0);
plane4.position.set(-21.1, -3.5, -1.8);

const Comic = Maintexture.load('./src/img/Comic.png');
const geometry8 = new THREE.PlaneGeometry(5, 3);
const material8 = new THREE.MeshBasicMaterial({ map: Comic, side: THREE.DoubleSide, transparent: true });
const plane8 = new THREE.Mesh(geometry8, material8);
scene.add(plane8);
plane8.rotation.set(0, (Math.PI) / 6, 0);
plane8.position.set(-45.4, -1, -1.8);

const Texto3 = Maintexture.load('./src/img/Texto3.png');
const geometry5 = new THREE.PlaneGeometry(5, 3);
const material5 = new THREE.MeshBasicMaterial({ map: Texto3, side: THREE.DoubleSide, transparent: true });
const plane5 = new THREE.Mesh(geometry5, material5);
scene.add(plane5);
plane5.rotation.set(0, (Math.PI) / 2, 0);
plane5.position.set(-47, 4.5, 2.8);

const Texto4 = Maintexture.load('./src/img/Texto4.png');
const geometry6 = new THREE.PlaneGeometry(5, 3);
const material6 = new THREE.MeshBasicMaterial({ map: Texto4, side: THREE.DoubleSide, transparent: true });
const plane6 = new THREE.Mesh(geometry6, material6);
scene.add(plane6);
plane6.rotation.set(0, (Math.PI) / 2, 0);
plane6.position.set(-47, 1.5, 2.8);

const Texto5 = Maintexture.load('./src/img/Texto5.png');
const geometry7 = new THREE.PlaneGeometry(5, 3);
const material7 = new THREE.MeshBasicMaterial({ map: Texto5, side: THREE.DoubleSide, transparent: true });
const plane7 = new THREE.Mesh(geometry7, material7);
scene.add(plane7);
plane7.rotation.set(0, (Math.PI) / 2, 0);
plane7.position.set(-24.8, -3.5, 2.8);

const Texto6 = Maintexture.load('./src/img/Texto6.png');
const geometry9 = new THREE.PlaneGeometry(5, 3);
const material9 = new THREE.MeshBasicMaterial({ map: Texto6, side: THREE.DoubleSide, transparent: true });
const plane9 = new THREE.Mesh(geometry9, material9);
scene.add(plane9);
plane9.rotation.set(0, (Math.PI) / 2, 0);
plane9.position.set(-66.2, 0, 2.8);

const Imagen3 = Maintexture.load('./src/img/Imagen3.png');
const geometry10 = new THREE.PlaneGeometry(3, 4);
const material10 = new THREE.MeshBasicMaterial({ map: Imagen3, side: THREE.DoubleSide, transparent: true });
const plane10 = new THREE.Mesh(geometry10, material10);
scene.add(plane10);
plane10.rotation.set(0, (2*Math.PI) / 3, 0);
plane10.position.set(-70.2, -0.8, 10.2);

const Imagen4 = Maintexture.load('./src/img/Imagen4.png');
const geometry11 = new THREE.PlaneGeometry(4, 4);
const material11 = new THREE.MeshBasicMaterial({ map: Imagen4, side: THREE.DoubleSide, transparent: true });
const plane11 = new THREE.Mesh(geometry11, material11);
scene.add(plane11);
plane11.rotation.set(0, (Math.PI) / 2, 0);
plane11.position.set(-70.2, -0.8, 2.8);

const Imagen5 = Maintexture.load('./src/img/Imagen5.png');
const geometry12 = new THREE.PlaneGeometry(4, 4);
const material12 = new THREE.MeshBasicMaterial({ map: Imagen5, side: THREE.DoubleSide, transparent: true });
const plane12 = new THREE.Mesh(geometry12, material12);
scene.add(plane12);
plane12.rotation.set(0, (Math.PI) / 3, 0);
plane12.position.set(-70.2, -0.8, -5);

const Imagen6 = Maintexture.load('./src/img/Imagen6.png');
const geometry13 = new THREE.PlaneGeometry(4, 4);
const material13 = new THREE.MeshBasicMaterial({ map: Imagen6, side: THREE.DoubleSide, transparent: true });
const plane13 = new THREE.Mesh(geometry13, material13);
scene.add(plane13);
plane13.rotation.set(0, (Math.PI) / 3, 0);
plane13.position.set(-70.2, 4, -5);

const Imagen7 = Maintexture.load('./src/img/Imagen7.png');
const geometry14 = new THREE.PlaneGeometry(3, 4);
const material14 = new THREE.MeshBasicMaterial({ map: Imagen7, side: THREE.DoubleSide, transparent: true });
const plane14 = new THREE.Mesh(geometry14, material14);
scene.add(plane14);
plane14.rotation.set(0, (2*Math.PI) / 3, 0);
plane14.position.set(-70.2, 4, 10.2);

const Imagen8 = Maintexture.load('./src/img/Imagen8.png');
const geometry15 = new THREE.PlaneGeometry(4, 4);
const material15 = new THREE.MeshBasicMaterial({ map: Imagen8, side: THREE.DoubleSide, transparent: true });
const plane15 = new THREE.Mesh(geometry15, material15);
scene.add(plane15);
plane15.rotation.set(0, (Math.PI) / 2, 0);
plane15.position.set(-70.2, 4, 2.8);

const video = document.createElement('video');
video.src = './src/img/corto.mp4';
video.load();
video.muted = true; // necesario para autoplay
video.loop = true;
video.play();

const videoTexture = new THREE.VideoTexture(video);
videoTexture.minFilter = THREE.LinearFilter;
videoTexture.magFilter = THREE.LinearFilter;
videoTexture.format = THREE.RGBFormat;

const videoMaterial = new THREE.MeshBasicMaterial({
  map: videoTexture,
  side: THREE.DoubleSide
});

const videoGeometry = new THREE.PlaneGeometry(16, 9);
const videoMesh = new THREE.Mesh(videoGeometry, videoMaterial);

videoMesh.scale.set(0.3, 0.3, 0.3);

videoMesh.position.set(-45.4, -1, 7.2);

videoMesh.rotation.set(0, 5*Math.PI / 6, 0);

scene.add(videoMesh);



const loaderp = new GLTFLoader().setPath( './src/models/gltf/' );

let muñeca;
loaderp.load( 'muñeca.glb', ( gltf ) => {
    console.log('loaderp: muñeca.glb loaded');
    muñeca = gltf.scene;
    // add and enable shadows
    scene.add( muñeca );
    muñeca.traverse( child => {
        if ( child.isMesh ) {
            child.castShadow = true;
            child.receiveShadow = true;
            if ( child.material && child.material.map ) child.material.map.anisotropy = 4;
        }
    } );

    muñeca.position.set(-47.8, -2.9, 5.4);
    muñeca.rotation.set(0, Math.PI / 2, 0);

} );

let Cancha;
loaderp.load( 'Cancha.glb', ( gltf ) => {
    console.log('loaderp: Cancha.glb loaded');
    Cancha = gltf.scene;
    // add and enable shadows
    scene.add( Cancha );
    Cancha.traverse( child => {
        if ( child.isMesh ) {
            child.castShadow = true;
            child.receiveShadow = true;
            if ( child.material && child.material.map ) child.material.map.anisotropy = 4;
        }
    } );

    Cancha.position.set(-48.4, 0, -48);
    Cancha.rotation.set(0, Math.PI / 2, 0);

} );

let R2D2;
loaderp.load( 'R2D2.glb', ( gltf ) => {
    console.log('loaderp: R2D2.glb loaded');
    R2D2 = gltf.scene;
    // add and enable shadows
    scene.add( R2D2 );
    R2D2.traverse( child => {
        if ( child.isMesh ) {
            child.castShadow = true;
            child.receiveShadow = true;
            if ( child.material && child.material.map ) child.material.map.anisotropy = 4;
        }
    } );

    R2D2.position.set(-45.4, -2.75, 2.8);
    R2D2.rotation.set(0, Math.PI / 2, 0);

} );

function teleportPlayerIfOob() {

    if (camera.position.y <= - 25) {

        playerCollider.start.set(0, 0.35, 0);
        playerCollider.end.set(0, 1, 0);
        playerCollider.radius = 0.35;
        camera.position.copy(playerCollider.end);
        camera.rotation.set(0, 0, 0);

    }

}


function animate() {

    const deltaTime = Math.min( 0.05, clock.getDelta() ) / STEPS_PER_FRAME;

    // we look for collisions in substeps to mitigate the risk of
    // an object traversing another too quickly for detection.

    for (let i = 0; i < STEPS_PER_FRAME; i++) {

        controls(deltaTime);

        updatePlayer(deltaTime);

        updateSpheres(deltaTime);

        teleportPlayerIfOob();

    }

    updateCoords();
    // Comprobar si la cámara está dentro del cilindro y redirigir
    if (!hasEnteredCylinder && typeof cylinder !== 'undefined') {
        const dist = camera.position.distanceTo(cylinder.position);
        // umbral: ajustar según tamaño / posición real
        if (dist < 1.2) {
            hasEnteredCylinder = true;
            // abrir en nueva pestaña; si prefieres redirigir la misma pestaña usa: window.location.href = cylinderUrl;
            window.open(cylinderUrl, '_blank');
        }
    }

    renderer.render(scene, camera);

    stats.update();

}
