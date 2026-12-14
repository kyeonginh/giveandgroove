// Resize the existing projection without reloading the live village or its film.
const panel = document.getElementById('content');
const projection = document.getElementById('projection');
const wall = document.getElementById('wall');
const present = document.getElementById('present');
const leave = document.getElementById('leave');
const fullscreen = () => document.fullscreenElement || document.webkitFullscreenElement;
let hideTimer;

function showControls() {
  if (!projection.classList.contains('expanded')) return;
  projection.classList.add('controls');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => projection.classList.remove('controls'), 2000);
}

async function enterScreen() {
  if (panel.hidden || fullscreen() || projection.classList.contains('expanded')) return;
  const request = projection.requestFullscreen || projection.webkitRequestFullscreen;
  if (request) {
    try {
      await request.call(projection);
      return;
    } catch {
      // Embedded browsers can deny fullscreen even on a direct click.
    }
  }
  fillWindow();
}

function fillWindow() {
  projection.classList.add('expanded');
  wall.focus();
  showControls();
}

function exitScreen() {
  if (projection.classList.contains('expanded')) {
    clearTimeout(hideTimer);
    projection.classList.remove('expanded', 'controls');
    present.focus();
  } else if (fullscreen() === projection) {
    (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  }
}

function onKey(event) {
  if (panel.hidden || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === 'Escape') exitScreen();
  if (event.key === 'F5') {
    event.preventDefault();
    if (!event.repeat) enterScreen();
  }
}

if (wall) {
  present.addEventListener('click', enterScreen);
  projection.addEventListener('webkitfullscreenerror', fillWindow);
  leave.addEventListener('click', exitScreen);
  window.addEventListener('keydown', onKey, true);
  // The frame receives keyboard and pointer events after a click on the village.
  wall.addEventListener('load', () => {
    wall.contentWindow.addEventListener('keydown', onKey, true);
    wall.contentWindow.addEventListener('pointermove', showControls);
    wall.contentWindow.addEventListener('pointerdown', showControls);
  });
}
