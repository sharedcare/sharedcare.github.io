// One orthographic projection throughout. Coordinates are document pixels,
// with Y inverted into Three's upward axis. No camera rotation or dolly.
function composition(w, h) {
  const phone = w / h < 1.02
  const unit = Math.min(w * (phone ? 0.49 : 0.266), h * (phone ? 0.288 : 0.454))
  const cx = phone ? w * 0.391 : w * 0.657,
    cy = h * (phone ? 0.636 : 0.635)
  const px = cx + 0.672 * unit,
    py = cy - 0.284 * unit
  const hand = {
    x: w * (phone ? 0.49 : 0.271),
    y: h * (phone ? 0.211 : 0.392),
    width: Math.min(w * (phone ? 0.828 : 0.404), h * 0.612),
  }
  // The lettering follows an ellipse just outside the lip of the hole.
  const prompt = {
    x: cx - 0.085 * unit,
    y: cy + unit * (phone ? 0.506 : 0.478),
    width: unit * (phone ? 0.83 : 0.716),
  }
  const shore = h * (phone ? 0.882 : 0.848)
  const floe = Math.min(w * (phone ? 0.385 : 0.203), h * (phone ? 0.233 : 0.327))
  const landing = w * (phone ? 0.706 : 0.808)
  return { w, h, phone, unit, cx, cy, px, py, hand, prompt, shore, floe, landing }
}

// Durations in seconds shared by the page, rig and surface effects.
const swimTime = {
  crossing: 1.58,
  down: { launch: 0.57, landing: 1.5, panStart: 0.27, panEnd: 1.94 },
  up: { launch: 0.99, landing: 0.65, panStart: 0.88, panEnd: 2.79 },
}

