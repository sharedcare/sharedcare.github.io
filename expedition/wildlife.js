// The bind pose uses the axes in the Blender file. Convert Z-up once at
// the skeleton root. Poses use the character's axes: X forward, Y left.
function makeGentoo() {
  const { bones, lids, count, data } = gentoo
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
  const coords = new Int16Array(bytes.buffer, 0, 5 * count)
  const geo = new T.BufferGeometry()
  const p = new Float32Array(count * 3),
    j = new Uint16Array(count * 4),
    w = new Float32Array(count * 4),
    color = new Float32Array(count * 3),
    m = new Float32Array(count * 2)
  const palette = [
    0x17212c,
    0x19212b,
    0xf3f6f3,
    0xec6131,
    0xe86336,
    0x3a2830,
    0xff771d,
    0xfd5614,
    0x281f21,
    0x200914,
    0x542d20,
    0x060509,
    0x1e1620,
    0xf3ede4,
    0xffffff,
  ].map(c => new T.Color(c).convertSRGBToLinear())
  for (let n = 0; n < count; n++) {
    for (let k = 0; k < 3; k++) p[3 * n + k] = coords[n * 5 + k] / 36000
    const a = bytes[n * 10 + 6],
      kind = bytes[n * 10 + 8]
    j[n * 4] = a >> 4
    j[n * 4 + 1] = a & 15
    w[n * 4] = bytes[n * 10 + 7] / 255
    w[n * 4 + 1] = 1 - w[n * 4]
    palette[kind].toArray(color, n * 3)
    m[n * 2] = kind
    m[n * 2 + 1] = (bytes[n * 10 + 9] - 128) / 60
  }
  function attribute(name, array, len) {
    geo.setAttribute(name, new T.BufferAttribute(array, len))
  }
  attribute("position", p, 3)
  attribute("skinIndex", j, 4)
  attribute("skinWeight", w, 4)
  attribute("color", color, 3)
  attribute("plumage", m, 2)
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer, 10 * count), 1))
  geo.computeVertexNormals()
  const target = p.slice()
  for (const [i, x, y, z] of lids) target.set([x, y, z], i * 3)
  geo.morphAttributes.position = [new T.BufferAttribute(target, 3)]
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    skinning: true,
    morphTargets: true,
    side: T.DoubleSide,
  })
  const wet = { value: 0 }
  mat.onBeforeCompile = shader => {
    shader.uniforms.wet = wet
    shader.vertexShader =
      "attribute vec2 plumage; varying vec2 part; varying vec3 rest;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
   rest=position; part=plumage;`
      )
    shader.fragmentShader =
      "uniform float wet; varying vec2 part; varying vec3 rest;\n" +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
   vec3 f=fract(floor(rest*vec3(950.,960.,360.))*.1031);
   f+=dot(f,f.yzx+33.33);
   float feather=fract((f.x+f.y)*f.z)-.5;
   float ivory=part.x<.5?smoothstep(-.10,.10,part.y+feather*.31):0.;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.866,.906,.928),ivory);
   diffuseColor.rgb*=1.+feather*(part.x<2.?mix(.52,.13,ivory):.08);
   // Occlusion where flippers fold over the mantle and near the feet.
   float pit=length((rest-vec3(-.01,sign(rest.y)*.15,.39))*vec3(13.,34.,6.));
   diffuseColor.rgb*=mix(.65,1.,smoothstep(.0,.12,rest.z))*mix(.5,1.,smoothstep(.22,1.2,pit));`
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
   if(part.x>9.5&&part.x<11.5) roughnessFactor=.17;
   if(part.x>5.5&&part.x<9.) roughnessFactor=.4;`
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
   if(part.x>13.5) totalEmissiveRadiance=vec3(.86);`
        )
        .replace(
          "#include <encodings_fragment>",
          `#include <encodings_fragment>
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.152,.544,.689)+.55*gl_FragColor.rgb,wet*.81);`
        )
  }
  const mesh = new T.SkinnedMesh(geo, mat)
  mesh.frustumCulled = false
  mesh.castShadow = true
  const joints = {}
  for (const [name, [v, parent]] of Object.entries(bones)) {
    const b = (joints[name] = new T.Bone())
    b.position.fromArray(v)
    if (parent) b.position.sub(new T.Vector3().fromArray(bones[parent][0]))
    ;(joints[parent] || mesh).add(b)
  }
  mesh.bind(new T.Skeleton(Object.values(joints)))
  const pivot = new T.Group(),
    root = new T.Group()
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = -0.38
  pivot.add(mesh)
  root.add(pivot)
  // A small range of motion at several joints preserves the neck silhouette.
  function pose(
    t,
    {
      lean = 0,
      look = 0,
      turn = 0,
      tilt = 0,
      spread = 0,
      swim = 0,
      kick = 0,
      squat = 0,
      beak = 0,
      blink = 0,
    }
  ) {
    const B = joints,
      breath = Math.sin(t * 2.6)
    const angle = (b, x, y, z) => b.rotation.set(x, y, z, "ZYX")
    B.Pelvis.position.set(-0.065 * lean, 0, 0.174 - squat)
    angle(B.Pelvis, 0, 0.36 * lean, 0)
    angle(B.Spine, 0.03 * tilt, 0.38 * lean + 0.012 * breath, 0)
    angle(B.Neck, 0.3 * tilt, 0.26 * lean + (0.34 - 0.16 * swim) * look, 0.32 * turn)
    angle(B.Head, 0.7 * tilt, (0.66 + 0.16 * swim) * look, 0.68 * turn)
    B.Jaw.rotation.y = beak
    angle(B.Tail, 0, 0.075 * breath + 0.4 * lean - 0.78 * swim, 0)
    for (const sign of [-1, 1]) {
      const side = sign > 0 ? ".L" : ".R"
      const stroke = 1.1 + 0.56 * Math.sin(kick)
      const arm = mix(0.045 + 0.015 * breath + spread, stroke, swim)
      angle(
        B["Wing" + side],
        sign * arm,
        0.12 * swim,
        sign * (0.12 * spread - swim * 0.24 * Math.cos(kick))
      )
      angle(
        B["Tip" + side],
        sign * (0.06 * spread + 0.17 * swim * Math.sin(kick - 0.85)),
        0.07 * swim,
        sign * 0.12 * swim
      )
      B["Leg" + side].rotation.y = swim * (-0.045 + 0.17 * sign * Math.sin(kick))
      B["Foot" + side].rotation.y = swim * (1.53 + 0.1 * sign * Math.cos(kick))
    }
    mesh.morphTargetInfluences[0] = blink
  }
  return { root, pivot, pose, wet }
}

