// Meshes are modelled in metres and placed in document space by dive.js.
const T = THREE,
  TAU = 2 * Math.PI
const clamp = x => Math.max(0, Math.min(1, x))
const mix = (a, b, x) => a + (b - a) * x
function smooth(a, b, x) {
  const u = clamp((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const V = (x, y, z) => new T.Vector3(x, y, z)
let seed = 8727
function rand() {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const table = Float32Array.from({ length: 65536 }, rand)
function noise(x, y) {
  const ix = Math.floor(x),
    iy = Math.floor(y)
  const at = (a, b) => table[(a & 255) + ((b & 255) << 8)]
  const u = smooth(0, 1, x - ix),
    v = smooth(0, 1, y - iy)
  return mix(mix(at(ix, iy), at(ix + 1, iy), u), mix(at(ix, iy + 1), at(ix + 1, iy + 1), u), v)
}
const common = `
 uniform float clock,splash;
 uniform vec2 hit;

 varying vec3 P,N,localPoint;
 float hash(vec2 p){
   vec3 p3=fract(vec3(p.xyx)*.1031);
   p3+=dot(p3,p3.yzx+33.33);
   return fract((p3.x+p3.y)*p3.z);
 }
 float noise(vec2 p){
   vec2 i=floor(p), f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
      mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
 }
 float fbm(vec2 p){
   mat2 m=mat2(1.6,-1.25,1.25,1.6);
   float f=0.,a=.53;
   for(int i=0;i<5;i++){ f+=a*noise(p);p=m*p+7.8;a*=.49; }
   return f;
 }
`
function surface(code, extra = "", side = T.DoubleSide) {
  return new T.ShaderMaterial({
    uniforms: {},
    side,
    vertexShader: `uniform float clock; varying vec3 P,N,localPoint;
 void main(){
   localPoint=position;P=(modelMatrix*vec4(position,1.)).xyz;
   N=mat3(modelMatrix)*normal;
   ${extra}
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
 }`,
    fragmentShader: common + "\n" + code,
  })
}
function put(parent, geo, mat) {
  const o = new T.Mesh(geo, mat)
  parent.add(o)
  return o
}
// The grid wraps in its first axis for the ice shelf and floes.
function grid(columns, rows, evaluate, wrap = false) {
  const xyz = [],
    ids = []
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < columns; i++) {
      xyz.push(...evaluate(i / (columns - (wrap ? 0 : 1)), j / rows, i, j))
      if (j < rows && (i < columns - 1 || wrap)) {
        const a = j * columns + i,
          b = j * columns + ((i + 1) % columns)
        ids.push(a, b, a + columns, b, b + columns, a + columns)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3))
  g.setIndex(ids)
  g.computeVertexNormals()
  return g
}
function shelf(parent) {
  const ice = new T.Group()
  parent.add(ice)
  const radius = a =>
    0.514 +
    0.017 * Math.sin(7 * a) +
    0.013 * Math.sin(11 * a + 1) +
    0.014 * Math.cos(16 * a) +
    0.009 * Math.sin(39 * a)
  // From the submerged inner wall, around the lip, out to the sea.
  const ground = grid(
    222,
    88,
    (u, v, i, j) => {
      const a = u * TAU
      const r = radius(a)
      const dr = j < 6 ? (-0.054 * (6 - j)) / 6 : 15.8 * ((j - 6) / 82) ** 2.6
      const x = (r + dr) * Math.cos(a),
        z = (r + dr) * Math.sin(a)
      const y =
        j < 6
          ? [-0.49, -0.29, -0.14, -0.079, -0.03, -0.009][j]
          : (noise(x * 3, z * 3) - 0.5) * 0.017 +
            (noise(x * 27, z * 27) - 0.5) * 0.004 +
            Math.exp(-dr * 18) * (0.012 + 0.02 * noise(x * 19, z * 19)) +
            0.086 * smooth(1, 6, dr) * noise(x, z)
      return [x, y, z]
    },
    true
  )
  const face = put(ice, ground, surface(iceShader))

  // Scattered crystals and fracture lines are part of the near geometry.
  const shardGeo = new T.DodecahedronGeometry(1, 0)
  const chips = new T.InstancedMesh(
    shardGeo,
    new T.MeshStandardMaterial({ flatShading: true, roughness: 0.38, color: 0xc3e6fa }),
    190
  )
  const tr = new T.Object3D()
  for (let i = 0; i < chips.count; i++) {
    const a = rand() * TAU,
      d = rand() ** 3 * 0.245,
      r = radius(a) + d
    const scale = (0.005 + 0.037 * rand() ** 3) * (0.96 - d * 2.5)
    tr.position.set(r * Math.cos(a), 0.007 + 0.009 * (1 - smooth(0, 0.13, d)), r * Math.sin(a))
    tr.rotation.set(rand(), a, rand())
    tr.scale.set(scale, scale * (0.24 + 0.28 * rand()), scale * (0.54 + rand()))
    tr.updateMatrix()
    chips.setMatrixAt(i, tr.matrix)
  }

  ice.add(chips)
  return face
}
function iceberg(parent, x, z, rx, rz, height) {
  const wall = grid(
    94,
    34,
    (u, v, i, j) => {
      const a = TAU * u
      const nx = Math.cos(a),
        nz = Math.sin(a)
      const q = noise(nx * 2.1 + x * 5, nz * 2.1 + z)
      const edge = noise(nx * 8.7 + x, nz * 9.2 + z)
      const fracture = Math.abs(noise(14 * nx + x, 13 * nz + 2 * v) - 0.5)
      const size = 0.78 + 0.27 * q + 0.07 * Math.cos(a * 5 + x) + 0.08 * edge + 0.114 * fracture
      const radius =
        size *
        (j < 13
          ? 1.01 - 0.052 * v - 0.06 * noise(9 * nx, v * 7)
          : 0.953 * (1 - Math.pow((j - 13) / 21, 1.28)))
      const h = j < 13 ? mix(-0.56, 1, j / 13) : 1
      const patch = noise(8 * radius * nx, 9 * radius * nz) - 0.5
      const ridge = (0.018 + q * 0.15 + edge * 0.07 + patch * 0.13) * smooth(0.4, 0.94, radius)
      const peak =
        z < -1
          ? (0.08 + 1.18 * noise(nx * radius * 1.8 + x, nz * radius * 1.8)) *
            (0.74 - 0.52 * nz) *
            (0.71 + 0.41 * (1 - radius))
          : 0
      const y = h + smooth(4, 13, j) * (ridge + peak + patch * 0.057)
      return [x + nx * radius * rx, y * height - 0.06, z + nz * radius * rz]
    },
    true
  )
  const indices = wall.index.array
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i]
    indices[i] = indices[i + 1]
    indices[i + 1] = a
  }
  wall.computeVertexNormals()
  return put(
    parent,
    wall,
    surface(`
   void main(){
    vec3 n=normalize(N);
    vec2 p=localPoint.xz+localPoint.y*vec2(.18,.54);
    float crack=noise(p*vec2(44.,29.));
    float tex=noise(p*76.);
    float lum=dot(n,normalize(vec3(-.7,.84,.42)))*.52+.51;
    vec3 ice=mix(vec3(.09,.38,.61),vec3(.53,.88,.96),lum+.29*(crack-.5));
    vec3 snow=mix(vec3(.70,.85,.97),vec3(1.),lum+.23*tex);
    float line=localPoint.y;
    ice=mix(ice,snow,smoothstep(.17,.72,n.y+.38*crack+.46*smoothstep(.052,.126,line)-.48));
    float water=smoothstep(-.064,-.025,line+.007*(crack-.5));
    vec3 color=mix(vec3(.24,.598,.759),ice*(.72+.28*smoothstep(-.064,.045,line)),water);
    color+=.24*exp(-abs(line+.024+.006*crack)*138.);
    gl_FragColor=vec4(color+.037*(tex-.5),1.);
   }`)
  )
}

// Paths represent the centre of the grooves pressed into the snow.
// The red channel carries depth. The other two distinguish the inscription,
// dive cue and footprints without drawing them on top of the scene.
function grooves(layout, dpr) {
  const { w, h, cx, cy, unit, phone, hand, prompt, px, py } = layout
  const map = document.createElement("canvas")
  map.width = Math.round(w * dpr)
  map.height = Math.round(h * dpr)
  const c = map.getContext("2d")
  c.scale(dpr, dpr)
  c.fillStyle = "#000"
  c.fillRect(0, 0, w, h)
  c.lineCap = c.lineJoin = "round"
  function carve(path, width, color) {
    const stroke = new Path2D(path)
    for (let i = 0; i <= 14; i++) {
      const k = i / 14
      c.lineWidth = width * (1.44 - 1.36 * k)
      c.strokeStyle = "rgb(" + Math.round(255 * Math.sin(k * 1.95)) + "," + color + ")"
      c.stroke(stroke)
    }
  }
  c.save()
  c.translate(hand.x, hand.y)
  c.rotate(-0.098)
  c.scale(hand.width / 626, hand.width / 626)
  c.translate(-313, -72)
  carve(
    `
  M42 22 Q36 56 16 113 M100 16 C94 42 77 89 77 108 M13 78 Q56 60 108 60
  M138 60 Q125 86 126 103 M146 29 l-1 2
  M165 100 Q160 114 145 131
  M216 35 Q238 24 285 24 M253 32 Q245 58 227 105 M201 110 Q226 101 257 100
  M317 20 Q313 34 301 47
  M308 65 L295 107 C302 85 333 45 336 69 L331 102 C346 72 375 42 370 70 S356 119 386 95
  M411 38 Q470 17 534 24 M475 29 Q457 64 449 106
  M502 64 C476 58 462 111 489 105 C512 101 520 57 500 66
  M536 63 L524 104 C535 78 564 48 562 69 S548 114 570 99
  M589 65 Q575 139 617 63 C607 107 582 177 555 143 Q545 126 612 103
 `,
    15,
    "30,0"
  )
  c.restore()
  // Hand-drawn glyphs keep their stroke width as their baselines fan
  // around the rim. Use each glyph's own tangent, including the arrow.
  const letters = [
    [38, "M36 12 L20 65 M9 26 C51 -14 94 16 52 51 Q32 68 9 66"],
    [80, "M79 34 Q72 53 74 63 M87 14 l-1 1"],
    [114, "M101 32 Q96 95 131 30"],
    [151, "M138 53 C172 43 157 17 141 40 C127 63 148 77 169 52"],
    [216, "M217 33 L208 62 M225 13 l-1 1"],
    [247, "M238 32 L230 62 Q269 8 256 53 Q253 64 264 59"],
    [279, "M288 7 L274 45 M270 63 l-1 1"],
    [333, "M309 52 Q343 55 351 20 M334 29 L352 17 L359 36"],
  ]
  const scale = prompt.width / 293
  const rx = 0.676 * unit,
    ry = unit * (phone ? 0.524 : 0.503)
  for (const [center, path] of letters) {
    const angle = ((center - 146 + (center >= 279 ? 6 : 0)) * scale) / rx - 0.17
    c.save()
    c.translate(cx + rx * Math.sin(angle), cy + ry * Math.cos(angle))
    c.rotate(Math.atan2(-ry * Math.sin(angle), rx * Math.cos(angle)))
    c.scale(scale, scale)
    c.translate(-center, -36)
    carve(path, center > 300 ? 7 : 10.4, "255,0")
    c.restore()
  }
  // Alternating webbed tracks leading to the bird.
  for (let i = 1; i <= 10; i++) {
    const side = i % 2 === 0 ? 1 : -1
    c.save()
    const sx = px + unit * (0.135 + 0.259 * Math.sin(0.36 * i) + 0.085 * side)
    const sy = py + unit * (0.116 * i + 0.006 * i * i - 0.054 * side)
    c.translate(sx, sy)
    c.rotate(2.77 + 0.12 * i + side * 0.2)
    c.scale(unit * 0.00114, unit * 0.00102)
    carve("M-33 40 L-9 1 Q-2 -10 7 0 L32 37 M1 1 L0 53 M-13 19 L13 18", 20, "0,255")
    c.restore()
  }
  const texture = new T.CanvasTexture(map)
  texture.generateMipmaps = false
  texture.minFilter = T.LinearFilter
  return texture
}

const iceShader = `
 uniform sampler2D writing;
 uniform vec2 size;
 uniform float pixel;
 void main(){
   vec3 n=normalize(N);
   vec2 uv=gl_FragCoord.xy/size;
   vec2 p=localPoint.xz;
   float h=localPoint.y;
   float dist=length(p);
   float g=fbm(p*2.5);
   float wind=fbm(mat2(1.,.36,-.36,1.)*p*vec2(2.4,16.)+g);
   float grain=hash(floor(gl_FragCoord.xy));
   float detail=fbm(p*95.);
   float cloud=fbm(p*vec2(4.,2.1)+wind*.42);
   float light=dot(n,normalize(vec3(-.69,.64,.29)));
   float edge=smoothstep(.32,.81,length((uv-.5)*vec2(.92,1.15)));
   float f=.37*light+.5*g+.37*wind+.33*cloud-.47-edge*.36;
   vec3 col=mix(vec3(.70,.828,.944),vec3(1.03,1.03,1.025),f+.36);
   col+=(detail-.5)*.118+.035*(grain-.5);
   col+=.107*pow(grain,32.)*smoothstep(.36,.66,detail);
   float rim=1.-smoothstep(.53,.75,dist);
   vec3 wall=mix(vec3(.089,.41,.647),vec3(.79,.934,.985),.54+light*.65+.41*(wind-.5));
   wall+=.055*sin(h*120.+cloud*9.);
   float bare=max(1.-smoothstep(-.06,.016,h),rim*(.72-.45*cloud));
   col=mix(col,wall,bare)*(.48+.52*smoothstep(-.095,.026,h));
   // Disturb the edges and light both flanks of each groove.
   vec2 texel=pixel/size;
   vec2 q=uv+texel*vec2(detail-.52,wind-.5)*2.3+texel*(grain-.5)*.74;
   vec3 mark=texture2D(writing,q).rgb;
   vec2 off=texel*vec2(-1.55,2.44);
   float a=texture2D(writing,q+off).r;
   float b=texture2D(writing,q-off).r;
   float press=mark.r;
   float foot=mark.b;
   float shade=smoothstep(.09,.85,press);
   float cue=smoothstep(.2,.84,mark.g);
   vec3 core=mix(vec3(.205,.404,.55),vec3(.441,.624,.765),cue);
   core=mix(core,vec3(.59,.739,.858),foot);
   core+=(grain-.5)*.089+(detail-.5)*.24;
   col=mix(col,core,shade*(.927-.52*foot-.265*cue));
   col+=vec3(.27,.23,.178)*(a-b)*(1.-.49*foot-.25*cue);
   col+=max(0.,a+b-2.*press)*.113;
   gl_FragColor=vec4(col,1.);
 }`

function water(parent, open, uniforms) {
  const geo = open ? new T.PlaneGeometry(2, 1, 96, 1) : new T.CircleGeometry(0.5, 116)
  geo.rotateX(-Math.PI / 2)
  if (!open) {
    const pos = geo.attributes.position
    for (let i = 1; i < pos.count; i++) {
      const a = Math.atan2(pos.getZ(i), pos.getX(i))
      const r =
        0.511 +
        0.017 * Math.sin(7 * a) +
        0.013 * Math.sin(11 * a + 1) +
        0.014 * Math.cos(16 * a) +
        0.009 * Math.sin(39 * a)
      pos.setXYZ(i, r * Math.cos(a), 0, r * Math.sin(a))
    }
  }
  const mat = surface(
    `
   uniform bool basin;
   uniform vec3 shoreShadow;
   uniform float shoreEnd, density;
   void main(){
     vec2 p=localPoint.xz;
     float t=clock*.61;
     float d=length(p);
     float r=length(p-hit);
     float k=clamp(splash,.0,2.);
     float ripple=smoothstep(0.,.045,k)*sin(86.*(r-.55*k))*exp(-abs(r-.55*k)*13.)*(1.-smoothstep(.01,1.36,k));
     vec2 q=p*(basin?vec2(21.,56.):vec2(15.,43.));
     float a=noise(q+vec2(t,-t));
     float b=noise(q*2.05-t+a);
     float crest=smoothstep(.746,.97,b*.43+a*.69);
     vec3 deep=vec3(.018,.166,.262);
     vec3 blue=vec3(.044,.55,.692);
     vec3 col=mix(deep,blue,smoothstep(.14,.58,d+.087*a));
     col*=1.-.38*smoothstep(.422,.528,d);
     col+=vec3(.38,.62,.79)*(.094*a+.077*b+.211*crest);
     if(basin){
       if(localPoint.z>shoreEnd+.032) discard;
       float near=clamp(localPoint.z+.5,0.,1.);
       col=mix(vec3(.59,.856,.915),vec3(.125,.56,.727),sqrt(near));
       col+=vec3(.22,.27,.31)*(.42*(a-.5)+.40*(b-.5)+crest*.32);
       col+=.23*(1.-smoothstep(.0,.048,near));
       float mirror=abs((p.x-shoreShadow.x)/shoreShadow.y+(a-.5)*.22);
       float under=(near-.19)/shoreShadow.z;
       float shadow=exp(-mirror*mirror*1.55-under*under*2.3);
       col=mix(col,vec3(.034,.339,.519),shadow*.71);
       col+=.19*smoothstep(.77,.92,b)*(1.-shadow);
     }
     col+=vec3(.64,.94,1.)*max(0.,ripple)*(.12+.38*b);
     gl_FragColor=vec4(col,density);
   }`,
    open ? "P.y+=3.3*sin(localPoint.x*11.+clock*.74)+1.3*sin(localPoint.x*26.-clock*.95);" : ""
  )
  mat.uniforms = {
    ...uniforms,
    basin: { value: open },
    shoreShadow: { value: V() },
    shoreEnd: { value: 0.5 },
    density: { value: 1 },
  }
  const mesh = put(parent, geo, mat)
  mesh.frustumCulled = false
  return mesh
}
