// Each item gets a landing on the ice and its own video.
const projects = [
  {
    name: "Minecraft陪玩",
    description:
      "一个可以在 Minecraft 生存服里陪你玩的 AI 搭子，不仅可以听懂你的需求，还可以自主地帮你一起完成游戏目标，更重要的是他每时每刻都可以保护着你。",
    video: "expedition/mc-companion.mp4",
    cover: "expedition/mc-companion.jpg",
  },
]
const $ = s => document.querySelector(s)
const world = $("#world"),
  canvas = $("#ocean"),
  hole = $("#hole"),
  pip = $("#pip"),
  home = $("#home")
const motion = matchMedia("(prefers-reduced-motion: reduce)")
let expedition,
  layout,
  dirty = true,
  previous,
  time = 0,
  journey = 0,
  ascent = 0,
  destination = 0,
  travel = null
try {
  expedition = createExpedition(canvas, $("#snow"), projects.length)
} catch (e) {
  console.warn("WebGL unavailable", e)
  canvas.hidden = pip.hidden = hole.hidden = true
}
const about = $("#about"),
  movie = $("#movie"),
  video = $("video")
$("#profile").onclick = () => about.showModal()
function watch(project) {
  movie.setAttribute("aria-label", project.name + " 实机演示")
  if (video.getAttribute("src") !== project.video) {
    video.src = project.video
    $("#movie a").href = project.video
    $("#movie p").hidden = true
  }

  movie.showModal()
  audio?.suspend()
  video.play().catch(() => {
    if (video.error) $("#movie p").hidden = false
  })
}
movie.onclose = () => {
  video.pause()
  dirty = true
  if (sound.ariaPressed === "true" && !document.hidden) audio?.resume()
}
for (const dialog of [about, movie]) {
  dialog.querySelector(".close").onclick = () => dialog.close()
  dialog.onclick = e => {
    const b = dialog.getBoundingClientRect()
    if (
      e.target === dialog &&
      (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
    )
      dialog.close()
  }
}
let audio, filter
const sound = $("#sound")
sound.onclick = async () => {
  if (!audio) {
    audio = new AudioContext()
    const buffer = audio.createBuffer(1, audio.sampleRate * 5, audio.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    const waves = audio.createBufferSource()
    waves.buffer = buffer
    waves.loop = true
    filter = audio.createBiquadFilter()
    filter.frequency.value = 490
    const level = audio.createGain()
    level.gain.value = 0.12
    const swell = audio.createOscillator(),
      depth = audio.createGain()
    swell.frequency.value = 0.115
    depth.gain.value = 0.07
    swell.connect(depth).connect(level.gain)
    waves.connect(filter).connect(level).connect(audio.destination)
    swell.start()
    waves.start()
  }
  if (sound.ariaPressed === "false") await audio.resume()
  else await audio.suspend()
  sound.ariaPressed = String(audio.state === "running")
}

projects.forEach((project, i) => {
  const el = $("#chapter").content.firstElementChild.cloneNode(true)
  el.id = "project-" + (i + 1)
  el.querySelector("h2").textContent = project.name
  el.querySelector("p").textContent = project.description
  const button = el.querySelector(".watch")
  button.setAttribute("aria-label", "观看 " + project.name + " 实机演示")
  if (project.cover) button.querySelector("img").src = project.cover
  else button.querySelector("img").remove()
  button.onclick = () => watch(project)
  el.querySelector(".back").onclick = () => go(0)
  el.onclick = e => {
    if (motion.matches || e.target !== el) return
    expedition?.poke(time, e.clientX, e.clientY - el.getBoundingClientRect().top)
  }
  world.append(el)
})
function place(el, x, y, w, h) {
  el.style.left = x + "px"
  el.style.top = y + "px"
  el.style.width = w + "px"
  el.style.height = h + "px"
}
function resize() {
  const { width: w, height: h } = home.getBoundingClientRect()
  if (!w || !h || (layout?.w === w && layout.h === h)) return
  layout = composition(w, h)
  const { hand, prompt, unit, cx, cy } = layout
  if (expedition) {
    expedition.resize(layout)
    world.classList.add("has-ice")
    $(".hello").style.left = hand.x + "px"
    $(".hello").style.top = hand.y + hand.width * 0.172 + "px"
    place(hole, cx, cy, 0.99 * unit, 0.66 * unit)
  }
  place($("#depart"), prompt.x, prompt.y, prompt.width * 1.42, prompt.width * 0.36)
  dirty = true
}
// A gesture chooses a chapter. The dive runs on its own clock and
// completes even if the wheel stops or sends more inertial events.
function pagePosition() {
  return Math.min(projects.length, Math.max(0, scrollY / layout.h))
}
function go(index) {
  clearTimeout(scrollEnd)
  destination = Math.max(0, Math.min(projects.length, index))
  if (motion.matches || !expedition) {
    scrollTo(0, destination * layout.h)
    journey = destination
    dirty = true
    return
  }
  if (travel) return
  if (journey === destination) {
    if (Math.abs(pagePosition() - destination) * layout.h > 1) scrollTo(0, destination * layout.h)
    return
  }
  const step = Math.sign(destination - journey)
  ascent = step < 0 ? 1 : 0
  travel = { start: time, origin: journey, from: pagePosition(), to: journey + step }
  dirty = true
}
function useNativeScroll() {
  return !expedition || movie.open || about.open || motion.matches || window.visualViewport?.scale > 1
}
function gesture(delta) {
  if (!travel) go(journey + Math.sign(delta))
}
addEventListener(
  "wheel",
  e => {
    if (
      useNativeScroll() ||
      e.ctrlKey ||
      e.shiftKey ||
      !e.deltaY ||
      Math.abs(e.deltaX) > Math.abs(e.deltaY)
    )
      return
    e.preventDefault()
    if (e.deltaMode || Math.abs(e.deltaY) >= 1) gesture(e.deltaY)
  },
  { passive: false }
)
let firstTouch, handledSwipe
addEventListener(
  "touchstart",
  e => {
    handledSwipe = false
    firstTouch = e.touches.length === 1 ? e.touches[0] : null
  },
  { passive: true }
)
addEventListener(
  "touchmove",
  e => {
    if (useNativeScroll() || !firstTouch || e.touches.length !== 1) return
    const delta = firstTouch.clientY - e.touches[0].clientY
    if (Math.abs(delta) < Math.abs(firstTouch.clientX - e.touches[0].clientX)) return
    if (e.cancelable) e.preventDefault()
    if (!handledSwipe && Math.abs(delta) > 22) {
      handledSwipe = true
      gesture(delta)
    }
  },
  { passive: false }
)
addEventListener("keydown", e => {
  if (useNativeScroll() || e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return
  if (e.key === " " && e.target.closest("button")) return
  const moves = {
    ArrowDown: 1,
    PageDown: 1,
    " ": e.shiftKey ? -1 : 1,
    ArrowUp: -1,
    PageUp: -1,
    Home: -journey,
    End: projects.length - journey,
  }
  if (!Object.hasOwn(moves, e.key)) return
  e.preventDefault()
  if (!travel && !e.repeat) go(journey + moves[e.key])
})
hole.onclick = $("#depart").onclick = () => go(1)
pip.onclick = () => {
  expedition?.greet(time)
  dirty = true
}
// A native scrollbar drag, focus change or assistive scroll can also
// choose a chapter. Settle once, after the browser has stopped moving.
let scrollEnd
addEventListener(
  "scroll",
  () => {
    dirty = true
    if (travel || useNativeScroll()) return
    clearTimeout(scrollEnd)
    scrollEnd = setTimeout(() => {
      if (travel || useNativeScroll()) return
      const position = pagePosition()
      if (Math.abs(position - journey) * layout.h < 2) return
      go(position > journey ? Math.ceil(position - 0.01) : Math.floor(position + 0.01))
    }, 120)
  },
  { passive: true }
)
addEventListener("resize", resize)
document.addEventListener("visibilitychange", () => {
  previous = undefined
  if (document.hidden) audio?.suspend()
  else if (!movie.open && sound.ariaPressed === "true") audio?.resume()
  dirty = true
})
motion.addEventListener("change", () => {
  dirty = true
  if (travel) {
    travel = null
    go(destination)
  } else journey = destination = Math.round(pagePosition())
})

// Only the page eases in and out. Pupu keeps swimming across both
// boundaries of the moving viewport, including the last stretch of water.
function playback() {
  const { start, origin, from, to } = travel
  const elapsed = time - start
  const { launch, landing, panStart, panEnd } = ascent ? swimTime.up : swimTime.down
  const swim = swimTime.crossing
  const departure = clamp(elapsed / launch)
  const crossing = clamp((elapsed - launch) / swim)
  const arrival = clamp((elapsed - launch - swim) / landing)
  const phase = 0.2 * departure + 0.6 * crossing + 0.2 * arrival
  journey = mix(origin, to, phase)
  const pan = smooth(panStart, panEnd, elapsed)
  const y = mix(from, to, pan) * layout.h
  if (Math.abs(scrollY - y) > 0.49) scrollTo(0, y)
  if (arrival === 1) {
    journey = to
    travel = null
    if (destination !== to) go(destination)
  }
}
function tick(now) {
  requestAnimationFrame(tick)
  if (!expedition || document.hidden || movie.open || about.open) {
    previous = now
    return
  }
  const dt = Math.min(0.067, (now - (previous ?? now)) * 0.001)
  if (!dirty && !travel && (motion.matches || dt < 1 / 31)) return
  previous = now
  time += dt
  dirty = false
  if (travel) playback()
  const current = pagePosition()
  if (motion.matches) journey = Math.round(current)
  const { x, y, scale, onIce } = expedition.draw(motion.matches ? 0.28 : time, current, journey, ascent)
  pip.hidden = !onIce
  if (onIce) place(pip, x, y, 0.44 * scale, 0.71 * scale)
}
resize()
journey = destination = Math.round(pagePosition())
requestAnimationFrame(tick)
