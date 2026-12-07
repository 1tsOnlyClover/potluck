import * as THREE from 'three';

export function clearLegacyChunkSelectionTint( object ) {
  if ( !object.isMesh || !object.userData.detachedChunk ) return;
  const materials = Array.isArray( object.material ) ? object.material : [ object.material ];
  for ( const material of materials ) {
    if ( material.emissive?.getHex() === 0x315b3f ) material.emissive.set( 0x000000 );
  }
}

function getBrushPlanePoint( point, sample, radius, shape ) {
  const normal = ( sample.normal || new THREE.Vector3( 0, 0, 1 ) ).clone().normalize();
  const axis = Math.abs( normal.y ) < 0.9
    ? new THREE.Vector3( 0, 1, 0 )
    : new THREE.Vector3( 1, 0, 0 );
  const tangentX = new THREE.Vector3().crossVectors( axis, normal ).normalize();
  const tangentY = new THREE.Vector3().crossVectors( normal, tangentX ).normalize();
  const delta = point.clone().sub( sample.point || sample );
  if ( Math.abs( delta.dot( normal ) ) > radius ) return null;

  const x = delta.dot( tangentX );
  const y = delta.dot( tangentY );
  if ( shape === 'square' ) {
    return Math.abs( x ) <= radius && Math.abs( y ) <= radius;
  }
  if ( shape === 'oval' ) {
    return ( x * x ) / ( radius * radius )
      + ( y * y ) / ( radius * radius * 0.4225 ) <= 1;
  }
  if ( shape === 'triangle' ) {
    const vertices = [
      new THREE.Vector2( 0, radius ),
      new THREE.Vector2( -Math.sqrt( 3 ) * radius / 2, -radius / 2 ),
      new THREE.Vector2( Math.sqrt( 3 ) * radius / 2, -radius / 2 ),
    ];
    const testPoint = new THREE.Vector2( x, y );
    let inside = false;
    for ( let i = 0, j = vertices.length - 1; i < vertices.length; j = i++ ) {
      const current = vertices[ i ];
      const previous = vertices[ j ];
      if ( ( current.y > y ) !== ( previous.y > y )
        && x < ( previous.x - current.x ) * ( y - current.y ) / ( previous.y - current.y ) + current.x ) {
        inside = !inside;
      }
    }
    return inside || vertices.some( vertex => vertex.distanceTo( testPoint ) <= 1e-8 );
  }
  return x * x + y * y <= radius * radius;
}

export function createBrushWeight( sample, radius, shape = 'circle' ) {
  if ( radius <= 0 ) return () => 0;
  const normal = ( sample.normal || new THREE.Vector3( 0, 0, 1 ) ).clone().normalize();
  const axis = Math.abs( normal.y ) < 0.9
    ? new THREE.Vector3( 0, 1, 0 )
    : new THREE.Vector3( 1, 0, 0 );
  const tangentX = new THREE.Vector3().crossVectors( axis, normal ).normalize();
  const tangentY = new THREE.Vector3().crossVectors( normal, tangentX ).normalize();
  const origin = sample.point || sample;
  const triangle = [
    [ 0, 1 ],
    [ -Math.sqrt( 3 ) / 2, -0.5 ],
    [ Math.sqrt( 3 ) / 2, -0.5 ],
  ];

  return point => {
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    const dz = point.z - origin.z;
    const x = ( dx * tangentX.x + dy * tangentX.y + dz * tangentX.z ) / radius;
    const y = ( dx * tangentY.x + dy * tangentY.y + dz * tangentY.z ) / radius;
    const depth = ( dx * normal.x + dy * normal.y + dz * normal.z ) / radius;
    let distance;

    if ( shape === 'square' ) {
      distance = Math.max( Math.abs( x ), Math.abs( y ), Math.abs( depth ) );
    } else if ( shape === 'oval' ) {
      distance = Math.sqrt( x * x + y * y / 0.4225 + depth * depth );
    } else if ( shape === 'triangle' ) {
      let inside = false;
      let edgeDistance = Infinity;
      for ( let i = 0, j = triangle.length - 1; i < triangle.length; j = i++ ) {
        const [ currentX, currentY ] = triangle[ i ];
        const [ previousX, previousY ] = triangle[ j ];
        if ( ( currentY > y ) !== ( previousY > y )
          && x < ( previousX - currentX ) * ( y - currentY ) / ( previousY - currentY ) + currentX ) {
          inside = !inside;
        }
        const edgeX = currentX - previousX;
        const edgeY = currentY - previousY;
        const edgeLengthSquared = edgeX * edgeX + edgeY * edgeY;
        const projection = THREE.MathUtils.clamp(
          ( ( x - previousX ) * edgeX + ( y - previousY ) * edgeY ) / edgeLengthSquared,
          0,
          1,
        );
        edgeDistance = Math.min( edgeDistance, Math.hypot(
          x - previousX - projection * edgeX,
          y - previousY - projection * edgeY,
        ) );
      }
      if ( !inside ) return 0;
      distance = Math.max( Math.abs( depth ), 1 - edgeDistance / 0.5 );
    } else {
      distance = Math.sqrt( x * x + y * y + depth * depth );
    }

    if ( distance >= 1 ) return 0;
    const smoothDistance = distance * distance * distance
      * ( distance * ( distance * 6 - 15 ) + 10 );
    return 1 - smoothDistance;
  };
}

