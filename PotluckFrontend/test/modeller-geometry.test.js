import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  clearLegacyChunkSelectionTint,
  getBrushWeight,
  isPointInsideBrush,
  splitGeometryByBrush,
} from '../js/modeller-geometry.js';

function assertClosedGeometry( geometry ) {
  const position = geometry.getAttribute( 'position' );
  const edges = new Map();
  const pointKey = index => [
    position.getX( index ),
    position.getY( index ),
    position.getZ( index ),
  ].map( value => Math.abs( value ) < 0.000005 ? '0' : value.toFixed( 5 ) ).join( ',' );

  for ( let i = 0; i < position.count; i += 3 ) {
    for ( let j = 0; j < 3; j++ ) {
      const a = pointKey( i + j );
      const b = pointKey( i + ( j + 1 ) % 3 );
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      edges.set( key, ( edges.get( key ) || 0 ) + 1 );
    }
  }

  assert.ok( [ ...edges.values() ].every( edgeCount => edgeCount === 2 ) );
}

test('splits selected brush triangles from the remaining geometry', () => {
  const geometry = new THREE.SphereGeometry( 1, 16, 12 );
  const originalTriangleCount = geometry.index.count / 3;
  const split = splitGeometryByBrush(
    geometry,
    [ new THREE.Vector3( 0, 0, 1 ) ],
    0.3,
  );

  assert.ok( split );
  assert.ok( split.selectedGeometry.getAttribute( 'position' ).count > 0 );
  assert.ok( split.remainingGeometry.getAttribute( 'position' ).count > 0 );
  assert.equal( split.selectedGeometry.index, null );
  assert.ok(
    ( split.selectedGeometry.getAttribute( 'position' ).count
      + split.remainingGeometry.getAttribute( 'position' ).count ) / 3 >= originalTriangleCount,
  );
  assertClosedGeometry( split.selectedGeometry );
  assertClosedGeometry( split.remainingGeometry );
  assert.ok( split.selectedGeometry.getAttribute( 'normal' ) );
  assert.ok( split.remainingGeometry.getAttribute( 'normal' ) );
});

test('returns null when the brush covers no triangle centers', () => {
  const geometry = new THREE.BoxGeometry( 1, 1, 1 );
  const split = splitGeometryByBrush(
    geometry,
    [ new THREE.Vector3( 0, 0, 0 ) ],
    0.01,
  );

  assert.equal( split, null );
});

test('supports circle, square, triangle, and oval brush footprints', () => {
  const center = new THREE.Vector3();
  const sample = { point: center, normal: new THREE.Vector3( 0, 0, 1 ) };
  const point = ( x, y, z = 0 ) => new THREE.Vector3( x, y, z );

  assert.equal( isPointInsideBrush( point( 0.8, 0 ), [ sample ], 1, 'circle' ), true );
  assert.equal( isPointInsideBrush( point( 0.8, 0.8 ), [ sample ], 1, 'circle' ), false );
  assert.equal( isPointInsideBrush( point( 0.8, 0.8 ), [ sample ], 1, 'square' ), true );
  assert.equal( isPointInsideBrush( point( 0, 0.8 ), [ sample ], 1, 'triangle' ), true );
  assert.equal( isPointInsideBrush( point( 0, -0.8 ), [ sample ], 1, 'triangle' ), false );
  assert.equal( isPointInsideBrush( point( 0, 0.7 ), [ sample ], 1, 'oval' ), false );
  assert.equal( isPointInsideBrush( point( 0, 0, 1.1 ), [ sample ], 1, 'square' ), false );
});

test('sculpt brush weight fades smoothly to zero at a circular edge', () => {
  const sample = {
    point: new THREE.Vector3(),
    normal: new THREE.Vector3( 0, 0, 1 ),
  };
  const weightAt = ( x, y = 0 ) => getBrushWeight(
    new THREE.Vector3( x, y, 0 ),
    sample,
    1,
    'circle',
  );

  assert.equal( weightAt( 0 ), 1 );
  assert.ok( weightAt( 0.25 ) < 1 && weightAt( 0.25 ) > 0 );
  assert.ok( weightAt( 0.5 ) < weightAt( 0.25 ) );
  assert.equal( weightAt( 1 ), 0 );
  assert.equal( weightAt( 0.8, 0.8 ), 0 );
});

test('brush erasing leaves only the closed remainder of the mesh', () => {
  const geometry = new THREE.SphereGeometry( 1, 16, 12 );
  const split = splitGeometryByBrush(
    geometry,
    [ { point: new THREE.Vector3( 0, 0, 1 ), normal: new THREE.Vector3( 0, 0, 1 ) } ],
    0.3,
    'circle',
  );

  assert.ok( split );
  assert.ok( split.selectedGeometry.getAttribute( 'position' ).count > 0 );
  assert.ok( split.remainingGeometry.getAttribute( 'position' ).count > 0 );
  assertClosedGeometry( split.remainingGeometry );
});

test('supports detaching the complete geometry', () => {
  const geometry = new THREE.BoxGeometry( 1, 1, 1 );
  const split = splitGeometryByBrush(
    geometry,
    [ new THREE.Vector3() ],
    2,
  );

  assert.ok( split );
  assert.equal( split.remainingGeometry, null );
  assert.equal(
    split.selectedGeometry.getAttribute( 'position' ).count,
    geometry.index.count,
  );
});

test('clears only the saved selection tint from detached chunks', () => {
  const greenMaterial = new THREE.MeshStandardMaterial( { emissive: 0x315b3f } );
  const detachedChunk = new THREE.Mesh( new THREE.BoxGeometry(), greenMaterial );
  detachedChunk.userData.detachedChunk = true;
  clearLegacyChunkSelectionTint( detachedChunk );
  assert.equal( greenMaterial.emissive.getHex(), 0x000000 );

  const intentionalGreenMaterial = new THREE.MeshStandardMaterial( { emissive: 0x315b3f } );
  const normalModel = new THREE.Mesh( new THREE.BoxGeometry(), intentionalGreenMaterial );
  clearLegacyChunkSelectionTint( normalModel );
  assert.equal( intentionalGreenMaterial.emissive.getHex(), 0x315b3f );
});
