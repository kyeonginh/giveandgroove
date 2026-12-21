const byId = id => document.getElementById(id);

export async function startGuide(user) {
  const status = byId('status');
  status.textContent = '가이드를 불러오는 중이에요.';
  try {
    const response = await fetch(new URL('guide-content', document.baseURI), {
      headers: {'Authorization': 'Bearer ' + await user.getIdToken(), 'X-Session-Uid': user.uid},
      cache: 'no-store', redirect: 'error'
    });
    if (!response.ok) throw new Error();
    const {html} = await response.json();
    if (typeof html !== 'string') throw new Error();
    byId('content').innerHTML = html;
  } catch {
    status.textContent = '가이드를 열 수 없어요. 연결과 관리자 로그인을 확인해 주세요. ';
    const retry = document.createElement('button');
    retry.textContent = '다시 시도';
    retry.onclick = () => location.reload();
    status.append(retry);
    return;
  }
  status.textContent = '';
  byId('connection').textContent = '';
  bindChecklist();
  bindNavigation();
  const details = [...document.querySelectorAll('details')];
  let collapsed = [];
  window.addEventListener('beforeprint', () => {
    collapsed = details.filter(item => !item.open);
    collapsed.forEach(item => item.open = true);
  });
  window.addEventListener('afterprint', () => collapsed.forEach(item => item.open = false));
  byId('print-guide').onclick = () => window.print();
}

function bindChecklist() {
  const items = [...document.querySelectorAll('.checklist input')];
  const key = 'gg-guide-checks-v2';
  function localOnly() {
    byId('local-note').textContent = '체크는 이 화면을 닫기 전까지만 유지됩니다. 실제 조작은 각 화면에서 진행합니다.';
  }
  function update(save) {
    const count = items.filter(item => item.checked).length;
    byId('completed').textContent = count + ' / ' + items.length;
    document.querySelector('.progress-line progress').value = count;
    byId('clear-checks').disabled = !count;
    if (save) {
      try { localStorage.setItem(key, JSON.stringify(items.map(item => item.checked))); }
      catch { localOnly(); }
    }
  }
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    items.forEach((item, i) => item.checked = saved[i] === true);
  } catch { localOnly(); }
  byId('clear-checks').onclick = () => {
    items.forEach(item => item.checked = false);
    update(true);
  };
  document.querySelector('.checklist').onchange = () => update(true);
  update(false);
}

function bindNavigation() {
  const sections = [...document.querySelectorAll('article section')];
  const links = [...document.querySelectorAll('aside nav a')];
  const nav = document.querySelector('aside nav');
  let current;
  function sync() {
    const end = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    let active = 0;
    sections.forEach((section, i) => {
      if (end || section.getBoundingClientRect().top <= 126) active = i;
    });
    if (current === active) return;
    current = active;
    links.forEach((link,i) => link.setAttribute('aria-current', i === current ? 'location' : 'false'));
    if (nav.scrollWidth > nav.clientWidth) nav.scrollLeft = links[current].offsetLeft - 16;
  }
  if (location.hash) sections.find(s => '#' + s.id === location.hash)?.scrollIntoView();
  window.addEventListener('scroll', sync, {passive:true});
  sync();
}
