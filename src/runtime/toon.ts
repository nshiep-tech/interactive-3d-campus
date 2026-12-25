/** Tô bóng kiểu anime cho nhân vật có module.shading = 'toon': hai mảng sáng tối, giữ đúng màu gốc, viền mảnh. */
import * as THREE from 'three';

const LIGHT = 'vec3(0.35, 0.75, 0.56)';

function material(map: THREE.Texture, shade: string, outline: number): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ map, alphaTest: 0.4, side: outline ? THREE.BackSide : THREE.DoubleSide, toneMapped: false, fog: true });
  m.customProgramCacheKey = () => `toon-${shade}-${outline}`;
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vToonN;\n' + s.vertexShader.replace('#include <project_vertex>', `${outline ? `transformed += normalize(objectNormal) * ${outline.toFixed(4)};` : ''}
      vToonN = mat3(modelMatrix) * objectNormal;
      #include <project_vertex>`);
    s.fragmentShader = 'varying vec3 vToonN;\n' + s.fragmentShader.replace('#include <opaque_fragment>', outline
      ? 'outgoingLight = diffuseColor.rgb * vec3(0.10, 0.07, 0.12);\n#include <opaque_fragment>'
      : `float toonK = smoothstep(-0.12, 0.06, dot(normalize(vToonN) * (gl_FrontFacing ? 1.0 : -1.0), normalize(${LIGHT})));
      outgoingLight = diffuseColor.rgb * mix(${shade}, vec3(1.0), toonK);
      #include <opaque_fragment>`);
  };
  return m;
}

/** Thay vật liệu của một bản sao nhân vật. Viền chỉ thêm cho thân ở LOD0 và vật cầm tay. Trả về hàm giải phóng. */
export function applyToon(body: THREE.Object3D): () => void {
  const meshes: THREE.SkinnedMesh[] = [], made: THREE.Material[] = [];
  body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) meshes.push(o); });
  for (const o of meshes) {
    const map = (o.material as THREE.MeshStandardMaterial).map!, face = o.name.startsWith('LOD0_face');
    const m = material(map, face ? 'vec3(0.97, 0.89, 0.90)' : 'vec3(0.74, 0.70, 0.82)', 0);
    o.material = m; made.push(m);
    if (o.name.startsWith('LOD0_body') || o.name.startsWith('PROP_')) {
      const lm = material(map, '', 0.0022), line = new THREE.SkinnedMesh(o.geometry, lm);
      line.name = `${o.name}_line`; line.bind(o.skeleton, o.bindMatrix); line.frustumCulled = false;
      line.morphTargetInfluences = o.morphTargetInfluences; line.morphTargetDictionary = o.morphTargetDictionary;
      (o.name.startsWith('PROP_') ? o : o.parent!).add(line); made.push(lm);
    }
  }
  return () => made.forEach((m) => m.dispose());
}
