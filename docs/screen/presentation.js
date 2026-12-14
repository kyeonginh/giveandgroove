// Keep the same live iframe mounted so changing display mode never restarts a film.
const screenPanel = document.getElementById('content');
const projection = document.getElementById('projection');
const wall = document.getElementById('wall');
const message = document.getElementById('fullscreen-error');

async function present(event) {
  if (screenPanel.hidden || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const active = document.fullscreenElement || document.webkitFullscreenElement;
  if (event.key === 'Escape' && active === projection) {
    await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    return;
  }
  if (event.key !== 'F5') return;
  event.preventDefault();
  if (event.repeat || active) return;
  message.textContent = '';
  try {
    await (projection.requestFullscreen || projection.webkitRequestFullscreen).call(projection);
  } catch {
    message.textContent = '전체화면을 열 수 없어요. 브라우저의 전체화면 권한을 확인해 주세요.';
  }
}

// A click on the village moves keyboard focus into the child document.
if (wall) {
  window.addEventListener('keydown', present, true);
  wall.addEventListener('load', () => {
    wall.contentWindow.addEventListener('keydown', present, true);
  });
}
