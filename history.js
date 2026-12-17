export function createHistory(read, write, updateButtons) {
  const capacity = 40;
  let past = [];
  let future = [];
  let current;

  function notify() {
    updateButtons(past.length > 0, future.length > 0);
  }

  function reset() {
    current = read();
    past = [];
    future = [];
    notify();
  }

  function commit() {
    if (!current) return;
    const next = read();
    if (JSON.stringify(next.fields) === JSON.stringify(current.fields)
        && next.mask === current.mask && next.edits === current.edits
        && next.images.length === current.images.length
        && next.images.every((item, index) => item === current.images[index])) {
      notify();
      return;
    }

    past.push(current);
    if (past.length > capacity) past.shift();
    current = next;
    future = [];
    notify();
  }

  function move(backwards) {
    commit();
    const from = backwards ? past : future;
    if (!from.length) return;
    const to = backwards ? future : past;
    to.push(current);
    current = from.pop();
    write(current);
    notify();
  }

  function mark() {
    if (current) updateButtons(true, false);
  }

  return {reset, mark, commit, undo:() => move(true), redo:() => move(false)};
}
