// Copy buttons on the code boxes (home pages and the manual; the pages work without them).
(function () {
  if (!navigator.clipboard) return
  var zh = document.documentElement.lang !== 'en'
  var COPY = zh ? '複製' : 'Copy'
  var COPIED = zh ? '已複製' : 'Copied'
  var BLOCKED = zh
    ? '瀏覽器不讓網頁複製。文字已選取：手機點一下選取的文字，再按「拷貝」；電腦按 ⌘C 或 Ctrl+C。'
    : 'Copying was blocked. The text is selected: tap it and choose Copy, or press ⌘C / Ctrl+C.'
  var AGAIN = zh ? '瀏覽器不讓網頁複製。再按一次「複製」，會重新選取文字。' : 'Copying was blocked. Press Copy again to select the text.'

  document.querySelectorAll('.code').forEach(function (box) {
    if (box.querySelector('.copy')) return
    var code = box.querySelector('code')
    var name = COPY + (zh ? '：' : ': ') + code.textContent.trim().split('\n')[0]
    var note = null
    var selecting = false
    var timer
    var b = document.createElement('button')
    b.type = 'button'
    b.className = 'copy'
    b.setAttribute('aria-live', 'polite')

    function show(text, label) {
      b.textContent = text
      b.setAttribute('aria-label', label)
    }
    function copied() {
      if (note) { note.remove(); note = null }
      show(COPIED, COPIED)
      clearTimeout(timer)
      timer = setTimeout(function () { show(COPY, name) }, 1600)
    }
    // The browser refused: say so until a copy works, with the text selected so it can be copied by hand.
    function blocked() {
      clearTimeout(timer)
      show(COPY, name)
      if (!note) {
        note = document.createElement('p')
        note.className = 'copy-note'
        note.setAttribute('role', 'alert')
        box.appendChild(note)
      }
      note.textContent = BLOCKED
      // Not needed for Safari: it does paint a selection set again to the same text. (On the canvas the colour went
      // missing because a hidden textarea, used to copy, was selected first; this page has none.)
      var selection = window.getSelection()
      selecting = true
      selection.removeAllRanges()
      requestAnimationFrame(function () {
        selection.selectAllChildren(code)
        selecting = false
        if (note) note.scrollIntoView({ block: 'nearest' })
      })
    }

    document.addEventListener('selectionchange', function () {
      if (!note || selecting) return
      var selection = window.getSelection()
      var text = !selection.isCollapsed && code.contains(selection.anchorNode) ? BLOCKED : AGAIN
      if (note.textContent !== text) note.textContent = text
    })

    show(COPY, name)
    b.addEventListener('click', function () {
      navigator.clipboard.writeText(code.textContent).then(copied, blocked)
    })
    box.appendChild(b)
  })
})()
