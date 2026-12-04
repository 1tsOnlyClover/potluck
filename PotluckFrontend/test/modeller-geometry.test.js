import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { splitGeometryByBrush } from '../js/modeller-geometry.js';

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
