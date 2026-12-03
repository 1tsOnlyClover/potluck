import * as THREE from 'three';

function createGeometry( geometry, triangles ) {
  const result = new THREE.BufferGeometry();
  const attributes = Object.entries( geometry.attributes );
  const values = new Map( attributes.map( ( [ name ] ) => [ name, [] ] ) );
  let groupMaterial = null;
  let groupStart = 0;
  let vertexCount = 0;

  for ( const triangle of triangles ) {
    if ( groupMaterial !== null && triangle.materialIndex !== groupMaterial ) {
      result.addGroup( groupStart, vertexCount - groupStart, groupMaterial );
      groupStart = vertexCount;
    }
    groupMaterial = triangle.materialIndex;

    for ( const vertexIndex of triangle.vertices ) {
      for ( const [ name, attribute ] of attributes ) {
        const attributeValues = values.get( name );
        for ( let component = 0; component < attribute.itemSize; component++ ) {
          attributeValues.push( attribute.array[ vertexIndex * attribute.itemSize + component ] );
        }
      }
      vertexCount++;
    }
  }

  if ( vertexCount && geometry.groups.length ) {
    result.addGroup( groupStart, vertexCount - groupStart, groupMaterial );
  }

  for ( const [ name, attribute ] of attributes ) {
    result.setAttribute( name, new THREE.BufferAttribute(
      new attribute.array.constructor( values.get( name ) ),
      attribute.itemSize,
      attribute.normalized,
    ) );
  }

  if ( result.getAttribute( 'position' ) ) {
    result.computeBoundingBox();
    result.computeBoundingSphere();
  }
  return result;
}

export function splitGeometryByBrush( geometry, samples, radius ) {
  const position = geometry.getAttribute( 'position' );
  if ( !position || !samples.length || radius <= 0 ) return null;

  const index = geometry.getIndex();
  const vertexAt = offset => index ? index.getX( offset ) : offset;
  const triangleCount = Math.floor( ( index?.count ?? position.count ) / 3 );
  const selected = [];
  const remaining = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const center = new THREE.Vector3();
  const radiusSquared = radius * radius;

  for ( let triangleIndex = 0; triangleIndex < triangleCount; triangleIndex++ ) {
    const offset = triangleIndex * 3;
    const vertices = [ vertexAt( offset ), vertexAt( offset + 1 ), vertexAt( offset + 2 ) ];
    a.fromBufferAttribute( position, vertices[ 0 ] );
    b.fromBufferAttribute( position, vertices[ 1 ] );
    c.fromBufferAttribute( position, vertices[ 2 ] );
    center.copy( a ).add( b ).add( c ).multiplyScalar( 1 / 3 );

    const triangle = {
      vertices,
      materialIndex: geometry.groups.find( group => offset >= group.start && offset < group.start + group.count )?.materialIndex ?? 0,
    };
    if ( samples.some( sample => center.distanceToSquared( sample ) <= radiusSquared ) ) selected.push( triangle );
    else remaining.push( triangle );
  }

  if ( !selected.length ) return null;

  return {
    selectedGeometry: createGeometry( geometry, selected ),
    remainingGeometry: remaining.length ? createGeometry( geometry, remaining ) : null,
  };
}
