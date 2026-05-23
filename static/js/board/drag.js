/**
 * Drag-and-Drop Engine
 * Uses Pointer Events API for smooth cross-device drag.
 */
const DragDrop = (() => {
  let _dragging = null;
  let _dragClone = null;
  let _sourceColumn = null;
  let _sourceIndex = null;
  let _onDrop = null;

  function init(onDrop) {
    _onDrop = onDrop;
  }

  function makeDraggable(cardEl, data) {
    cardEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('button, input, textarea, select, a, [contenteditable]')) return;

      e.preventDefault();
      _startDrag(cardEl, data, e);
    });
  }

  function _startDrag(el, data, e) {
    _dragging = { el, data };
    _sourceColumn = el.closest('.column-tasks');
    _sourceIndex = [..._sourceColumn.children].indexOf(el);

    el.classList.add('dragging');

    // Create visual clone
    const rect = el.getBoundingClientRect();
    _dragClone = el.cloneNode(true);
    _dragClone.style.cssText = `
      position: fixed;
      left: ${rect.left}px;
      top: ${rect.top}px;
      width: ${rect.width}px;
      z-index: 9999;
      pointer-events: none;
      transform: rotate(2deg) scale(1.03);
      box-shadow: 0 20px 40px rgba(0,0,0,0.5);
      opacity: 0.95;
      transition: transform 0.1s ease;
    `;
    document.body.appendChild(_dragClone);

    const offsetX = e.clientX - rect.left;
    const offsetY = e.clientY - rect.top;

    function onMove(e) {
      if (!_dragClone) return;
      _dragClone.style.left = `${e.clientX - offsetX}px`;
      _dragClone.style.top = `${e.clientY - offsetY}px`;
      _updateDropTarget(e);
    }

    function onUp(e) {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      _endDrag(e);
    }

    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
  }

  let _currentDropZone = null;
  let _placeholder = null;

  function _updateDropTarget(e) {
    // Hide clone briefly to get element underneath
    _dragClone.style.display = 'none';
    const target = document.elementFromPoint(e.clientX, e.clientY);
    _dragClone.style.display = '';

    const dropZone = target ? target.closest('.column-tasks') : null;

    // Remove old placeholder
    if (_placeholder) {
      _placeholder.remove();
      _placeholder = null;
    }

    if (dropZone) {
      if (_currentDropZone !== dropZone) {
        if (_currentDropZone) _currentDropZone.classList.remove('drag-over');
        dropZone.classList.add('drag-over');
        _currentDropZone = dropZone;
      }

      // Insert placeholder at right position
      _placeholder = document.createElement('div');
      _placeholder.className = 'task-drop-placeholder';

      const afterEl = _getDragAfterElement(dropZone, e.clientY);
      if (afterEl) {
        dropZone.insertBefore(_placeholder, afterEl);
      } else {
        dropZone.appendChild(_placeholder);
      }
    } else {
      if (_currentDropZone) _currentDropZone.classList.remove('drag-over');
      _currentDropZone = null;
    }
  }

  function _getDragAfterElement(container, y) {
    const draggableEls = [...container.querySelectorAll('.task-card:not(.dragging)')].filter(el => el !== _dragging?.el);
    return draggableEls.reduce((closest, child) => {
      const box = child.getBoundingClientRect();
      const offset = y - box.top - box.height / 2;
      if (offset < 0 && offset > closest.offset) {
        return { offset, element: child };
      }
      return closest;
    }, { offset: Number.NEGATIVE_INFINITY }).element;
  }

  function _endDrag(e) {
    if (!_dragging) return;

    const { el, data } = _dragging;
    el.classList.remove('dragging');

    if (_dragClone) { _dragClone.remove(); _dragClone = null; }
    if (_placeholder) { _placeholder.remove(); _placeholder = null; }
    if (_currentDropZone) { _currentDropZone.classList.remove('drag-over'); }

    const dropZone = _currentDropZone;
    if (dropZone && _onDrop) {
      const newColumnId = dropZone.dataset.columnId;
      const tasks = [...dropZone.querySelectorAll('.task-card')];
      const position = tasks.indexOf(el) >= 0
        ? tasks.indexOf(el)
        : tasks.length;

      _onDrop({
        taskId: data.id,
        fromColumnId: data.columnId,
        toColumnId: newColumnId,
        position,
      });
    }

    _dragging = null;
    _currentDropZone = null;
    _sourceColumn = null;
  }

  // Column drag (for reordering columns)
  function makeColumnDraggable(headerEl, columnId, onColumnDrop) {
    let startX = 0;
    let isDragging = false;

    headerEl.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, [contenteditable]')) return;
      startX = e.clientX;

      const onMove = (e2) => {
        if (Math.abs(e2.clientX - startX) > 5) isDragging = true;
      };

      const onUp = (e2) => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        isDragging = false;
      };

      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
    });
  }

  return { init, makeDraggable, makeColumnDraggable };
})();
