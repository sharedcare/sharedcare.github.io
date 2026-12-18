# tchen.net · Pupu 的南极漫游

在浏览器打开站点根目录的 `index.html` 即可。也可在根目录执行 `python3 -m http.server 8000 --bind 127.0.0.1`，访问 <http://127.0.0.1:8000/>。GitHub Pages 直接提供静态文件，无需打包。

## 游玩

- 首屏是雪地，下一屏是 Minecraft陪玩。滚轮、竖向轻扫或方向键触发一次完整的上浮或下潜。动画播放时，后续滚动手势不会打断这段动作。
- 点击冰洞或 “Dive in!” 可以自动下滑一层。点击“返回冰面”可上浮。点企鹅会收到回应，点项目页的水面和浮冰也有反馈。
- 点击项目封面播放实机视频。播放时场景和海浪声会暂停。右上角可开启海浪声，默认静音。
- 开启“减少动态效果”后点击可直接跳到目标位置。没有 WebGL 时仍能读文字和观看演示。

## 更新实机演示

当前视频由 `mc搭子.mp4` 转为 H.264，保留了完整画面和原始 AAC 音轨。更换演示时，把 H.264 视频和封面分别保存为本目录的 `mc-companion.mp4` 和 `mc-companion.jpg`。封面可以直接从新视频截取，例如在本目录执行

```sh
ffmpeg -ss 2 -i mc-companion.mp4 -frames:v 1 -vf scale=1120:-2 -q:v 3 mc-companion.jpg
```

在 `home.js` 顶部的 `projects` 数组里追加一项即可增加一层。媒体路径相对网站根目录的 `index.html`。

```js
{
  name: "项目名",
  description: "一两句话介绍项目。",
  video: "expedition/my-demo.mp4",
  cover: "expedition/my-demo.jpg",
},
```

## 渲染与布局

- `polar.js` 用 Three.js 网格生成冰面、洞壁、碎冰、浮冰和水面。手写字、箭头和脚印由路径生成深度贴图，冰面着色器根据凹槽深度计算阴影和亮边。
- `dive.js` 用正交投影把场景锚定在页面上。`swimTime` 控制起跳、游泳、落地和镜头平移的时间，单位为秒。企鹅在项目前景游动，画布允许点击穿透。冰面只在加载和窗口尺寸改变时渲染到缓存，动态画布只更新角色、局部水面、浮冰和水花。待机约 30 帧，滚动和跳跃期间按浏览器刷新节奏绘制。
- `gentoo.js` 包含从巴布亚企鹅 Blender 工程配套的 `generate_penguin.py` 提取的网格、蒙皮、16 根骨骼和眼睑数据。`wildlife.js` 控制企鹅和鱼的动作。
- `home.css` 和 `home.js` 管理布局、滚动、视频和音效。静态依赖 Three.js r128 和 MIT 许可在 `vendor` 内。
