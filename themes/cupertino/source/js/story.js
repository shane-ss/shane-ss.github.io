/* Story runtime: Apple-style full-screen pages inside a post, paged like slides.

   Inside a story one wheel flick / swipe / arrow key moves exactly one page:
   a text page, or one step of a pinned step diagram. Outside the story the
   post scrolls normally. Markup comes from the {% story %} tag. */
(function () {
  if (window.__story) return
  window.__story = true

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
  var SLICE_VH = 60        // scroll distance per diagram step, in vh
  var NAV = 48             // fixed nav bar height
  var PAGE_MS = 750        // page turn animation
  var QUIET_MS = 180       // wheel must be quiet this long before the next flick counts
  var SWIPE_PX = 40

  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 }

  function setup(story) {
    story.classList.add('is-ready')
    var sections = Array.prototype.slice.call(story.children).filter(function (n) { return n.tagName === 'SECTION' })
    var pinned = []
    var pages = [] // [{ sec, item?, step? }] in document order

    sections.forEach(function (sec) {
      var fig = sec.querySelector('figure.step-diagram')
      if (fig && fig.stepDiagram) {
        sec.classList.add('st-pin')
        var sticky = document.createElement('div')
        sticky.className = 'st-sticky'
        while (sec.firstChild) sticky.appendChild(sec.firstChild)
        sec.appendChild(sticky)
        var total = fig.stepDiagram.total
        sec.style.height = 'calc(100vh + ' + (total - 1) * SLICE_VH + 'vh)'
        var item = { sec: sec, fig: fig, total: total }
        pinned.push(item)
        for (var s = 1; s <= total; s++) pages.push({ item: item, step: s })
        fig.addEventListener('sd:navigate', function (e) {
          e.preventDefault()
          var st = stops()
          for (var i = 0; i < st.length; i++) if (st[i].item === item && st[i].step === e.detail.step) return goTo(i)
        })
      } else {
        sec.classList.add('st-slide')
        pages.push({ sec: sec })
      }
    })

    // text pages: reveal once when they come into view
    var slides = story.querySelectorAll('.st-slide')
    if ('IntersectionObserver' in window && !reduce) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target) }
        })
      }, { rootMargin: '0px 0px -25% 0px' })
      slides.forEach(function (s) { io.observe(s) })
    } else {
      slides.forEach(function (s) { s.classList.add('is-in') })
    }

    function docTop(el) { return el.getBoundingClientRect().top + window.scrollY }

    function range(item) {
      return { top: docTop(item.sec), len: Math.max(1, item.sec.offsetHeight - window.innerHeight) }
    }

    // Every place a page turn can land, in order: each page (a page taller than
    // the screen gets extra stops, one screen apart), each diagram step, and a
    // final "exit" stop where the post continues. Returned as {y, item?, step?}.
    function stops() {
      var list = []
      var vh = window.innerHeight
      pages.forEach(function (p) {
        if (p.item) {
          var r = range(p.item)
          list.push({ y: Math.round(r.top + r.len * (p.step - 0.5) / p.item.total), item: p.item, step: p.step })
          return
        }
        var top = docTop(p.sec)
        var extra = p.sec.offsetHeight - vh
        list.push({ y: Math.round(top) })
        if (extra > 8) {
          var n = Math.ceil(extra / (vh * 0.8))
          for (var k = 1; k <= n; k++) list.push({ y: Math.round(top + extra * k / n) })
        }
      })
      list.push({ y: Math.round(docTop(story) + story.offsetHeight - NAV) })
      return list
    }

    // ---- page-turn animation ----
    var animating = false
    function scrollToY(y) {
      var from = window.scrollY
      var dist = y - from
      if (reduce || Math.abs(dist) < 2) { window.scrollTo(0, y); return }
      animating = true
      var html = document.documentElement
      var prevBehavior = html.style.scrollBehavior
      html.style.scrollBehavior = 'auto' // the theme may set smooth scrolling
      var t0 = performance.now()
      function frame(now) {
        var t = Math.min(1, (now - t0) / PAGE_MS)
        window.scrollTo(0, from + dist * ease(t))
        if (t < 1) requestAnimationFrame(frame)
        else { animating = false; html.style.scrollBehavior = prevBehavior }
      }
      requestAnimationFrame(frame)
    }

    function goTo(i) {
      var st = stops()
      i = Math.max(0, Math.min(st.length - 1, i))
      scrollToY(st[i].y)
    }

    // Where are we? Returns the index of the stop we are on (or nearest),
    // or -1 when the viewport is outside the story's paging zone.
    function current(st) {
      var y = window.scrollY
      var first = st[0].y, last = st[st.length - 1].y
      if (y < first - 2 || y > last + 2) return -1
      var best = 0
      for (var i = 1; i < st.length; i++) if (Math.abs(st[i].y - y) < Math.abs(st[best].y - y)) best = i
      return best
    }

    // Decide what one "flick" in direction dir (+1 down, -1 up) does.
    // Returns true when the story handled it (so the browser must not scroll).
    function page(dir) {
      if (animating) return true
      var st = stops()
      var y = window.scrollY
      var vh = window.innerHeight
      var last = st.length - 1 // exit stop
      var i = current(st)
      if (i === -1) {
        // coming in from above or below: snap onto the first / last page
        if (dir > 0 && y < st[0].y && st[0].y - y < vh) { goTo(0); return true }
        if (dir < 0 && y > st[last].y && y - st[last].y < vh * 0.25) { goTo(last - 1); return true }
        return false
      }
      if (dir < 0 && i === 0) return false          // leave upwards normally
      if (dir > 0 && i === last) return false       // already out the bottom
      goTo(i + dir)
      return true
    }

    // ---- input ----
    var wheelLock = false, wheelTimer = null
    window.addEventListener('wheel', function (e) {
      if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return
      var dir = e.deltaY > 0 ? 1 : -1
      if (!wheelLock) {
        if (!page(dir)) return // outside the story, or leaving it: scroll normally
        wheelLock = true
      }
      // one page per flick: swallow the rest of the gesture (trackpad inertia
      // keeps firing) until the wheel has been quiet for a moment
      e.preventDefault()
      clearTimeout(wheelTimer)
      wheelTimer = setTimeout(function () { wheelLock = false }, QUIET_MS)
    }, { passive: false })

    var touchY = null, touchHandled = false
    window.addEventListener('touchstart', function (e) {
      touchY = e.touches.length === 1 ? e.touches[0].clientY : null
      touchHandled = false
    }, { passive: true })
    window.addEventListener('touchmove', function (e) {
      if (touchY == null) return
      var dy = touchY - e.touches[0].clientY
      if (touchHandled || animating) { e.preventDefault(); return }
      var st = stops(), i = current(st)
      if (Math.abs(dy) < SWIPE_PX) {
        // inside the story the page does not free-scroll, except when leaving it
        var leaving = (i === 0 && dy < 0) || (i === st.length - 1 && dy > 0)
        if (i !== -1 && !leaving) e.preventDefault()
        return
      }
      touchHandled = page(dy > 0 ? 1 : -1)
      if (touchHandled) e.preventDefault()
    }, { passive: false })

    document.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      var t = e.target
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      var dir = 0
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) dir = 1
      else if (e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) dir = -1
      if (!dir) return
      if (page(dir)) e.preventDefault()
    })

    // ---- scroll position drives the diagram steps ----
    var ticking = false
    function update() {
      ticking = false
      pinned.forEach(function (item) {
        var r = range(item)
        var p = (window.scrollY - r.top) / r.len
        p = Math.max(0, Math.min(0.9999, p))
        var s = 1 + Math.floor(p * item.total)
        if (s !== item.fig.stepDiagram.step) item.fig.stepDiagram.go(s)
      })
    }
    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(update) }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    update()
  }

  function init() {
    document.querySelectorAll('.story:not(.is-ready)').forEach(setup)
  }
  // step-diagram.js is loaded first (also deferred), so its figures are ready here
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()
})()
