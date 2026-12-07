function isFiniteVector( value, length ) {
  return Array.isArray( value )
    && value.length === length
    && value.every( component => Number.isFinite( component ) );
}

export function serializeAssetScene( scene, camera, controls ) {
  scene.updateMatrixWorld( true );
  const sceneData = scene.toJSON();
  sceneData.object.userData = {
    ...sceneData.object.userData,
    potluckView: {
      position: camera.position.toArray(),
      quaternion: camera.quaternion.toArray(),
      up: camera.up.toArray(),
      target: controls.target.toArray(),
      fov: camera.fov,
      zoom: camera.zoom,
      near: camera.near,
      far: camera.far,
    },
  };
  return sceneData;
}

export function restoreAssetView( scene, camera, controls ) {
  const view = scene.userData?.potluckView;
  if (
    !view
    || !isFiniteVector( view.position, 3 )
    || !isFiniteVector( view.quaternion, 4 )
    || !isFiniteVector( view.up, 3 )
    || !isFiniteVector( view.target, 3 )
    || !Number.isFinite( view.fov )
    || !Number.isFinite( view.zoom )
    || !Number.isFinite( view.near )
    || !Number.isFinite( view.far )
    || view.fov <= 0
    || view.fov >= 180
    || view.zoom <= 0
    || view.near <= 0
    || view.far <= view.near
  ) {
    return false;
  }

  camera.position.fromArray( view.position );
  camera.quaternion.fromArray( view.quaternion );
  camera.up.fromArray( view.up );
  camera.fov = view.fov;
  camera.zoom = view.zoom;
  camera.near = view.near;
  camera.far = view.far;
  controls.target.fromArray( view.target );
  camera.updateProjectionMatrix();
  controls.update();
  return true;
}