// A fusiform body tapers into a flexible caudal peduncle. The material
// changes from dark dorsal scales to a pale, iridescent belly.
function makeFish() {
  const group = new T.Group(),
    v = [],
    c = [],
    idx = []
  const ns = 28,
    nt = 20
  const back = new T.Color(0x144658).convertSRGBToLinear()
  const belly = new T.Color(0xf5f9ff).convertSRGBToLinear()
  const stripe = new T.Color(0x65abb2).convertSRGBToLinear()
  for (let i = 0; i <= ns; i++) {
    const u = i / ns
    const r = 0.15 * Math.sin(Math.PI * u) ** 0.57 * (0.52 + u) + 0.04 * (1 - u)
    for (let k = 0; k < nt; k++) {
      const a = (k / nt) * 2 * Math.PI,
        s = Math.sin(a)
      v.push(u - 0.42, r * s, r * 0.62 * Math.cos(a))
      const col = s < 0 ? stripe.clone().lerp(belly, -s) : stripe.clone().lerp(back, Math.sqrt(s))
      col.multiplyScalar(0.85 + 0.24 * Math.random()).toArray(c, c.length)
      const b = i * nt + k,
        d = i * nt + ((k + 1) % nt)
      if (i < ns) idx.push(b, b + nt, d, d, b + nt, d + nt)
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3))
  g.setAttribute("color", new T.Float32BufferAttribute(c, 3))
  g.computeVertexNormals()
  const body = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.27, side: T.DoubleSide })
  )
  group.add(body)
  const finMat = new T.MeshStandardMaterial({ color: 0x667d7e, side: T.DoubleSide })
  function fin(points) {
    const geo = new T.BufferGeometry().setFromPoints(points.map(pt => new T.Vector3(...pt)))
    geo.computeVertexNormals()
    const piece = new T.Mesh(geo, finMat)
    group.add(piece)
    return piece
  }
  const tail = fin([
    [0, 0.056, 0],
    [-0.22, 0.18, 0],
    [-0.15, 0, 0],
    [0, 0.056, 0],
    [-0.15, 0, 0],
    [0, -0.056, 0],
    [0, -0.056, 0],
    [-0.15, 0, 0],
    [-0.22, -0.18, 0],
  ])
  tail.position.x = -0.41
  fin([
    [0.17, 0.148, 0],
    [-0.125, 0.264, 0],
    [-0.09, 0.098, 0],
  ])
  for (const side of [-1, 1]) {
    for (const [rad, col, z] of [
      [0.041, 0xffbf5a, 0.073],
      [0.03, 0x020909, 0.086],
    ]) {
      const eye = new T.Mesh(new T.SphereGeometry(rad, 12, 9), new T.MeshStandardMaterial({ color: col }))
      eye.position.set(0.416, 0.036, z * side)
      group.add(eye)
    }
    fin([
      [0.29, -0.01, 0.09 * side],
      [0.08, -0.13, 0.123 * side],
      [0.21, -0.028, 0.105 * side],
    ])
  }
  return {
    group,
    bend(t) {
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const x = v[i * 3]
        p.setZ(i, v[i * 3 + 2] + 0.14 * (0.42 - x) ** 2 * Math.sin(t * 21 + x * 6))
      }
      p.needsUpdate = true
      tail.position.z = 0.1 * Math.sin(t * 21 - 2.46)
      tail.rotation.y = 0.61 * Math.cos(t * 21 - 2)
    },
  }
}
