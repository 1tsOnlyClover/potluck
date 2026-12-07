import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { restoreAssetView, serializeAssetScene } from '../js/modeller-scene.js';

function createControls( target ) {
  return {
    target,
    update() {},
  };
}

test('restores the saved camera view instead of reframing the loaded scene', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera( 52, 1.7, 0.2, 250 );
  camera.position.set( 3, 2, 8 );
  camera.lookAt( 1, 0.5, -2 );
  camera.zoom = 1.4;
  camera.updateProjectionMatrix();
  const controls = createControls( new THREE.Vector3( 1, 0.5, -2 ) );
  const savedPosition = camera.position.clone();
  const savedQuaternion = camera.quaternion.clone();
  const savedUp = camera.up.clone();
  const savedTarget = controls.target.clone();
  const serializedScene = serializeAssetScene( scene, camera, controls );
  const loadedScene = new THREE.ObjectLoader().parse( serializedScene );

  camera.position.set( -10, 3, 1 );
  camera.lookAt( 0, 0, 0 );
  controls.target.set( 0, 0, 0 );

  assert.equal( restoreAssetView( loadedScene, camera, controls ), true );
  assert.ok( camera.position.distanceTo( savedPosition ) < 1e-10 );
  assert.ok( camera.quaternion.angleTo( savedQuaternion ) < 1e-10 );
  assert.ok( camera.up.distanceTo( savedUp ) < 1e-10 );
  assert.ok( controls.target.distanceTo( savedTarget ) < 1e-10 );
  assert.equal( camera.fov, 52 );
  assert.equal( camera.zoom, 1.4 );
  assert.equal( camera.near, 0.2 );
  assert.equal( camera.far, 250 );
});

test('leaves the current view unchanged for older scenes without saved view data', () => {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set( 2, 3, 4 );
  const position = camera.position.clone();
  const controls = createControls( new THREE.Vector3( 0, 1, 0 ) );
  const target = controls.target.clone();

  assert.equal( restoreAssetView( scene, camera, controls ), false );
  assert.ok( camera.position.equals( position ) );
  assert.ok( controls.target.equals( target ) );
});

test('preserves saved mesh geometry, transforms, and material appearance', () => {
  const scene = new THREE.Scene();
  const geometry = new THREE.TorusGeometry( 0.8, 0.2, 12, 24 );
  const material = new THREE.MeshStandardMaterial( {
    color: 0x8c6541,
    emissive: 0x102030,
    roughness: 0.42,
    metalness: 0.18,
  } );
  const mesh = new THREE.Mesh( geometry, material );
  mesh.position.set( 1.5, -0.75, 2.25 );
  mesh.rotation.set( 0.3, 0.7, -0.2 );
  mesh.scale.set( 1.2, 0.8, 1.1 );
  scene.add( mesh );
  const camera = new THREE.PerspectiveCamera();
  const controls = createControls( new THREE.Vector3() );

  const loadedScene = new THREE.ObjectLoader().parse(
    serializeAssetScene( scene, camera, controls ),
  );
  const loadedMesh = loadedScene.children.find( child => child.isMesh );

  assert.ok( loadedMesh );
  assert.equal( loadedMesh.geometry.getAttribute( 'position' ).count, geometry.getAttribute( 'position' ).count );
  assert.ok( loadedMesh.position.equals( mesh.position ) );
  assert.ok( loadedMesh.quaternion.toArray().every(
    ( value, index ) => Math.abs( value - mesh.quaternion.toArray()[ index ] ) < 1e-12,
  ) );
  assert.ok( loadedMesh.scale.equals( mesh.scale ) );
  assert.equal( loadedMesh.material.color.getHex(), material.color.getHex() );
  assert.equal( loadedMesh.material.emissive.getHex(), material.emissive.getHex() );
  assert.equal( loadedMesh.material.roughness, material.roughness );
  assert.equal( loadedMesh.material.metalness, material.metalness );
});