function createExpedition(canvas, snow, count) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.outputEncoding = T.sRGBEncoding
  renderer.physicallyCorrectLights = true
  const camera = new T.OrthographicCamera(0, 1, 0, -1, 1, 12000)
  camera.position.z = 6000
  const lights = parent => {
    const key = new T.DirectionalLight(0xfff4e0, 2.83)
    key.position.set(-3, 4, 1.42)
    const fill = new T.DirectionalLight(0xe0f5ff, 1.22)
    fill.position.set(-1, 1, 4.5)
    parent.add(key, fill, new T.HemisphereLight(0xeaf8ff, 0xb0cce8, 1.96))
  }
  const land = new T.Scene(),
    scene = new T.Scene()
  lights(land)
  lights(scene)
  const shelfGroup = new T.Group(),
    pond = new T.Group(),
    rest = new T.Group(),
    animal = new T.Group()
  land.add(shelfGroup)
  const field = shelf(shelfGroup)
  const inner = put(
    shelfGroup,
    new T.CircleGeometry(0.57, 78),
    new T.MeshBasicMaterial({ color: 0x072c46 })
  )
  inner.rotation.x = -Math.PI / 2
  inner.position.y = -0.08
  const tilt = 0.68
  shelfGroup.rotation.x = pond.rotation.x = tilt
  scene.add(pond, rest, animal)
  const { root, pivot, pose, wet } = makeGentoo()
  animal.add(root)
  const fish = makeFish()
  pond.add(fish.group)
  const clock = { value: 0 }
  const ring = () => ({ clock, hit: { value: new T.Vector2() }, splash: { value: 4 } })
  const fishRipple = ring(),
    waves = ring()
  const pool = water(pond, false, fishRipple)
  pool.position.set(0, -0.024, -0.012)
  pool.scale.set(0.966, 1, 0.915)
  const iceMask = makeIceMask(scene, pond, pool)
  const surfaceLine = water(scene, true, waves)
  surfaceLine.rotation.x = Math.PI / 2
  rest.rotation.x = 0.284
  iceberg(rest, 0, 0, 0.705, 0.39, 0.202)
  // Project sections share geometry and materials, including the next
  // strip of water when two adjacent projects are in view.
  const shores = Array.from({ length: count }, (_, i) => {
    if (!i) return { ice: rest, sea: surfaceLine }
    const ice = rest.clone(),
      sea = surfaceLine.clone()
    scene.add(ice, sea)
    return { ice, sea }
  })
  // The sea is normally drawn once. During a dive a translucent copy
  // lies between the submerged bird and the viewer, behind the floe.
  const film = surfaceLine.clone()
  film.material = surfaceLine.material.clone()
  film.material.uniforms = { ...surfaceLine.material.uniforms, density: { value: 0.51 } }
  film.material.transparent = true
  film.material.depthWrite = false
  scene.add(film)
  const shadow = makeShadow(scene)
  const spray = makeDroplets(scene)
  let view
  function frame(w, h) {
    Object.assign(camera, { left: 0, right: w, top: 0, bottom: -h })
    camera.updateProjectionMatrix()
  }
  function resize(layout) {
    view = layout
    const { w, h, unit, cx, cy, floe, landing, shore } = view
    const dpr = Math.min(devicePixelRatio, 1.75, Math.sqrt(3100000 / (w * h)))
    const depthMap = grooves(view, dpr)
    const width = depthMap.image.width,
      height = depthMap.image.height
    Object.assign(field.material.uniforms, {
      writing: { value: depthMap },
      size: { value: new T.Vector2(width, height) },
      pixel: { value: dpr },
    })
    shelfGroup.position.set(cx, -cy, 0)
    shelfGroup.scale.setScalar(unit)
    // Rasterise the stationary ice mesh only when the viewport changes.
    frame(w, h)
    renderer.setSize(width, height, false)
    renderer.render(land, camera)
    snow.width = width
    snow.height = height
    snow.getContext("2d").drawImage(canvas, 0, 0)
    depthMap.dispose()
    field.material.uniforms.writing.value = null
    const scale = Math.min(1.6, devicePixelRatio, Math.sqrt(1300000 / (w * h)))
    renderer.setSize(Math.round(w * scale), Math.round(h * scale), false)
    canvas.style.width = w + "px"
    canvas.style.height = h + "px"
    surfaceLine.material.uniforms.shoreShadow.value.set(
      (landing / w - 0.5) / 0.51,
      (floe * 0.72) / (w * 0.51),
      (floe * 0.41) / (h * 0.235)
    )
    pond.scale.setScalar(unit)
    iceMask.resize(view)
    for (const { ice, sea } of shores) {
      ice.scale.setScalar(floe)
      sea.scale.set(w * 0.51, 1, h * 0.235)
    }
    film.scale.copy(surfaceLine.scale)
    surfaceLine.material.uniforms.shoreEnd.value = (h - shore) / (0.235 * h) - 0.5
  }
  let salute = -25,
    rocked = -25,
    tapped = -25
  const bell = (x, k) => Math.exp(-((x / k) ** 2))
  function draw(t, current, progress, ascent = 0) {
    const { w, h, unit, cx, cy, floe, landing, shore } = view
    const first = progress <= 1
    const step = Math.max(0, Math.ceil(progress) - 1)
    const p = progress - step
    const offset = (current - step) * h
    const onIce = p === 0 || p === 1
    const bob =
      0.008 * Math.sin(t * 1.34) + 0.022 * Math.sin((t - rocked) * 10) * Math.exp(-2 * (t - rocked))
    const route = pathAnchors(view, first, bob)
    const fishTime = (t + 0.215) % 3.84
    const fishU = clamp(fishTime / 1.09 + smooth(0.005, 0.106, p))
    const jump = Math.sin(Math.PI * fishU)
    const idle = 1 - smooth(0, 0.055, p) + smooth(0.955, 1, p)

    const age = t - salute
    const wave = bell(age - 0.55, 0.45) * idle
    const curious = bell((t % 12) - 4.83, 0.94) * idle,
      shake = bell((t % 15) - 8.2, 0.38) * idle
    const preen = bell((t % 19) - 12.3, 0.73) * idle
    const greet = Math.max(curious, wave)
    const turn =
      0.071 * Math.sin(t * 1.58) * idle + 0.97 * greet - 1.01 * preen + shake * 0.38 * Math.sin(t * 17)
    const tiltHead = 0.32 * curious - 0.26 * wave + shake * 0.33 * Math.sin(t * 17)
    const blink = clamp(
      bell((t % 3.71) - 2.57, 0.079) + bell((t % 6.72) - 1.25, 0.084) + preen + 0.78 * shake
    )
    const movement = travelPose(t, p, ascent, route)
    const { x, scale, heading, pitch, roll, elevation, swim, squat } = movement
    const y = movement.y - offset
    const lean = movement.lean + idle * 0.022 * Math.sin(2.45 * t) + 0.13 * preen - 0.19 * greet
    const look =
      movement.look -
      (first && p < 0.2 ? 0.41 * jump * idle : 0) +
      0.51 * preen -
      0.53 * greet +
      0.17 * shake
    const spread = movement.spread + wave * (0.74 + 0.36 * Math.sin(age * 17)) + 0.18 * preen + 0.09 * shake
    wet.value = movement.wet
    iceMask.place(current * h, first && p > 0.065 && p < 0.6 && current < 1.035)
    clock.value = t
    pond.position.set(cx, -cy + current * h, 0)
    pond.visible = cy + 0.47 * unit > current * h
    fish.group.visible = fishU < 1
    if (pond.visible) {
      fish.group.position.set(mix(-0.224, 0.216, fishU), -0.176 + 2.56 * fishU * (1 - fishU), 0.013)
      fish.group.rotation.z = Math.atan2(1.76 * (1 - 2 * fishU), 0.68)
      fish.group.scale.setScalar(0.252)
      fish.bend(t)
      fishRipple.hit.value.set(p > 0.08 ? 0 : fishTime > 0.95 ? 0.194 : -0.188, 0)
      fishRipple.splash.value =
        p > 0.08 ? (ascent > 0.5 ? 0.176 - p : p - 0.138) * 3.7 : fishTime - (fishTime > 0.95 ? 1 : 0.04)
    }
    const waterY = shore + h - offset
    shores.forEach(({ ice, sea }, index) => {
      const line = shore + (index + 1 - current) * h
      sea.visible = ice.visible = line - floe * 0.36 < h && line + h * 0.24 > 0
      sea.position.set(w * 0.5, -line - h * 0.1175, -2400)
      ice.position.set(landing, -line + bob * floe, 0)
    })
    const poolPhase = clamp((p - 0.8) / 0.2)
    const up = ascent > 0.5
    const diveTime = up ? 1 - poolPhase : poolPhase
    const splashPoint = up ? route.launch : route.entry - 0.08 * floe
    const exitPoint = up ? route.rise : route.exit
    const breach = up ? 0.726 : 0.602
    const brokeSurface = diveTime > breach
    const impact = brokeSurface ? exitPoint : splashPoint
    const since =
      (diveTime - (brokeSurface ? breach : up ? 0.36 : 0.023)) *
      (up ? swimTime.up.launch : swimTime.down.landing)
    const inSea = p >= 0.765 && p < 0.97
    film.visible = inSea && waterY < h + 6
    film.position.set(w * 0.5, -waterY - h * 0.1175, -740)
    if (t - tapped < 1.55) waves.splash.value = t - tapped
    else {
      waves.hit.value.set((impact - w * 0.5) / (w * 0.51), -0.44)
      waves.splash.value = inSea ? since : 4
    }
    shadow(x, movement.floor - offset, scale, movement.shadow)
    const submerged = inSea && (up ? diveTime > 0.32 : diveTime < 0.735)
    animal.position.set(x, -y, submerged ? -1540 : 600)
    animal.scale.setScalar(scale)
    animal.rotation.x = elevation
    root.rotation.y = heading
    pivot.rotation.set(roll, 0, -pitch, "ZXY")
    pose(t, {
      lean,
      look,
      turn,
      tilt: tiltHead,
      spread,
      swim,
      kick: t * 13,
      squat,
      beak: 0.22 * wave + 0.1 * jump * (p < 0.2 ? 1 : 0) * idle,
      blink,
    })
    spray(t, p, up, movement, y, waterY, impact, since, fishTime, cx, cy - offset, unit, first)
    renderer.render(scene, camera)
    return { x, y, scale, onIce }
  }
  return {
    resize,
    draw,
    greet(t) {
      salute = t
    },
    poke(t, x, y) {
      if (Math.abs(x - view.landing) < 0.69 * view.floe && Math.abs(y - view.shore) < view.floe * 0.31) {
        rocked = salute = t
      } else if (y > view.shore) {
        tapped = t
        waves.hit.value.set((x / view.w - 0.5) / 0.51, (y - view.shore) / (0.235 * view.h) - 0.5)
      }
    },
  }
}

