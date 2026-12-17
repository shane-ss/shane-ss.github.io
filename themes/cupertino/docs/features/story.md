# Story（像幻灯片一样一页一页翻）

把文章（或文章里的一段）做成一页一页的“故事”：在故事区里，滚轮拨一下、触控板或手机滑一下、按 ↓ / 空格，都正好翻一页；离开故事区后正文照常滚动。

```markdown
---
title: ...
toc: false          # 整篇都是故事时建议关掉目录
description: ...    # 首页卡片的摘要（否则会取第一页的小字）
---

{% story %}

{% page %}
<p class="st-eyebrow">小标题</p>
<p class="st-headline">一句大标题，<span class="st-grad">渐变强调</span>。</p>
<p class="st-lead">一两句说明，可以用 <b>加粗</b>。</p>
{% endpage %}

{% page doc %}
# 正常的 Markdown

表格、列表、代码块都可以，排版和普通文章一样。
{% endpage %}

<section>
{% stepdiagram 图的标题 %}
<svg viewBox="...">...</svg>
<ol><li>第 1 步</li><li>第 2 步</li></ol>
{% endstepdiagram %}
</section>

{% endstory %}
```

- `{% page %}`：居中的大标题页。`{% page doc %}`：左对齐的阅读页，里面写普通 Markdown。
- 放了 `{% stepdiagram %}` 的 `<section>`：图钉在屏幕上，每一步算一页。分步图写法见 [step-diagram.md](step-diagram.md)；在故事里，图下面的圆点点了会翻到那一步。
- 一页内容超过一屏时（比如手机上的长表格），会分几次往下翻完，再进入下一页。
- 文章 front matter 里写 `toc: false` 可以不显示目录（这是主题新增的开关，其他文章不受影响）。
- 系统开启“减少动态效果”时，翻页和淡入都不做动画。
