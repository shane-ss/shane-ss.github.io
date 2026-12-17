/* Step diagram runtime. Markup comes from the {% stepdiagram %} tag,
   see themes/cupertino/scripts/step-diagram.js for the authoring format. */
(function () {
  if (window.__stepDiagram) return
  window.__stepDiagram = true

  var zh = /^zh/i.test(document.documentElement.lang || navigator.language || '')
  var T = zh
    ? { prev: '上一步', next: '下一步', again: '重新开始', play: '自动播放', pause: '暂停', step: '第 {n} 步' }
    : { prev: 'Back', next: 'Next', again: 'Restart', play: 'Play', pause: 'Pause', step: 'Step {n}' }
  var SVGNS = 'http://www.w3.org/2000/svg'
  var AUTOPLAY_MS = 3600

  // "3" | "2-" | "2-5" | "1,4-6"  ->  function(step) -> bool
  function parseSteps(spec) {
    var parts = String(spec).split(',').map(function (p) {
      var m = p.trim().match(/^(\d+)\s*(-)?\s*(\d+)?$/)
      if (!m) return null
      var a = +m[1]
      var b = m[2] ? (m[3] ? +m[3] : Infinity) : a
      return [a, b]
    }).filter(Boolean)
    return function (s) {
      return parts.some(function (r) { return s >= r[0] && s <= r[1] })
    }
  }

  // "2:95,128 4:545,128" -> function(step) -> [x, y] | null
  function parsePos(spec) {
    var keys = String(spec).trim().split(/\s+/).map(function (k) {
      var m = k.match(/^(\d+):(-?[\d.]+),(-?[\d.]+)$/)
      return m ? [+m[1], +m[2], +m[3]] : null
    }).filter(Boolean).sort(function (a, b) { return a[0] - b[0] })
    return function (s) {
      if (!keys.length) return null
      var cur = keys[0]
      for (var i = 0; i < keys.length; i++) if (keys[i][0] <= s) cur = keys[i]
      return [cur[1], cur[2]]
    }
  }

  // Arrowheads shared by every .sd-wire; colours come from CSS.
  function addMarkers(svg) {
    var defs = svg.querySelector('defs') || svg.insertBefore(document.createElementNS(SVGNS, 'defs'), svg.firstChild)
    ;[['sd-arrow', 'sd-arrowhead'], ['sd-arrow-on', 'sd-arrowhead is-on']].forEach(function (m) {
      if (defs.querySelector('#' + m[0])) return
      var marker = document.createElementNS(SVGNS, 'marker')
      marker.setAttribute('id', m[0])
      marker.setAttribute('viewBox', '0 0 10 10')
      marker.setAttribute('refX', '8')
      marker.setAttribute('refY', '5')
      marker.setAttribute('markerWidth', '7')
      marker.setAttribute('markerHeight', '7')
      marker.setAttribute('orient', 'auto-start-reverse')
      var path = document.createElementNS(SVGNS, 'path')
      path.setAttribute('d', 'M0,0 L10,5 L0,10 z')
      path.setAttribute('class', m[1])
      marker.appendChild(path)
      defs.appendChild(marker)
    })
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag)
    if (cls) e.className = cls
    if (text != null) e.textContent = text
    return e
  }

  function setup(fig) {
    var svg = fig.querySelector('svg')
    var list = fig.querySelector('ol')
    if (!svg || !list) return
    var captions = Array.prototype.slice.call(list.children)
    var total = captions.length
    if (!total) return

    addMarkers(svg)

    var shows = [], actives = [], moves = []
    svg.querySelectorAll('[data-show]').forEach(function (n) { shows.push([n, parseSteps(n.getAttribute('data-show'))]) })
    svg.querySelectorAll('[data-active]').forEach(function (n) { actives.push([n, parseSteps(n.getAttribute('data-active'))]) })
    svg.querySelectorAll('[data-pos]').forEach(function (n) { moves.push([n, parsePos(n.getAttribute('data-pos'))]) })

    // stage wraps the svg so a click anywhere on it advances
    var stage = el('div', 'sd-stage')
    svg.parentNode.insertBefore(stage, svg)
    stage.appendChild(svg)

    var caption = el('div', 'sd-caption')
    caption.setAttribute('aria-live', 'polite')
    var capStep = el('div', 'sd-caption-step')
    var capText = el('div', 'sd-caption-text')
    caption.appendChild(capStep)
    caption.appendChild(capText)

    var bar = el('div', 'sd-controls')
    var prev = el('button', 'sd-btn sd-prev', '‹ ' + T.prev)
    var dots = el('div', 'sd-dots')
    var play = el('button', 'sd-btn sd-play', '▶')
    var next = el('button', 'sd-btn sd-next sd-primary', T.next + ' ›')
    prev.type = play.type = next.type = 'button'
    play.setAttribute('aria-label', T.play)
    play.title = T.play
    var dotEls = captions.map(function (_, i) {
      var d = el('button', 'sd-dot')
      d.type = 'button'
      d.setAttribute('aria-label', T.step.replace('{n}', i + 1))
      d.addEventListener('click', function () { nav(i + 1) })
      dots.appendChild(d)
      return d
    })
    bar.appendChild(prev)
    bar.appendChild(dots)
    bar.appendChild(play)
    bar.appendChild(next)

    list.hidden = true
    fig.appendChild(caption)
    fig.appendChild(bar)
    fig.classList.add('is-ready')
    fig.tabIndex = 0

    var step = 0
    var timer = null

    function go(s) {
      s = Math.max(1, Math.min(total, s))
      step = s
      fig.setAttribute('data-step', s)
      shows.forEach(function (x) { x[0].classList.toggle('is-hidden', !x[1](s)) })
      actives.forEach(function (x) { x[0].classList.toggle('is-active', x[1](s)) })
      moves.forEach(function (x) {
        var p = x[1](s)
        if (p) x[0].style.transform = 'translate(' + p[0] + 'px,' + p[1] + 'px)'
      })
      capStep.textContent = s + ' / ' + total
      capText.innerHTML = captions[s - 1].innerHTML
      dotEls.forEach(function (d, i) {
        d.classList.toggle('is-current', i === s - 1)
        d.classList.toggle('is-done', i < s - 1)
      })
      prev.disabled = s === 1
      next.textContent = s === total ? '↺ ' + T.again : T.next + ' ›'
    }

    // user navigation goes through a cancelable event, so a host (e.g. a
    // scroll-driven story) can take over and move the page instead
    function nav(s) {
      stop()
      s = Math.max(1, Math.min(total, s))
      var ev = new CustomEvent('sd:navigate', { detail: { step: s }, cancelable: true })
      if (fig.dispatchEvent(ev)) go(s)
    }

    function advance() {
      nav(step >= total ? 1 : step + 1)
    }

    function stop() {
      if (!timer) return
      clearInterval(timer)
      timer = null
      play.textContent = '▶'
      play.setAttribute('aria-label', T.play)
      play.title = T.play
    }

    function start() {
      if (step >= total) go(1)
      timer = setInterval(function () {
        if (step >= total) return stop()
        go(step + 1)
      }, AUTOPLAY_MS)
      play.textContent = '❚❚'
      play.setAttribute('aria-label', T.pause)
      play.title = T.pause
    }

    prev.addEventListener('click', function () { nav(step - 1) })
    next.addEventListener('click', advance)
    play.addEventListener('click', function () { timer ? stop() : start() })
    stage.addEventListener('click', advance)
    fig.addEventListener('keydown', function (e) {
      if (e.target !== fig && e.target.tagName !== 'BUTTON') return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { advance(); e.preventDefault() }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { nav(step - 1); e.preventDefault() }
      else if (e.key === 'Home') { nav(1); e.preventDefault() }
      else if (e.key === 'End') { nav(total); e.preventDefault() }
    })

    // first paint without transitions, so the packet does not fly in from 0,0
    fig.classList.add('sd-no-anim')
    go(1)
    fig.stepDiagram = { total: total, go: go, get step() { return step } }
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { fig.classList.remove('sd-no-anim') })
    })
  }

  function init() {
    document.querySelectorAll('figure.step-diagram:not(.is-ready)').forEach(setup)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()
})()
