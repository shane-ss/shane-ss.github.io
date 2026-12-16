/* Step diagram: an SVG that is walked through one step at a time, like slides.

   Usage in a post:

     {% stepdiagram 图的标题（可选） %}
     <svg viewBox="0 0 640 470"> ... </svg>
     <ol>
       <li>第 1 步的说明（可以写 HTML）</li>
       <li>第 2 步的说明</li>
     </ol>
     {% endstepdiagram %}

   The number of <li> is the number of steps. Elements in the SVG are driven by
   data attributes (steps count from 1):

     data-show="2-5"          visible only in these steps ("3", "2-", "1,4-6")
     data-active="3"          gets .is-active (highlight) in these steps
     data-pos="2:95,128 4:545,128"
                              moved to x,y (via CSS transform) from that step on;
                              before the first key it uses the first position

   See themes/cupertino/docs/features/step-diagram.md. */

hexo.extend.tag.register('stepdiagram', function (args, content) {
  const title = args.join(' ').trim()
  const caption = title ? `<figcaption class="sd-title">${title}</figcaption>` : ''
  return `<figure class="step-diagram">${caption}${content}</figure>`
}, { ends: true })

/* Story: Apple-style scroll pages. Each <section> fills the screen.

     {% story %}
     <section>
       <p class="st-eyebrow">小标题</p>
       <p class="st-headline">一句大标题，<span class="st-grad">渐变强调</span></p>
       <p class="st-lead">一两句说明。</p>
     </section>
     <section>
     {% stepdiagram 标题 %} ... {% endstepdiagram %}
     </section>
     {% endstory %}

   A section that holds a step diagram pins it to the screen while scrolling
   walks through its steps. See docs/features/story.md. */

hexo.extend.tag.register('story', function (args, content) {
  return `<div class="story">${content}</div>`
}, { ends: true })

/* One page of a story, written in Markdown.

     {% page %}            centred "headline" page
     {% page doc %}        left-aligned reading page (tables, lists, code)

   Pages taller than the screen are scrolled through in screen-sized moves. */
hexo.extend.tag.register('page', function (args, content) {
  const kind = args[0] === 'doc' ? ' st-doc' : ''
  const html = hexo.render.renderSync({ text: content, engine: 'markdown' })
  return `<section class="st-page${kind}">${html}</section>`
}, { ends: true })