export function getBrushWeight( point, sample, radius, shape = 'circle' ) {
  return createBrushWeight( sample, radius, shape )( point );
}

export function isPointInsideBrush( point, samples, radius, shape = 'circle' ) {
  return samples.some( sample => getBrushPlanePoint( point, sample, radius, shape ) );
}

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

    for ( let triangleVertex = 0; triangleVertex < triangle.vertices.length; triangleVertex++ ) {
      const vertexIndex = triangle.vertices[ triangleVertex ];
      for ( const [ name, attribute ] of attributes ) {
        const attributeValues = values.get( name );
        if ( triangle.cap && name === 'normal' ) {
          attributeValues.push( ...triangle.cap.normal.toArray() );
          continue;
        }
        if ( triangle.cap && name === 'uv' ) {
          attributeValues.push( ...triangle.cap.uvs[ triangleVertex ] );
          continue;
        }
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

function positionKey( position, index ) {
  return [
    position.getX( index ),
    position.getY( index ),
    position.getZ( index ),
  ].map( value => Math.abs( value ) < 0.0000005 ? '0' : value.toFixed( 6 ) ).join( ',' );
}

function createCapTriangles( geometry, triangles ) {
  const position = geometry.getAttribute( 'position' );
  const edges = new Map();
  const pointsByKey = new Map();
  const addEdge = ( startIndex, endIndex ) => {
    const start = positionKey( position, startIndex );
    const end = positionKey( position, endIndex );
    if ( start === end ) return;
    pointsByKey.set( start, startIndex );
    pointsByKey.set( end, endIndex );
    const key = start < end ? `${start}|${end}` : `${end}|${start}`;
    const edge = edges.get( key );
    if ( edge ) edge.count++;
    else edges.set( key, { start, end, count: 1 } );
  };

  for ( const triangle of triangles ) {
    const [ a, b, c ] = triangle.vertices;
    addEdge( a, b );
    addEdge( b, c );
    addEdge( c, a );
  }

  const boundaryEdges = [ ...edges.values() ].filter( edge => edge.count === 1 );
  const adjacent = new Map();
  for ( const edge of boundaryEdges ) {
    for ( const [ start, end ] of [ [ edge.start, edge.end ], [ edge.end, edge.start ] ] ) {
      const neighbors = adjacent.get( start ) || [];
      neighbors.push( end );
      adjacent.set( start, neighbors );
    }
  }

  const usedEdges = new Set();
  const caps = [];
  const edgeKey = ( a, b ) => a < b ? `${a}|${b}` : `${b}|${a}`;
  for ( const [ start, neighbors ] of adjacent ) {
    if ( neighbors.length !== 2 ) continue;
    for ( const firstNext of neighbors ) {
      if ( usedEdges.has( edgeKey( start, firstNext ) ) ) continue;

      const loop = [ start ];
      let previous = start;
      let current = firstNext;
      usedEdges.add( edgeKey( previous, current ) );
      while ( current !== start && loop.length <= adjacent.size ) {
        loop.push( current );
        const nextCandidates = ( adjacent.get( current ) || [] ).filter( next => next !== previous );
        if ( nextCandidates.length !== 1 ) break;
        const next = nextCandidates[ 0 ];
        if ( usedEdges.has( edgeKey( current, next ) ) && next !== start ) break;
        usedEdges.add( edgeKey( current, next ) );
        previous = current;
        current = next;
      }
      if ( current !== start || loop.length < 3 ) continue;

      const firstEdge = boundaryEdges.find( edge => edgeKey( edge.start, edge.end ) === edgeKey( loop[ 0 ], loop[ 1 ] ) );
      if ( firstEdge?.start !== loop[ 0 ] ) loop.splice( 1, loop.length - 1, ...loop.slice( 1 ).reverse() );
      const vertices = loop.map( key => pointsByKey.get( key ) );
      const normal = new THREE.Vector3();
      for ( let i = 0; i < vertices.length; i++ ) {
        const currentPoint = new THREE.Vector3().fromBufferAttribute( position, vertices[ i ] );
        const nextPoint = new THREE.Vector3().fromBufferAttribute( position, vertices[ ( i + 1 ) % vertices.length ] );
        normal.x += ( currentPoint.y - nextPoint.y ) * ( currentPoint.z + nextPoint.z );
        normal.y += ( currentPoint.z - nextPoint.z ) * ( currentPoint.x + nextPoint.x );
        normal.z += ( currentPoint.x - nextPoint.x ) * ( currentPoint.y + nextPoint.y );
      }
      if ( normal.lengthSq() < 1e-12 ) continue;
      normal.negate().normalize();

      const axis = Math.abs( normal.y ) < 0.9
        ? new THREE.Vector3( 0, 1, 0 )
        : new THREE.Vector3( 1, 0, 0 );
      const u = new THREE.Vector3().crossVectors( axis, normal ).normalize();
      const v = new THREE.Vector3().crossVectors( normal, u ).normalize();
      const origin = new THREE.Vector3().fromBufferAttribute( position, vertices[ 0 ] );
      const projected = vertices.map( index => {
        const point = new THREE.Vector3().fromBufferAttribute( position, index ).sub( origin );
        return new THREE.Vector2( point.dot( u ), point.dot( v ) );
      } );
      const faces = THREE.ShapeUtils.triangulateShape( projected, [] );
      if ( !faces.length ) {
        for ( let index = 1; index < vertices.length - 1; index++ ) {
          faces.push( [ 0, index, index + 1 ] );
        }
      }

      for ( const face of faces ) {
        const [ a, b, c ] = face;
        const winding = projected[ b ].clone().sub( projected[ a ] )
          .cross( projected[ c ].clone().sub( projected[ a ] ) );
        const faceVertices = winding >= 0
          ? [ vertices[ a ], vertices[ b ], vertices[ c ] ]
          : [ vertices[ a ], vertices[ c ], vertices[ b ] ];
        caps.push({
          vertices: faceVertices,
          materialIndex: 0,
          cap: {
            normal,
            uvs: faceVertices.map( index => {
              const point = new THREE.Vector3().fromBufferAttribute( position, index ).sub( origin );
              return [ point.dot( u ), point.dot( v ) ];
            } ),
          },
        });
      }
    }
  }
  return caps;
}

export function splitGeometryByBrush( geometry, samples, radius, shape = 'circle' ) {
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
    if ( isPointInsideBrush( center, samples, radius, shape ) ) selected.push( triangle );
    else remaining.push( triangle );
  }

  if ( !selected.length ) return null;

  return {
    selectedGeometry: createGeometry( geometry, [ ...selected, ...createCapTriangles( geometry, selected ) ] ),
    remainingGeometry: remaining.length
      ? createGeometry( geometry, [ ...remaining, ...createCapTriangles( geometry, remaining ) ] )
      : null,
  };
}