function makeShadow(parent) {
  const strength = { value: 1 }
  const mesh = put(
    parent,
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: { strength },
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 q;void main(){q=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec2 q;uniform float strength;
   void main(){
      vec2 p=q+vec2(.214,-.151);
      float a=exp(-dot(p*vec2(6.,11.),p*vec2(6.,11.)));
      p-=vec2(.204,-.125);
      p.y+=p.x*.63;
      float b=exp(-dot(p*vec2(4.2,8.),p*vec2(4.2,8.)));
      gl_FragColor=vec4(.073,.203,.36,(.42*a+.35*b)*strength*(1.-smoothstep(.40,.5,max(abs(q.x),abs(q.y)))));
   }`,
    })
  )
  return (x, y, size, a) => {
    strength.value = a
    mesh.visible = a > 0
    mesh.scale.set(size, size, 1)
    mesh.position.set(x + 0.154 * size, -y - 0.149 * size, 101)
  }
}
function makeDroplets(parent) {
  const g = new T.BufferGeometry(),
    arr = new Float32Array(54 * 3)
  const bubbles = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "attribute float diameter;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=diameter;}",
      fragmentShader: `void main(){vec2 q=gl_PointCoord-.5;float d=length(q);if(d>.48)discard;
     gl_FragColor=vec4(.84,.977,1.,.36+.43*smoothstep(.31,.47,d)+.48*exp(-length(q+vec2(.15,.19))*14.));}`,
    })
  )
  const set = Array.from({ length: 54 }, () => [rand() * TAU, rand(), rand()])
  g.setAttribute(
    "diameter",
    new T.Float32BufferAttribute(
      set.map(s => 3 + 9 * s[2]),
      1
    )
  )
  g.setAttribute("position", new T.BufferAttribute(arr, 3))
  bubbles.frustumCulled = false
  parent.add(bubbles)
  return (t, p, up, movement, y, sea, entry, since, fishTime, cx, cy, unit, first) => {
    const { x, scale: size, trail, pitch, heading } = movement
    const fish = first && p < 0.08
    const dt = fish
      ? fishTime - (fishTime > 0.94 ? 0.98 : 0.035)
      : p < 0.2
      ? (up ? 0.176 - p : p - 0.138) * 3.7
      : since
    const burst = (p < 0.2 || (p >= 0.8 && p < 0.97)) && dt > 0 && dt < 0.43
    bubbles.visible = trail > 0 || burst
    if (!bubbles.visible) return
    // Emit towards the tail even when banking horizontally. Bubbles
    // that reach the surface pop instead of collecting in a straight line.
    const tailX = -Math.sin(pitch) * Math.cos(heading)
    const tailY = Math.cos(pitch)
    set.forEach(([a, b, c], i) => {
      let xx, yy
      if (trail > 0 && (!burst || i < 27)) {
        const v = (b + t * 0.91) % 1
        const distance = (0.25 + 0.58 * v) * trail
        xx = x + size * (distance * tailX + (0.096 + 0.18 * v) * Math.cos(a))
        yy = y + size * (distance * tailY + 0.125 * Math.sin(a) - 0.15 * v)
        if (p >= 0.8 && yy < sea && (!up || y > sea - 0.14 * size)) yy = -100
      } else {
        const r = unit * (fish ? 0.37 : 0.68)
        xx =
          (p < 0.2 ? cx : entry) +
          (fish ? (fishTime > 0.94 ? 0.19 : -0.19) * unit : 0) +
          r * (0.1 + dt * b * 1.18) * Math.cos(a)
        yy = (p < 0.2 ? cy : sea) + r * (0.06 * Math.sin(a) + 5 * dt * dt - dt * (1.1 + 1.24 * c))
        if (yy > (p < 0.2 ? cy : sea) + 0.08 * r) yy = -100
      }
      arr.set([xx, -yy, 1000], 3 * i)
    })
    g.attributes.position.needsUpdate = true
  }
}

// The static snow lives in a different canvas. Rebuild only its depth
// silhouette, from the actual front rim of the tilted water mesh.
function makeIceMask(scene, pond, pool) {
  const mesh = put(
    scene,
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({
      colorWrite: false,
      side: T.DoubleSide,
    })
  )
  mesh.renderOrder = -10
  mesh.frustumCulled = false
  return {
    resize({ cx, cy, w, h, unit }) {
      const vertices = []
      function strip(ax, ay, bx, by, bottom) {
        vertices.push(ax, ay, 0, bx, by, 0, ax, bottom, 0, bx, by, 0, bx, bottom, 0, ax, bottom, 0)
      }
      const edge = pool.geometry.attributes.position
      pool.updateMatrix()
      let x = 0,
        y = -cy
      for (let i = edge.count / 2; i < edge.count; i++) {
        const pt = V()
          .fromBufferAttribute(edge, i)
          .applyMatrix4(pool.matrix)
          .multiplyScalar(unit)
          .applyEuler(pond.rotation)
        strip(x, y, cx + pt.x, -cy + pt.y, -h)
        x = cx + pt.x
        y = -cy + pt.y
      }
      strip(x, y, w, -cy, -h)
      // Match the jagged underside of .story:before.
      const base = [
        [0, 0.65],
        [0.08, 0.85],
        [0.2, 0.6],
        [0.25, 0.76],
        [0.36, 0.37],
        [0.5, 0.62],
        [0.6, 0.34],
        [0.72, 0.78],
        [0.85, 0.49],
        [0.98, 0.82],
        [1, 0.48],
      ]
      for (let i = 1; i < base.length; i++) {
        const [a, u] = base[i - 1],
          [b, v] = base[i]
        strip(a * w, -h * (1 + 0.035 * u), b * w, -h * (1 + 0.035 * v), -h)
      }
      mesh.geometry.dispose()
      mesh.geometry = new T.BufferGeometry()
      mesh.geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3))
    },
    place(scroll, active) {
      mesh.visible = active
      mesh.position.set(0, scroll, 3000)
    },
  }
}

function pathAnchors(view, first, bob) {
  const { cx, cy, px, py, unit, floe, shore, landing, h, w } = view
  const floor = shore - (0.158 + bob) * floe
  return {
    ...view,
    first,
    holeX: first ? cx : landing - 0.97 * floe,
    tunnel: first ? cy + 0.274 * unit : shore + 0.04 * floe,
    startX: first ? px : landing,
    startY: first ? py : floor,
    full: first ? unit * 1.159 : floe * 0.93,
    topTilt: first ? 0.68 : 0.284,
    topSize: (first ? 0.61 : 0.89) * floe,
    entry: landing - 0.939 * floe,
    exit: landing - 1.015 * floe,
    launch: landing - 1.05 * floe,
    rise: landing - 0.934 * floe,
    turnX: Math.max(0.159 * w, landing - 1.81 * floe),
    floor: h + floor,
    line: h + shore,
    deep: (h - shore) * 0.555,
    approachScale: 0.865 * floe,
    bottomScale: Math.min(0.685 * floe, (h - shore) * 1.4, w * 0.231),
  }
}

function travelPose(t, p, ascent, route) {
  const up = ascent === 1
  if (p < 0.2) return atHole(p / 0.2, up, route)
  if (p < 0.8) return swimBetween(t, clamp((p - 0.2) / 0.6), up, route)
  return up ? leaveFloe(clamp((1 - p) / 0.2), route) : reachFloe(clamp((p - 0.8) / 0.2), route)
}

function atHole(phase, up, r) {
  const { first, full, startX, startY, holeX, topTilt, topSize, tunnel, unit, floe } = r
  const size = first ? unit : floe
  const center = startY - Math.cos(topTilt) * full * 0.38
  const lean = first ? 0.285 : 0.1,
    look = first ? 0.365 : 0.06
  if (up) {
    // Shoot through the opening, then turn back to look at the water.
    const v = 1 - phase,
      u = clamp(v / 0.87)
    const turn = smooth(0.45, 0.89, v),
      out = smooth(0.1, 0.71, v)
    return {
      x: mix(holeX, startX, smooth(0.15, 0.98, u)),
      y: mix(tunnel, center, u) - 1.17 * size * u * (1 - u),
      scale: mix(topSize, full, out),
      heading: mix(-0.32, -2.59, turn),
      pitch: (0.12 + 0.34 * Math.sin(Math.PI * u)) * (1 - turn),
      roll: -0.23 * Math.sin(Math.PI * u),
      elevation: mix(0.13, topTilt, out),
      swim: 1 - smooth(0.08, 0.5, v),
      squat: 0.052 * Math.max(0, 1 - Math.abs(v - 0.88) / 0.114),
      lean: lean * turn,
      look: mix(-1.35, look, smooth(0.24, 0.9, v)),
      spread: 0.91 * Math.sin(Math.PI * u),
      wet: 0.84 * (1 - smooth(0, 0.48, v)),
      floor: startY,
      shadow: smooth(0.58, 0.89, v),
      trail: 0,
    }
  }
  const air = clamp((phase - 0.12) / 0.88)
  const brake = clamp((air - 0.68) / 0.32)
  const u = air + 0.23 * brake * brake * (1 - brake)
  const push = smooth(0.13, 0.46, phase)
  const tuck = smooth(0.43, 1, phase)
  const crouch = Math.max(0, 1 - Math.abs(phase - 0.117) / 0.117)
  return {
    x: mix(startX, holeX, 1 - (1 - u) ** 2),
    y: mix(center, tunnel, u) - size * 1.36 * u * (1 - u),
    scale: mix(full, topSize, tuck),
    heading: mix(-2.59, -2.18, push),
    pitch: 2.82 * smooth(0.15, 0.97, phase),
    roll: 0,
    elevation: mix(topTilt, 0.13, tuck),
    swim: smooth(0.56, 1, phase),
    squat: 0.049 * crouch,
    lean: (lean + 0.17 * crouch) * (1 - push),
    look: mix(look, -1.32, smooth(0.34, 0.95, phase)),
    spread: 0.77 * Math.sin(Math.PI * clamp((phase - 0.09) / 0.62)),
    wet: 0.84 * smooth(0.66, 1, phase),
    floor: startY,
    shadow: 1 - smooth(0.09, 0.51, phase),
    trail: 0,
  }
}

function swimBetween(t, u, up, r) {
  // A shallow sweep between the two water surfaces. The return
  // stroke turns earlier and banks the other way. No content bounds
  // enter the path or the size of the bird.
  const { w, h, holeX, tunnel, line, entry, rise, floe, topSize, approachScale } = r
  const curve = Math.sin(Math.PI * u)
  const bank = Math.sin(TAU * u)
  const span = Math.min(w, h * 1.76)
  const turn = up ? smooth(0.34, 0.61, u) : smooth(0.36, 0.65, u)
  const x =
    mix(holeX, up ? rise : entry, smooth(0, 1, u)) -
    span * curve * curve * (up ? 0.106 - 0.02 * bank : 0.136 - 0.009 * bank)
  const heading = up
    ? mix(-0.32, -2.52, turn)
    : -2.18 - 0.53 * smooth(0, 0.21, u) + 2.13 * turn - 1.72 * smooth(0.76, 1, u)
  const stroke = 0.069 * Math.sin(t * 8) * curve
  const pitch = up ? 0.12 + 0.38 * bank * bank : 2.82 - 0.26 * bank * bank + 0.165 * curve
  return {
    x,
    y: mix(tunnel, line - 0.405 * floe, u),
    scale: mix(topSize, approachScale, smooth(0.12, 0.58, u)),
    heading,
    pitch: pitch + stroke,
    roll: (up ? -0.34 : 0.36) * bank,
    elevation: 0.13,
    swim: 1,
    squat: 0,
    lean: 0,
    look: up ? -1.35 : -1.32,
    spread: 0,
    wet: 0.84 - 0.63 * smooth(0.05, 0.4, u),
    floor: 0,
    shadow: 0,
    trail: smooth(0.02, 0.135, u),
  }
}

// A cubic ease with a moving start, so the stroke into the water
// carries the speed of the preceding swim through the waterline.
function immersion(u, r, seconds) {
  const distance = r.line - 0.405 * r.floe - r.tunnel
  const depth = r.deep + 0.405 * r.floe
  const speed = Math.min(2, (distance * seconds) / (swimTime.crossing * depth))
  return smooth(0, 1, u) + speed * u * (1 - u) ** 2
}

// Swing left below the waves, bank into the turn, then accelerate
// upwards before crossing the edge of the floe.
function reachFloe(v, r) {
  const { entry, turnX, exit, landing, floe: f, line, deep, bottomScale, floor } = r
  const sink = immersion(clamp(v / 0.244), r, 0.244 * swimTime.down.landing),
    turn = smooth(0.295, 0.49, v)
  const push = smooth(0.488, 0.65, v),
    air = clamp((v - 0.65) / 0.31)
  const land = smooth(0.792, 0.96, v)
  const center = floor - 0.38 * 0.93 * f * Math.cos(0.284)
  let y = mix(line - 0.405 * f, line + deep, sink)
  y = mix(y, line - 0.06 * f, clamp((v - 0.488) / 0.162) ** 3)
  y = mix(y, center, air) - 1.81 * f * air * (1 - air)
  let x = mix(entry, turnX, smooth(0, 0.367, v))
  x = mix(x, exit, smooth(0.367, 0.66, v))
  x = mix(x, landing, smooth(0.09, 1, air))
  const breach = smooth(0.52, 0.765, v)
  return {
    x,
    y,
    floor,
    scale: mix(mix(r.approachScale, bottomScale, sink), 0.93 * f, breach),
    heading: mix(-2.3, -3.05, sink) + 2.91 * turn - 2.45 * land,
    pitch: (mix(2.82, 1.46, sink) - 1.15 * push) * (1 - land),
    roll: 0.53 * Math.sin(Math.PI * turn),
    elevation: mix(0.13, 0.284, breach),
    swim: 1 - smooth(0.64, 0.798, v),
    lean: 0.1 * land,
    look: mix(-1.32, 0.06, smooth(0.643, 0.931, v)),
    squat: 0.047 * Math.max(0, 1 - Math.abs(v - 0.96) / 0.04),
    spread: 0.91 * Math.sin(Math.PI * air),
    shadow: smooth(0.826, 0.963, v),
    wet: 0.21 * (1 - breach),
    trail: 1 - smooth(0.48, 0.669, v),
  }
}

// An outward leap from rest is followed by a compact underwater scoop.
// Keep the beak pointing up once the climb begins.
function leaveFloe(v, r) {
  const { launch, rise, landing, floe: f, line, deep, bottomScale, floor } = r
  const air = clamp((v - 0.095) / 0.4),
    sink = smooth(0.38, 0.62, v)
  const lift = 1 - immersion(clamp((1 - v) / 0.38), r, 0.38 * swimTime.up.launch),
    push = smooth(0.09, 0.43, v)
  const bend = smooth(0.49, 0.655, v)
  const center = floor - 0.38 * 0.93 * f * Math.cos(0.284)
  let y = mix(center, line, air) - 1.24 * f * air * (1 - air)
  y = mix(y, line + deep, sink)
  y = mix(y, line - 0.405 * f, lift)
  const crouch = Math.max(0, 1 - Math.abs(v - 0.094) / 0.094)
  return {
    x:
      mix(landing, launch, air) +
      (rise - launch) * smooth(0.49, 0.91, v) -
      0.23 * f * Math.sin(Math.PI * smooth(0.49, 0.818, v)),
    y,
    floor,
    scale: mix(mix(0.93 * f, bottomScale, sink), r.approachScale, lift),
    heading: mix(-2.59, -3.061, push) + 0.541 * smooth(0.635, 0.963, v),
    pitch: 2.48 * push - 1.05 * bend - 1.31 * smooth(0.648, 0.94, v),
    roll: -0.38 * Math.sin(Math.PI * lift),
    elevation: mix(0.284, 0.13, push),
    swim: smooth(0.29, 0.534, v),
    lean: (0.1 + 0.163 * crouch) * (1 - push),
    look: mix(0.06, -1.35, smooth(0.16, 0.48, v)),
    squat: 0.049 * crouch,
    spread: 0.83 * Math.sin(Math.PI * air),
    shadow: 1 - smooth(0.08, 0.358, v),
    wet: 0.21 * sink,
    trail: smooth(0.484, 0.66, v),
  }
}
