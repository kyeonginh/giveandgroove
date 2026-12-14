// Check before starting Firebase or following an old redirect into the live event.
export function acceptEventLink() {
  const url = new URL(location.href);
  for (const [key, value] of url.searchParams) {
    if (key.toLowerCase() !== 'mode' || value.trim().toLowerCase() !== 'rehearsal') continue;
    // Keep the URL intact so refresh cannot turn an expired link into a live one.
    document.title = '만료된 링크 - Give & Groove';
    document.body.removeAttribute('data-page');
    document.body.innerHTML = `<main lang="ko">
      <section class="panel narrow">
        <h1>만료된 링크입니다</h1>
        <p>행사 안내문에 있는 QR 코드를 다시 스캔해 주세요.</p>
        <p lang="en">This link has expired. Please scan the QR code on the event sign.</p>
      </section>
    </main>`;
    return false;
  }
  if (url.searchParams.get('mode') === 'live') {
    url.searchParams.delete('mode');
    history.replaceState(history.state, '', url);
  }
  return true;
}
