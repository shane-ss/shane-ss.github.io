# Step diagram（分步动画图）

在文章里放一张可以“一步一步点着看”的 SVG 图，类似 PPT 的逐步动画。不依赖任何外部库，自动跟随亮色/暗色主题。

## 写法

```markdown
{% stepdiagram 图的标题（可选） %}
<svg viewBox="0 0 640 470">
  <g class="sd-node sd-blue" data-active="2">
    <rect x="20" y="46" width="150" height="74" rx="14"/>
    <text class="sd-label" x="95" y="88" text-anchor="middle">设备</text>
  </g>
  <path class="sd-wire sd-blue" data-active="2" d="M170,83 H241"/>
  <g class="sd-token sd-orange" data-show="2-" data-pos="2:95,22 3:320,22">
    <rect x="-60" y="-13" width="120" height="26" rx="13"/>
    <text class="sd-mono" y="4" text-anchor="middle">data = 3</text>
  </g>
</svg>
<ol>
  <li>第 1 步的说明，可以写 <code>HTML</code></li>
  <li>第 2 步的说明</li>
  <li>第 3 步的说明</li>
</ol>
{% endstepdiagram %}
```

`<ol>` 里有几个 `<li>` 就有几步。页面里出现这个标签时，主题才会加载 `css/step-diagram.css` 和 `js/step-diagram.js`。

## 让元素随步骤变化（步骤从 1 开始数）

| 属性 | 作用 | 例子 |
| -- | -- | -- |
| `data-show` | 只在这些步骤显示 | `"3"`、`"2-5"`、`"2-"`、`"1,4-6"` |
| `data-active` | 在这些步骤加上高亮（`.is-active`） | 同上 |
| `data-pos` | 从某一步起移动到 x,y（SVG 坐标），步骤之间有过渡动画 | `"2:95,22 4:545,22"` |

## 现成的样式类

| 类 | 用途 |
| -- | -- |
| `sd-node` | 方框节点，第一个 `<rect>` 是框；激活时描边变色并发光 |
| `sd-row` | 表格行（`<g>` 内放 `<rect>` + `<text>`），激活时底色高亮 |
| `sd-wire` | 连线，自动带箭头；激活时变成流动的虚线 |
| `sd-bit` | 小方块（如 pending 位），激活时填色 |
| `sd-token` | 跑动的“数据包”胶囊，`sd-token-part` 是胶囊里颜色深一点的分段 |
| `sd-panel` | 虚线分组框 |
| `sd-wave` | 信号波形线（如总线电平），用所在分组的强调色 |
| `sd-brace` | 括号线，标出一段范围（如“这几位是 CRC 段”） |
| `sd-wire is-static` | 激活时只变色、不流动的连线，适合做指示箭头 |
| `sd-label` / `sd-sub` / `sd-muted` / `sd-mono` | 文字：标题、副标题、弱化、等宽 |
| `sd-blue` / `sd-purple` / `sd-orange` / `sd-green` | 强调色，加在任意元素或分组上 |

## 交互

“上一步 / 下一步”按钮、圆点跳转、自动播放；直接点图也会前进；图获得焦点后可以用 ← → Home End。系统开启“减少动态效果”时不播放过渡动画。没有 JS 时，图按原样显示，说明文字显示为普通的有序列表。
